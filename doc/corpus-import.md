# Corpus import format (Milestone 9, dataset Role 1)

How to feed tech-subreddit content from the **Reddit Engage Corpus** into DevConnect.

The heavy work — download, filter to tech/programming subreddits, clean — happens
**offline in Google Colab** (the raw dataset never touches the laptop or the app).
Colab produces a small **export file**; DevConnect ingests that file. Ingestion is
**additive** and separate from the base demo seed, and **idempotent** (re-running
never duplicates).

## File shape

A JSON file: either a top-level array of records, or an object with a `records`
array (extra keys like `source` are ignored):

```json
{
  "source": "engage-corpus-tech",
  "records": [
    {
      "externalId": "t3_abc123",
      "subreddit": "reactjs",
      "author": "some_user",
      "authorName": "Some User",
      "title": "useEffect cleanup gotcha",
      "content": "Spent two hours on a race condition...",
      "type": "TEXT",
      "createdAt": "2026-11-02T09:15:00Z",
      "score": 214
    }
  ]
}
```

## Fields

| Field | Required | Maps to | Notes |
|---|---|---|---|
| `externalId` (or `id`) | **yes** | `Post.id` = `corpus-<externalId>` | Stable source id. The `corpus-` prefix is how ingestion stays idempotent and how the sample is cleaned up. |
| `subreddit` (or `tag`) | **yes** | `Tag` (`slug` lowercased, `r/` stripped) | A subreddit **is** a topic/tag — the roadmap bridge. |
| `author` (or `username`) | **yes** | `User.username` (normalised) | Corpus authors become **login-less** users (no email/password → can't sign in). |
| `content` | **yes** | `Post.content` | Joined with `title` if present. Capped at 10k chars. |
| `authorName` | no | `User.name` | Defaults to the username. |
| `title` | no | prepended to `Post.content` | |
| `type` | no | `Post.type` | One of `TEXT`/`CODE`/`SHOWCASE`/`QUESTION`. If missing/invalid, it's **inferred** from the text. |
| `createdAt` | no | `Post.createdAt` | ISO 8601. Defaults to now. |
| `score` | no | — (ignored for Role 1) | Kept in the export for the **training** phase (M17–19). |

Records missing a required field are **skipped** (not an error); the run reports
how many of the total were ingested.

## Running

```bash
# the committed sample (prisma/seed-data/corpus-sample.json)
npm run db:seed:corpus

# your Colab export
CORPUS_FILE=path/to/engage-tech.json npm run db:seed:corpus
```

Needs a migrated DB (`npm run db:migrate`). Order vs. the base seed doesn't matter.

## Where the code lives

- Pure normalisers (unit-tested, prisma-free): [`src/lib/corpus-normalize.js`](../src/lib/corpus-normalize.js)
- Ingestion (Prisma writes, idempotent): [`src/server/services/corpus.js`](../src/server/services/corpus.js)
- Seed runner (reads the file): [`prisma/seed-corpus.mjs`](../prisma/seed-corpus.mjs)
- Sample export: [`prisma/seed-data/corpus-sample.json`](../prisma/seed-data/corpus-sample.json)

## Notes

- **License:** the Engage Corpus is CC-BY-NC-4.0 (non-commercial) — fine for this
  learning/portfolio project; revisit before any commercial use.
- Corpus posts are **not shown in the feed yet** — the live feed is wired to the
  database in **Milestone 11**. For now they're queryable data + onboarding topics.
