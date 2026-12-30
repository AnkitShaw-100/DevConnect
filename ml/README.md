# Training the topic recommender

Learns which programming topics go together from the
[Engage Corpus](https://github.com/engage-corpus/dataset) (Reddit, 2017-2019;
Cheng et al., LREC 2022), and measures how well that predicts which new topics
people join.

1. Open [train.ipynb in Google Colab](https://colab.research.google.com/github/AnkitShaw-100/DevConnect/blob/master/ml/train.ipynb)
   and choose *Runtime > Run all*.
2. Save the file it downloads as `src/data/topic-model.json`.
3. Run `npm test`, which checks the file, and commit it.

The feed (`src/server/services/feed.js`) then uses it: someone who likes React also
sees some JavaScript and Node.js, even before the site has enough posts to learn that by itself.
While `related` in that file is empty, the feed learns from the site's posts only.

| File | What it is |
| --- | --- |
| `topics.json` | which subreddit stands for which topic |
| `recommender.py` | reading, the models, the measurements, the export |
| `test_recommender.py` | tests on made-up data: `python -m unittest discover ml` (needs numpy) |
| `train.ipynb` | runs it all in Colab |
| `pick_posts.py`, `pick-posts.ipynb` | separate: picks real posts to show in the app (below) |

## How it is measured

Settings are chosen on July to September 2019, and the result is measured once on
October to December 2019. A model only sees what happened before the period it is
measured on. For each person who joins a topic new to them, the topics they already
know are left out and the ten best others are compared with what they joined.

- **popular**: the same list for everyone
- **content**: topics someone names in what they write
- **today**: the app's own rule for related topics, without a trained model
- **neighbours**: topics that share people (cosine similarity, rare pairs held back). This is what is exported.
- **factorization**: matrix factorization for implicit feedback
- **hybrid**: neighbours and content together

## Results

Run on 30 December 2026 on the whole corpus: 2,359,951 people read, 75,388 of them
active in a programming topic, 3,697 of whom joined a new one in the test months.
95% intervals in brackets.

| Model | recall@10 | nDCG@10 | nDCG@10, people with one topic |
| --- | --- | --- | --- |
| popular | 0.432 [0.416, 0.446] | 0.245 [0.235, 0.254] | 0.267 |
| content | 0.449 [0.432, 0.462] | 0.256 [0.246, 0.266] | 0.275 |
| factorization | 0.540 [0.526, 0.555] | 0.323 [0.311, 0.333] | 0.358 |
| today | 0.557 [0.542, 0.572] | 0.343 [0.331, 0.353] | 0.380 |
| neighbours (exported) | 0.563 [0.548, 0.577] | 0.352 [0.339, 0.363] | 0.393 |
| **hybrid** | **0.577 [0.561, 0.592]** | **0.367 [0.353, 0.377]** | **0.406** |

- All models that use what else people do are clearly better than popularity.
- *neighbours* is slightly ahead of *today*, but the intervals overlap, so that is not
  proof. *today* learned from the corpus here too; in the app that rule only has the
  site's own few posts. What the app gains is the corpus's knowledge, not a much
  better formula.
- *hybrid* did best, and matrix factorization did not beat the simpler models.
- The people tested are those who joined something new, so this says how well new
  topics are ranked, not how many people will like a feed.
- 19 topics had too few people to say anything about, among them Next.js, Tailwind
  CSS, Svelte, Redis and FastAPI: the data ends in 2019.

## Showing real posts from the corpus

[pick-posts.ipynb](https://colab.research.google.com/github/AnkitShaw-100/DevConnect/blob/master/ml/pick-posts.ipynb)
picks about 40 programming posts, one per person, and downloads `posts.json`. Read
them, save the file as `ml/posts.json` (git ignores it) and import it with
`CORPUS_FILE=ml/posts.json npm run db:seed:corpus`. The authors have no login and are
named after their number in the corpus, which has no usernames.

## Data and privacy

The corpus's repository states no licence for the data; its paper is CC BY-NC 4.0.
Treat the result as non-commercial, and check with the authors before any
commercial use. The exported file has topic names and weights only, and only for
pairs with at least 20 people behind them.

The picked posts are different: they are people's own words, which a search can trace
back to Reddit. Take a post down if its author asks.
