"""Tests on made-up posts. Run: python -m unittest discover ml"""
import io
import json
import sys
import tarfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pick_posts as p
import recommender as r

BODY = ("I moved a small project over to hooks and the code is a lot shorter now. "
        "What is the best way to share state between two components in this case?")


def post(title="How do you share state with hooks?", body=BODY, subreddit="reactjs", score=10, **extra):
    return {"id": "abc123", "title": title, "selftext": body, "subreddit": subreddit,
            "score": score, "created_utc": 1_560_000_000, **extra}


def person(number, *posts):
    return {"user_number": number, "posts": list(posts), "comments": []}


def archive(people):
    data = "\n".join(x if isinstance(x, str) else json.dumps(x) for x in people).encode()
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode="w:gz") as tar:
        info = tarfile.TarInfo("converted_data/data0.json")
        info.size = len(data)
        tar.addfile(info, io.BytesIO(data))
    out.seek(0)
    return out


def pick(people, max_users=100):
    return p.collect(archive(people), max_users, on_progress=lambda _: None)


class PickPosts(unittest.TestCase):
    def test_record_has_the_import_format_and_no_reddit_id(self):
        [(_, topic, record)] = pick([person(1300000, post())])
        self.assertEqual(topic, "react")
        self.assertEqual(record, {
            "externalId": "engage-1300000", "author": "user1300000", "authorName": "User 1300000", "tag": "React",
            "title": "How do you share state with hooks?", "content": BODY, "createdAt": "2019-06-08T13:20:00Z"})
        self.assertNotIn("abc123", json.dumps(record))

    def test_one_post_per_person_the_best_scored(self):
        found = pick([person(1, post(score=5), post("Which router do you use with hooks?", score=50), post(score=7))])
        self.assertEqual([(score, rec["title"]) for score, _, rec in found], [(50, "Which router do you use with hooks?")])

    def test_leaves_out_what_should_not_be_shown(self):
        for extra in ("See https://example.com", "Mail me at me@example.com", "Thanks to u/someone", "It is on r/reactjs",
                      "Ask @someone", "Call 555 123 4567", "My wife helped me", "I got fired", "This is shit",
                      "[deleted]", "EDIT: solved", "Join our Discord", "**Read this**", "\n    const a = 1;", "```\ncode\n```"):
            with self.subTest(extra):
                self.assertEqual(pick([person(1, post(body=f"{BODY} {extra}"))]), [])

    def test_leaves_out_short_long_low_scored_foreign_and_other_topics(self):
        for bad in (post(body="Too short"), post(body=BODY * 10), post(score=2), post(subreddit="cooking"),
                    post(subreddit=None), post(title="Help"),
                    post(body="Ich habe ein kleines Projekt umgebaut und der Code ist jetzt viel kürzer. " * 2)):
            with self.subTest(bad["title"], body=bad["selftext"][:20]):
                self.assertEqual(pick([person(1, bad)]), [])

    def test_cleans_reddits_escapes(self):
        self.assertEqual(p.clean("a &amp;lt; b\\_c\r\n\n\n\n&#x200B;d"), "a < b_c\n\nd")

    def test_stops_after_max_users_and_skips_a_broken_line(self):
        people = ["{broken", *(person(n, post()) for n in range(5))]
        self.assertEqual(len(pick(people, max_users=3)), 3)

    def test_topics_take_turns(self):
        found = [(9, "react", "r1"), (8, "react", "r2"), (7, "react", "r3"), (3, "rust", "s1")]
        self.assertEqual(p.choose(found, 3), ["r1", "s1", "r2"])

    def test_every_label_is_a_known_topic(self):
        names, _ = r.load_topics()
        for topic, label in p.LABELS.items():
            self.assertIn(topic, names)
            self.assertEqual(r.topic_key(label), topic)


if __name__ == "__main__":
    unittest.main()
