# DevConnect — Project Roadmap (FINAL)

_Last updated: 2026-12-23. This is the agreed plan of record. The developer owns
this roadmap; milestones are implemented one at a time, only after approval._

---

## 1. Platform definition (unchanged)

DevConnect is a **developer-centric social platform** (X/Twitter-style), **not**
a community/Reddit-style platform. The community pivot was considered and
**rejected** — the trade-off wasn't worth reshaping the product around a dataset.

Core model stays as built in Milestones 1–6:

- Developers write **posts** (text + hashtags + images) to a **feed**.
- Users **follow developers**; the feed and discovery are built around people and topics.
- Posts carry **tags** (hashtags). Likes, comments, bookmarks, follows already exist.

The AI feature is **recommended posts in the feed**, personalized to the topics a
user likes — layered on top of the existing product, changing nothing about its shape.

---

## 2. Dataset decision (FINAL)

**Dataset: Reddit "Engage Corpus" (LREC 2022), filtered to tech/programming subreddits.**

- Alternative kept on file: GitHub (repo-topics = tags, stars = interactions). The
  seed/train/transfer plan below is identical for either source.
- License: **CC-BY-NC-4.0** (non-commercial). Fine for a learning/portfolio project;
  revisit before any commercial use.

### The bridge idea

> **A subreddit = a topic/tag.** DevConnect already has `Tag` on every post, so the
> community dataset collapses into *topic-level signals*, and topics are something
> posts already have. This lets a community dataset power a **post feed** with **no
> product pivot**.

### The dataset plays three roles

1. **Seed content.** Tech-subreddit posts/comments → DevConnect `Post`s; the subreddit
   → the post's `Tag`. Gives a realistic, on-theme dev feed with real topic tags.
2. **Train / validate the recommender** (offline). The corpus's real **user→subreddit
   engagement** trains the hybrid and yields: a per-user **topic-affinity vector** and
   **collaborative** co-engagement patterns. Report real metrics (recall@10, nDCG).
3. **Transfer signals to the live feed.** Serve **posts**, not communities: a user's
   topic vector ranks posts whose tags match, plus "people with taste like yours
   engaged with these topics/posts."

### Mapping (Reddit corpus → DevConnect, as-is)

| Reddit corpus | DevConnect (unchanged model) |
|---|---|
| Subreddit | `Tag` / topic (the "genre" users pick) |
| Post / comment text | `Post.content` |
| User's subreddit engagement | user's **topic-affinity** (feeds recommender) |
| User co-engagement patterns | **collaborative** signal for ranking posts |
| App's own likes/follows (later) | refine the model as real usage grows |

---

## 3. Recommender design (FINAL)

**Weighted + switching hybrid: content-based ⊕ collaborative.**

```
score(post) = w1·topicMatch(userTopicVector, post.tags)     // content (corpus-learned)
            + w2·collaborative(similarUsers, post)          // collaborative (corpus-learned)
            + w3·popularity(post)                            // own app data
            + w4·recency(post)
            + w5·followsAuthor(user, post.author)
            − w6·alreadySeen(user, post)
            − w7·isOwnPost(user, post)

α shifts with data: new user → content-heavy (cold start handled by corpus-learned
topic affinities); active user → collaborative takes the lead.
```

- **Cold start:** solved — a brand-new user gets a personalized feed on day one from
  corpus-learned topic relationships + their onboarding picks.
- **Diversity guard** to avoid filter bubbles.
- **Serving architecture:** heavy compute runs **offline** on a schedule (writes
  topic vectors / item-similarity into Postgres tables); the request-time feed does a
  fast read + blend. Keeps Vercel free-tier happy.

### Schema additions needed (non-destructive migrations)

- `User.interests[]` — topics picked at onboarding (M8).
- `Post.type` — text / code / showcase / question (M9), for type-aware ranking.
- `Impression` log — what was shown vs. clicked (M24), for behaviour-based ranking.

---

## 4. Cost & hardware (verified)

- **Build + deploy: 100% free** — Next.js + Supabase (free Postgres) + Vercel (free Hobby).
- Live recommender runs in Postgres/Next.js — no model to host, free.
- **Machine:** i3-1215U, 7.7 GB RAM, Intel UHD (no GPU), C: ~10 GB free, D: ~90 GB free.
  - The laptop only runs the **Next.js app + Prisma/DB client**. No ML runs locally.
- **All recommender work (dataset download, preprocessing, training, evaluation) runs in
  Google Colab.** The dataset and heavy compute never touch the laptop.
- **Train → export → serve boundary (important):** Colab is for *training offline*, not
  for *serving* the live app — a Colab notebook is ephemeral (session time limits, not a
  hosted API). So the flow is:
  1. Colab trains on the Engage Corpus → produces small artifacts: **user topic-affinity
     vectors**, **item/topic-similarity tables**, and/or a compact model.
  2. Export those artifacts (CSV/JSON/parquet, a few MB).
  3. Load them into **Postgres** (Supabase) so the Next.js feed reads them at request time.
  - Net effect: the expensive math is done in Colab ahead of time; the deployed app only
    does fast table reads + the blend. Keeps Vercel/Supabase free-tier happy and needs no
    model server.

---

## 5. Milestones

### Done (committed to master)

- **M1** — Project setup & homepage ✅
- **M2** — Routing & page structure ✅
- **M3** — Reusable components & frontend interactions ✅
- **M4** — UI polish & accessibility ✅
- **M5** — Database architecture (Prisma 7 + PostgreSQL/Supabase) ✅
- **M6** — Next.js backend fundamentals (route handlers, Server Actions, Zod, errors) ✅

### Phase 2 (remaining) — Backend & database

- **M7** — Authentication & authorization (Auth.js, sessions, protected routes, roles) ✅
- **M8** — Developer profiles + **interest onboarding** (`User.interests[]`) ✅

### Phase 3 — Core social features

- **M9** — Posts & content management + **`Post.type`** + **seed from tech-filtered corpus** (Role 1) ✅
- **M10** — Social interactions (like/comment/bookmark/follow, dedupe, consistency) ✅
- **M11** — Feed & discovery (personalized feed, search, pagination, query optimization) ✅
- **M12** — Notifications ✅

### Phase 4 — Advanced full-stack

- **M13** — Advanced Next.js (SSR/SSG, streaming/Suspense, caching, optimistic updates, SEO) ✅
- **M14** — Security & performance (sanitization, rate limiting, authz, indexing, monitoring) ✅
- **M15** — Testing & production readiness (unit, integration, e2e, CI/CD) ✅
- **M16** — Deployment & launch (Vercel, prod Postgres, env, domain/HTTPS, smoke tests) ✅ _(repo deploy-ready; Vercel deploy is a manual developer step — see doc/deployment.md)_

### Phase 4.5 — Product features (developer-directed)

- **M17** — Rich media & emoji in posts: image + video upload to Supabase Storage (server-side, auth-gated), Giphy GIF search, native emoji picker. Standard limits — 4 images or 1 video (≤50 MB) per post. ✅
- **M18** — Logged-out visitor mode: no fake "signed-in" demo user; public feed stays viewable but every interaction (like/comment/share/follow/post) prompts sign-up; X-style Sign in / Sign up. ✅
- **M19** — Polls: create a poll on a post (2–4 options, mutually exclusive with media), vote once, see live results. ✅
- **M20** — Direct messaging / chat between developers: 1:1 DMs **and** group chats; polling transport (same pattern as notifications); inbox, thread, unread badge. ✅
- **M21** — Post detail page: clicking a post opens it on its own page (LinkedIn-style permalink view) with the full thread. ✅
- **M22** — Enhanced reactions & threaded comments: multiple reaction types on posts (Facebook/LinkedIn-style — like, celebrate, support, …) instead of a single like; emoji reactions on individual comments; replies to any comment (threaded). ✅ (Reactions later reduced to a single heart like at the owner's request.)

Requested by the developer, not scheduled yet (needs a milestone number and approval):

- **Explore page 2** — a second Explore page, reached from Explore in the navigation, that recommends everything to the user (people, posts, topics).
- **Groups** — create, join and post in groups, with their own entry in the navigation.

### Phase 5 — AI & Recommendations

_Renumbered from M21–M24 on 2026-12-29, after M21 and M22 were used in Phase 4.5._

- **M23** — Content-based recommender: interest onboarding → topic vectors → "Recommended for you" feed. ✅
- **M24** — Signal-based + collaborative: `Impression` log, item-item co-occurrence from real behaviour; hybrid blend. ✅
- **M25** — Offline training/validation on the Engage Corpus (Roles 2–3); matrix factorization / hybrid; metrics (recall@10, nDCG). Portfolio piece. ✅ (results in `ml/README.md`; the model is a small JSON file in the code, not a Postgres table)
- **M26** — (optional) Semantic recommender: post embeddings + `pgvector` on Supabase.

---

## 6. Working rules (from CLAUDE.md)

- Implement only the currently assigned milestone; wait for approval before the next.
- Never change the milestone sequence independently.
- Preserve existing architecture; don't refactor unrelated code.
- Identify breaking changes before implementing; use non-destructive migrations.
- Run relevant tests after every milestone; report honestly.
- After each milestone, write `doc/milestones/milestone-<n>.docx` and commit it.
