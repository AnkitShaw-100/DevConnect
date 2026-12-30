"""Tests on small made-up data. Run: python -m unittest discover ml"""
import io
import json
import sys
import tarfile
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import recommender as r

NAMES, SUBREDDITS = r.load_topics()
INDEX = {name: i for i, name in enumerate(NAMES)}
SEPT_2019, OCT_2019 = 1_569_000_000, 1_571_000_000


def item(subreddit, text="", at=SEPT_2019):
    return {"subreddit": subreddit, "created_utc": at, "body": text}


def archive(lines):
    data = "\n".join(lines).encode()
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode="w:gz") as tar:
        info = tarfile.TarInfo("converted_data/data0.json")
        info.size = len(data)
        tar.addfile(info, io.BytesIO(data))
    out.seek(0)
    return out


def made_up(people=1500, seed=1):
    """Two groups that keep to their own five topics and join a new one of them
    in each window; a sixth of them join any topic instead."""
    rng = np.random.default_rng(seed)
    rows = []
    for person in range(people):
        own = rng.permutation(5) + 5 * (person % 2)
        for topic, month in ((own[0], 10), (own[1], 20), (own[2], r.VALID_FROM + 1), (own[3], r.TEST_FROM + 1)):
            if rng.random() < 1 / 6:
                topic = rng.integers(0, len(NAMES))
            rows.append((person, topic, month, 0, 1 + rng.integers(0, 5)))
    return np.array(rows), people


class Reading(unittest.TestCase):
    def test_topics_are_spelled_as_the_app_spells_them(self):
        for name in NAMES:
            self.assertEqual(name, r.topic_key(name))
        self.assertTrue(all(sub == sub.lower() for sub in SUBREDDITS))

    def test_months(self):
        self.assertEqual(r.month_of(1_483_228_800), 0)  # 2017-01-01
        self.assertEqual(r.month_of(1_577_836_799), 35)  # last second of 2019
        self.assertEqual(r.month_of(1_569_887_999), r.TEST_FROM - 1)  # last of September
        self.assertEqual(r.month_of(str(1_569_888_000)), r.TEST_FROM)

    def test_topics_named_in_text(self):
        found = r.named_topics("Moving from C++ to Next.js with Tailwind CSS, go team!", INDEX)
        self.assertEqual({NAMES[i] for i in found}, {"c++", "nextjs", "tailwindcss", "css"})
        self.assertEqual(r.named_topics("reactive pythonic", INDEX), set())

    def test_extract_keeps_only_people_in_the_topics(self):
        lines = [
            json.dumps({"user_number": 1, "posts": [], "comments": [item("aww", "python!")]}),
            json.dumps({"user_number": 2, "posts": [{"subreddit": "Rust", "created_utc": SEPT_2019, "title": "hi", "selftext": None}],
                        "comments": [item("rust"), item("aww", "I like docker")]}),
        ]
        rows, people = r.extract(archive(lines), 10, on_progress=lambda *_: None)
        self.assertEqual(people, 2)
        self.assertEqual({tuple(row) for row in rows.tolist()}, {(1, INDEX["rust"], 32, 0, 2), (1, INDEX["docker"], 32, 1, 1)})
        self.assertEqual(r.extract(archive(lines), 1, on_progress=lambda *_: None)[1], 1)

    def test_extract_stops_when_the_format_is_different(self):
        with self.assertRaises(SystemExit):
            r.extract(archive(["not json"] * 5), 10, on_progress=lambda *_: None)


class Measuring(unittest.TestCase):
    def test_metrics_by_hand(self):
        topics = 12
        known = np.zeros((2, topics), bool)
        known[:, 0] = True
        target = np.zeros((2, topics), bool)
        target[0, 1] = target[1, [2, 11]] = True
        scores = np.tile(np.arange(topics, 0, -1.0), (2, 1))  # topic 0 best, 11 worst
        recall, ndcg = r.measure(lambda part: scores[part], known, target)
        self.assertEqual(recall.tolist(), [1.0, 0.5])  # topic 11 is eleventh
        self.assertAlmostEqual(ndcg[0], 1)
        self.assertAlmostEqual(ndcg[1], (1 / np.log2(3)) / (1 + 1 / np.log2(3)))

    def test_split_never_looks_ahead(self):
        rows = np.array([(0, 1, 5, 0, 1), (0, 1, 34, 0, 1), (0, 2, 34, 0, 1), (1, 3, 34, 0, 1), (0, 4, 20, 1, 9)])
        past, who, target = r.split(rows, 2, 6, r.TEST_FROM)
        self.assertEqual(np.argwhere(past).tolist(), [[0, 1]])
        self.assertEqual(who.tolist(), [0])  # person 1 has no past to go on
        self.assertEqual(np.flatnonzero(target[0]).tolist(), [2])  # topic 1 isn't new
        self.assertEqual(np.flatnonzero(r.profiles(rows, 0, r.TEST_FROM, 2, 6)[0]).tolist(), [1])


class Training(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows, cls.people = made_up()
        cls.model = r.train(cls.rows, cls.people, on_progress=lambda *_: None)

    def test_learned_models_beat_popularity(self):
        metrics = self.model["trained"]["metrics"]
        self.assertEqual(set(metrics), {"popular", "content", "today", "neighbours", "hybrid", "factorization"})
        for name in ("neighbours", "factorization", "hybrid"):
            self.assertGreater(metrics[name]["ndcg@10"], metrics["popular"]["ndcg@10"] + 0.1, name)

    def test_related_topics_are_the_right_ones(self):
        related = self.model["related"]
        for i in range(10):
            nearest = list(related[NAMES[i]])[:4]
            group = {NAMES[j] for j in range(10) if j // 5 == i // 5}
            self.assertLessEqual(set(nearest), group)
        weights = [w for others in related.values() for w in others.values()]
        self.assertTrue(0 < min(weights) and max(weights) == 1)

    def test_rare_pairs_are_not_exported(self):
        shared = r.together(r.split(self.rows, self.people, len(NAMES), r.MONTHS)[0])
        for name, others in self.model["related"].items():
            for other in others:
                self.assertGreaterEqual(shared[INDEX[name], INDEX[other]], r.MIN_PEOPLE)

    def test_same_data_same_result(self):
        self.assertEqual(r.train(self.rows, self.people, on_progress=lambda *_: None), self.model)

    def test_too_little_data_says_so(self):
        with self.assertRaises(SystemExit):
            r.train(self.rows[:20], 5, on_progress=lambda *_: None)


if __name__ == "__main__":
    unittest.main()
