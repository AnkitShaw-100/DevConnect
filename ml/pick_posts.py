"""Picks a few real programming posts from the Engage Corpus to show in the app.

Run it in Google Colab with pick-posts.ipynb. It reads the first people in the
corpus as a stream and writes posts.json, in the format of doc/corpus-import.md.
Check the posts before importing them: the filters below are only word lists.

The corpus has no usernames, only a number per person, so someone becomes
"user1300000". Reddit's own post ids are left out.
"""
import argparse
import html
import json
import re
import tarfile
import time
from pathlib import Path

from recommender import HERE, Download, load_topics

# Topics to pick from, as the app shows them.
LABELS = {
    "javascript": "JavaScript", "typescript": "TypeScript", "react": "React", "nextjs": "Next.js",
    "vue": "Vue", "angular": "Angular", "svelte": "Svelte", "nodejs": "Node.js", "graphql": "GraphQL",
    "webdev": "WebDev", "css": "CSS", "html": "HTML", "python": "Python", "django": "Django",
    "flask": "Flask", "java": "Java", "kotlin": "Kotlin", "c#": "C#", "dotnet": "DotNet", "c++": "C++",
    "rust": "Rust", "go": "Go", "php": "PHP", "laravel": "Laravel", "rubyonrails": "RubyOnRails",
    "swift": "Swift", "docker": "Docker", "kubernetes": "Kubernetes", "aws": "AWS", "devops": "DevOps",
    "linux": "Linux", "git": "Git", "postgresql": "PostgreSQL", "sql": "SQL", "machinelearning": "MachineLearning",
}

MIN_SCORE = 3
TITLE, BODY = (15, 160), (80, 700)  # shortest and longest, in characters

# Anything that points at a person or another site.
CONTACT = re.compile(
    r"https?:|www\.|\b\w+\.(?:com|net|org|io|dev|me)\b|\S@\S|(?:^|\W)@\w|(?:^|\W)/?[ur]/\w|\d[\d\s().-]{7,}\d", re.I)
# Private matters, adult or abusive words, adverts, and talk about Reddit itself.
UNWANTED = re.compile(
    r"\b(?:wife|husband|girlfriend|boyfriend|mom|mother|dad|father|parents?|brother|sister|kids?|son|daughter|"
    r"depress\w*|anxi\w*|suicid\w*|adhd|autis\w*|disab\w*|illness|sick|doctor|therap\w*|"
    r"years? old|my name|i live|i'?m from|my (?:boss|manager|company|employer|school|university|college|teacher|professor)|"
    r"fired|salary|homework|assignment|resume|interview\w*|"
    r"porn\w*|nsfw|sex\w*|nude\w*|fuck\w*|shit\w*|bitch\w*|ass|asshole|damn|crap|dick|kill\w*|drugs?|weed|"
    r"hiring|hire|discord|telegram|whatsapp|skype|giveaway|coupon|promo\w*|"
    r"reddit\w*|subreddit|sub|upvot\w*|downvot\w*|karma|mods?|crosspost|repost|"
    r"trump|clinton|muslim\w*|christian\w*|jew\w*|gay|racis\w*)\b|\[(?:deleted|removed)\]|\bedit\s*\d*\s*:", re.I)
ENGLISH = re.compile(r"\b(?:the|a|an|is|are|to|of|and|in|it|for|with|that|this|i|you)\b", re.I)


def clean(text):
    """Reddit's stored text as plain text."""
    text = html.unescape(html.unescape(text or "")).replace("\u200b", "").replace("\r", "")
    text = re.sub(r"\\([\\`*_{}\[\]()#+.!>~-])", r"\1", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def usable(title, body):
    text = f"{title}\n{body}"
    return (
        TITLE[0] <= len(title) <= TITLE[1]
        and BODY[0] <= len(body) <= BODY[1]
        and not CONTACT.search(text)
        and not UNWANTED.search(text)
        and not re.search(r"^(?: {4}|\t)|```|\*\*|\]\(|^\s*\|", body, re.M)  # code blocks, tables, markup
        and sum(ch.isascii() for ch in text) >= 0.98 * len(text)
        and len(ENGLISH.findall(text)) >= 0.15 * len(text.split())
    )


def best_post(user, subreddits):
    """Someone's highest-scored usable post as (score, topic, record), or None."""
    best = None
    for post in user["posts"]:
        topic = subreddits.get((post.get("subreddit") or "").lower())
        score = int(post.get("score") or 0)
        if topic not in LABELS or score < MIN_SCORE or (best and score <= best[0]):
            continue
        title, body = clean(post.get("title")), clean(post.get("selftext"))
        if not usable(title, body):
            continue
        number = int(user["user_number"])
        best = (score, topic, {
            "externalId": f"engage-{number}",
            "author": f"user{number}",
            "authorName": f"User {number}",
            "tag": LABELS[topic],
            "title": title,
            "content": body,
            "createdAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(int(post["created_utc"]))),
        })
    return best


def choose(found, count):
    """The best post of every topic, then every topic's second best, and so on,
    so that no topic takes over."""
    found = sorted(found, key=lambda item: -item[0])
    turns, places = {}, []
    for score, topic, record in found:
        turns[topic] = turns.get(topic, 0) + 1
        places.append((turns[topic], -score, record))
    return [record for *_, record in sorted(places, key=lambda place: place[:2])[:count]]


def collect(source, max_users, on_progress=print):
    names, index = load_topics()
    subreddits = {sub: names[i] for sub, i in index.items()}
    found, seen, broken = [], 0, 0
    with tarfile.open(fileobj=source, mode="r|gz") as archive:
        for member in archive:
            if not member.isfile():
                continue
            for line in archive.extractfile(member):
                if seen >= max_users:
                    return found
                try:
                    post = best_post(json.loads(line), subreddits)
                except (ValueError, KeyError, TypeError, AttributeError):
                    broken += bool(line.strip())
                    if broken > 100 + seen * 0.01:
                        raise SystemExit("Too many unreadable lines: has the format changed?")
                    continue
                seen += 1
                if post:
                    found.append(post)
                if seen % 20_000 == 0:
                    on_progress(f"{seen:,} people read, {len(found)} usable posts")
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--count", type=int, default=40, help="posts to pick")
    parser.add_argument("--max-users", type=int, default=200_000, help="people to read")
    parser.add_argument("--out", type=Path, default=HERE / "posts.json")
    options = parser.parse_args()
    records = choose(collect(Download(), options.max_users), options.count)
    if not records:
        raise SystemExit("No usable posts found: read more people with --max-users.")
    options.out.write_text(
        json.dumps({"source": "engage-corpus", "records": records}, indent=2, ensure_ascii=False), "utf-8")
    print(f"{len(records)} posts written to {options.out.name}")


if __name__ == "__main__":
    main()
