"""Trains and measures the topic recommender on the Engage Corpus (Milestone 25).

The question: someone was active in some programming topics up to a date; which
topics that are new to them do they join in the three months after it?

  extract   stream the corpus, keep only (user, topic, month, count) and the topics
            named in people's text. Raw text is never written to disk.
  train     choose settings on Jul-Sep 2019, then measure once on Oct-Dec 2019, and
            export which topics go together. No users and no text are exported.

Run it in Google Colab with train.ipynb: the corpus is about 20 GB, 70 unpacked.
"""
import argparse
import itertools
import json
import re
import tarfile
import time
import urllib.request
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
PARTS = ("1F2SuyRUoC05mkmVNq9dektJpHzW3JkLd", "1u81ji7m_McuMkIAA9v4jtAPi4ChKlBcp")

MONTHS = 36  # Jan 2017 .. Dec 2019
VALID_FROM, TEST_FROM, WINDOW = 30, 33, 3  # Jul 2019, Oct 2019, months predicted
TOP = 10
CHUNK = 20_000  # people scored at a time

# A pair of topics is exported only with this many people behind it, so nobody
# can be recognised in it and it isn't chance.
MIN_PEOPLE = 20
NEIGHBOURS = 12  # related topics kept per topic


# --- Reading the corpus --------------------------------------------------------

def topic_key(text):
    """topicKey() in src/lib/recommend.js."""
    return re.sub(r"[\s._-]+", "", text.lower())


def load_topics():
    subreddits = json.loads((HERE / "topics.json").read_text("utf-8"))["subreddits"]
    names = sorted(set(subreddits.values()))
    index = {name: i for i, name in enumerate(names)}
    return names, {sub: index[name] for sub, name in subreddits.items()}


class Download:
    """The corpus parts as one file object, continuing after a dropped connection."""

    def __init__(self, ids=PARTS):
        self.ids, self.part, self.offset, self.response = list(ids), 0, 0, None

    def _open(self):
        url = f"https://drive.usercontent.google.com/download?id={self.ids[self.part]}&export=download&confirm=t"
        request = urllib.request.Request(url, headers={"Range": f"bytes={self.offset}-"})
        self.response = urllib.request.urlopen(request, timeout=60)
        if self.response.status != 206:  # a web page: over quota, or the file is gone
            raise SystemExit("Google Drive did not return the file (often its daily limit). Try again tomorrow.")
        self.end = int(self.response.headers["Content-Range"].split("/")[1])

    def read(self, size=-1):
        failures = 0
        while self.part < len(self.ids):
            try:
                if self.response is None:
                    self._open()
                data = self.response.read(size)
            except OSError:
                data = b""
            if data:
                self.offset += len(data)
                return data
            if self.response is not None and self.offset >= self.end:
                self.part, self.offset = self.part + 1, 0
            else:  # dropped part way
                failures += 1
                if failures > 8:
                    raise SystemExit("The download keeps failing. Try again later.")
                time.sleep(2**failures)
            self.response = None
        return b""


def month_of(created_utc):
    time_ = time.gmtime(int(created_utc))
    return (time_.tm_year - 2017) * 12 + time_.tm_mon - 1


WORDS = re.compile(r"[^\W_]+(?:[+#]+|(?:[.-][^\W_]+)+)?|[+#]+")


def named_topics(text, index):
    """Topics written out in the text, as postTopics() finds them: names of three
    letters or more, also over two words ("Tailwind CSS")."""
    words = WORDS.findall(text.lower())
    found = set()
    for word, following in itertools.zip_longest(words, words[1:], fillvalue=""):
        for key in (topic_key(word), topic_key(word + following)):
            if len(key) >= 3 and key in index:
                found.add(index[key])
    return found


def user_rows(user, subreddits, index):
    """{(topic, month, kind): count} for someone; kind 0 = took part, 1 = named it."""
    rows = {}
    items = user["posts"] + user["comments"]
    if not any(item["subreddit"].lower() in subreddits for item in items):
        return rows
    for item in items:
        month = month_of(item["created_utc"])
        if not 0 <= month < MONTHS:
            continue
        topic = subreddits.get(item["subreddit"].lower())
        if topic is not None:
            rows[topic, month, 0] = rows.get((topic, month, 0), 0) + 1
        text = " ".join(item.get(field) or "" for field in ("title", "selftext", "body"))
        for named in named_topics(text, index):
            rows[named, month, 1] = rows.get((named, month, 1), 0) + 1
    return rows


def extract(source, max_users, on_progress=print):
    """Rows (user, topic, month, kind, count) of the first `max_users` people."""
    names, subreddits = load_topics()
    index = {name: i for i, name in enumerate(names)}
    rows, seen, broken, started = [], 0, 0, time.time()
    with tarfile.open(fileobj=source, mode="r|gz") as archive:
        for member in archive:
            if not member.isfile():
                continue
            for line in archive.extractfile(member):
                if seen >= max_users:
                    break
                try:
                    user = json.loads(line)
                    found = user_rows(user, subreddits, index)
                except (ValueError, KeyError, TypeError, AttributeError):
                    broken += bool(line.strip())
                    continue
                rows += [(seen, topic, month, kind, n) for (topic, month, kind), n in found.items()]
                seen += 1
                if seen % 50_000 == 0:
                    on_progress(f"{seen:,} people read, {time.time() - started:.0f} s")
            if seen >= max_users:
                break
    if broken > seen * 0.01:
        raise SystemExit(f"{broken:,} unreadable lines against {seen:,} good ones: has the format changed?")
    on_progress(f"done: {seen:,} people read, {broken} unreadable lines")
    return np.array(rows, dtype=np.int64).reshape(-1, 5), seen


# --- Models ---------------------------------------------------------------------
# Every model gives a people x topics matrix of scores; higher is better.

def profiles(rows, kind, before, people, topics, half_life=None):
    """How active each person was per topic before a month, on a log scale;
    activity counts half after `half_life` months."""
    rows = rows[(rows[:, 3] == kind) & (rows[:, 2] < before)]
    age = before - 1 - rows[:, 2]
    weight = rows[:, 4] * (1.0 if half_life is None else 0.5 ** (age / half_life))
    out = np.zeros((people, topics), dtype=np.float32)
    np.add.at(out, (rows[:, 0], rows[:, 1]), weight)
    return np.log1p(out)


def together(active):
    """How many people took part in both topics; the diagonal is each topic's total."""
    active = active.astype(np.float32)
    return (active.T @ active).astype(np.float64)


def share_similarity(shared):
    """What the app does without a model: of those in A, the share also in B."""
    out = shared / np.maximum(np.diag(shared), 1)[:, None]
    np.fill_diagonal(out, 0)
    return out


def cosine_similarity(shared, shrink):
    """As similarity() in the app: big topics count less, rare pairs are held back."""
    count = np.diag(shared)
    out = shared / np.sqrt(np.maximum(np.outer(count, count), 1)) * shared / np.maximum(shared + shrink, 1)
    np.fill_diagonal(out, 0)
    return out


def factorize(profile, factors, strength, regularization, rounds=12, seed=0):
    """Matrix factorization for implicit feedback (Hu, Koren & Volinsky 2008).
    Returns the topics' factors; people's follow from their profile."""
    items = np.random.default_rng(seed).normal(0, 0.1, (profile.shape[1], factors))
    for _ in range(rounds):
        left = np.zeros((profile.shape[1], factors, factors))
        right = np.zeros_like(items)
        for start in range(0, len(profile), CHUNK):
            part = profile[start : start + CHUNK]
            users = fold_in(part, items, strength, regularization)
            outer = np.einsum("ui,uj->uij", users, users).reshape(len(part), -1)
            left += (strength * part.T @ outer).reshape(left.shape) + users.T @ users
            right += ((part > 0) * (1 + strength * part)).T @ users
        items = np.linalg.solve(left + regularization * np.eye(factors), right[..., None])[..., 0]
    return items


def fold_in(profile, items, strength, regularization):
    """The factors of people, given the topics' factors."""
    factors = items.shape[1]
    outer = np.einsum("ti,tj->tij", items, items).reshape(len(items), -1)
    left = items.T @ items + (strength * profile @ outer).reshape(-1, factors, factors)
    right = ((profile > 0) * (1 + strength * profile)) @ items
    return np.linalg.solve(left + regularization * np.eye(factors), right[..., None])[..., 0]


def scaled(scores):
    """Each person's scores from 0 to 1, so different models can be added."""
    return scores / np.maximum(scores.max(axis=1, keepdims=True), 1e-9)


# --- Measuring ------------------------------------------------------------------

def measure(score, known, target):
    """Recall@10 and nDCG@10 per person. `score(slice)` gives their scores; topics
    they already took part in are left out."""
    recall, ndcg = [], []
    discount = 1 / np.log2(np.arange(2, TOP + 2))
    for start in range(0, len(known), CHUNK):
        part = slice(start, start + CHUNK)
        scores = np.where(known[part], -np.inf, score(part))
        best = np.argsort(-scores, axis=1, kind="stable")[:, :TOP]
        hits = np.take_along_axis(target[part], best, axis=1)
        wanted = target[part].sum(axis=1)
        recall.append(hits.sum(axis=1) / wanted)
        ideal = np.cumsum(discount)[np.minimum(wanted, TOP) - 1]
        ndcg.append((hits * discount).sum(axis=1) / ideal)
    return np.concatenate(recall), np.concatenate(ndcg)


def split(rows, people, topics, at):
    """Who can be tested at a month, what they knew and which new topics they join.
    Also `past`: everyone's activity up to then, the only thing models may learn from."""
    took_part = rows[rows[:, 3] == 0]
    past, later = np.zeros((2, people, topics), dtype=bool)
    before = took_part[took_part[:, 2] < at]
    after = took_part[(took_part[:, 2] >= at) & (took_part[:, 2] < at + WINDOW)]
    past[before[:, 0], before[:, 1]] = True
    later[after[:, 0], after[:, 1]] = True
    target = later & ~past
    testable = np.flatnonzero(past.any(axis=1) & target.any(axis=1))
    return past, testable, target[testable]


GRID = {
    "half_life": (None, 6, 1.5),
    "shrink": (0, 20, 100),
    "factors": (8, 32),
    "strength": (1, 5),
    "regularization": (10, 50),
    "mix": (0.1, 0.25, 0.5),
}


def candidates(rows, people, topics, at, chosen=None):
    """Yields (model, settings, score) at a month. With `chosen` ({model: settings}),
    only those; otherwise every setting in GRID."""
    past, who, _ = split(rows, people, topics, at)
    shared = together(past)

    def wanted(model, **settings):
        return chosen is None or chosen.get(model) == settings

    popular = past.sum(axis=0).astype(np.float64)
    if wanted("popular"):
        yield "popular", {}, lambda part: np.broadcast_to(popular, (len(who[part]), topics))
    for half_life in GRID["half_life"]:
        profile = profiles(rows, 0, at, people, topics, half_life)
        mine = profile[who]
        named = profiles(rows, 1, at, people, topics, half_life)[who]
        if wanted("content", half_life=half_life):
            yield "content", {"half_life": half_life}, lambda part, n=named: n[part] + 1e-9 * popular
        if wanted("today", half_life=half_life):
            similar = share_similarity(shared)
            yield "today", {"half_life": half_life}, lambda part, m=mine, s=similar: m[part] @ s
        for shrink in GRID["shrink"]:
            similar = cosine_similarity(shared, shrink)
            settings = {"half_life": half_life, "shrink": shrink}
            if wanted("neighbours", **settings):
                yield "neighbours", settings, lambda part, m=mine, s=similar: m[part] @ s
            for mix in GRID["mix"]:
                if wanted("hybrid", **settings, mix=mix):
                    yield "hybrid", {**settings, "mix": mix}, lambda part, m=mine, s=similar, n=named, x=mix: (
                        (1 - x) * scaled(m[part] @ s) + x * scaled(n[part])
                    )
        for factors, strength, held in itertools.product(GRID["factors"], GRID["strength"], GRID["regularization"]):
            settings = {"half_life": half_life, "factors": factors, "strength": strength, "regularization": held}
            if wanted("factorization", **settings):
                items = factorize(profile[past.any(axis=1)], factors, strength, held)
                yield "factorization", settings, lambda part, m=mine, i=items, a=strength, h=held: (
                    fold_in(m[part], i, a, h) @ i.T
                )


def interval(values, seed=0):
    """95% bootstrap interval of the mean."""
    rng = np.random.default_rng(seed)
    means = [values[rng.integers(0, len(values), len(values))].mean() for _ in range(300)]
    return [round(float(x), 4) for x in np.percentile(means, (2.5, 97.5))]


def train(rows, people, on_progress=print):
    names, _ = load_topics()
    topics = len(names)

    # Settings are chosen on the validation months only.
    past, who, target = split(rows, people, topics, VALID_FROM)
    if len(who) < 100:
        raise SystemExit(f"Only {len(who)} people to learn from. Read more of the corpus.")
    best = {}
    for model, settings, score in candidates(rows, people, topics, VALID_FROM):
        result = measure(score, past[who], target)[1].mean()
        if model not in best or result > best[model][0]:
            best[model] = (result, settings)
    chosen = {model: settings for model, (_, settings) in best.items()}
    on_progress(f"chosen on {len(who):,} people: {json.dumps(chosen)}")

    # Then once on the test months.
    past, who, target = split(rows, people, topics, TEST_FROM)
    newcomer = past[who].sum(axis=1) == 1
    metrics = {}
    for model, settings, score in candidates(rows, people, topics, TEST_FROM, chosen):
        recall, ndcg = measure(score, past[who], target)
        metrics[model] = {
            "recall@10": round(float(recall.mean()), 4), "recall@10_95": interval(recall),
            "ndcg@10": round(float(ndcg.mean()), 4), "ndcg@10_95": interval(ndcg),
            "ndcg@10_one_topic": round(float(ndcg[newcomer].mean()), 4) if newcomer.any() else None,
            "settings": settings,
        }
        on_progress(f"{model:14} recall@10 {recall.mean():.3f}  nDCG@10 {ndcg.mean():.3f}")

    # What the app gets: related topics, learned from everything.
    active = split(rows, people, topics, MONTHS)[0]
    shared = together(active)
    similar = cosine_similarity(shared, chosen["neighbours"]["shrink"])
    similar[shared < MIN_PEOPLE] = 0
    similar /= max(similar.max(), 1e-9)
    related = {}
    for i, name in enumerate(names):
        order = [j for j in np.argsort(-similar[i], kind="stable")[:NEIGHBOURS] if similar[i, j] >= 0.01]
        if order:
            related[name] = {names[j]: round(float(similar[i, j]), 3) for j in order}
    return {
        "trained": {
            "source": "Engage Corpus (Cheng et al., LREC 2022)",
            "peopleRead": int(people),
            "peopleInTopics": int(active.any(axis=1).sum()),
            "peopleTested": int(len(who)),
            "metrics": metrics,
        },
        "related": related,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--max-users", type=int, default=0, help="people to read; 0 for the whole corpus")
    parser.add_argument("--rows", default="rows.npz", help="where to keep what was extracted; reused if it exists")
    parser.add_argument("--out", default="topic-model.json")
    options = parser.parse_args()

    if Path(options.rows).exists():
        saved = np.load(options.rows)
        rows, people = saved["rows"], int(saved["people"])
        print(f"using {options.rows}: {people:,} people")
    else:
        rows, people = extract(Download(), options.max_users or float("inf"))
        np.savez_compressed(options.rows, rows=rows, people=people)
    model = train(rows, people)
    Path(options.out).write_text(json.dumps(model, indent=2) + "\n", "utf-8")
    print(f"wrote {options.out}")


if __name__ == "__main__":
    main()
