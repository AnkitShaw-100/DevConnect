<p align="center">
  <img src="public/logo-mark.png" alt="" width="72">
</p>

<h1 align="center">DevConnect</h1>

<p align="center">
  A social platform for developers, with a feed that learns which topics you like.
</p>

<p align="center">
  <a href="https://try-dev-connect.vercel.app"><strong>Live site</strong></a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#the-recommender">The recommender</a> ·
  <a href="doc/roadmap.md">Roadmap</a>
</p>

<p align="center">
  <a href="https://github.com/AnkitShaw-100/DevConnect/actions/workflows/ci.yml"><img src="https://github.com/AnkitShaw-100/DevConnect/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
</p>

![DevConnect's home page: a feed of posts by developers, with trending technologies and suggested people beside it](doc/images/home.png)

## Features

- **Posts** with hashtags, up to four images or a video, GIFs, emoji and polls
- **Conversations**: likes, bookmarks, and comments with replies, on a page of their own for each post
- **People**: profiles with photo and banner, following, and search by name
- **Personal feed**: "For you" ranks posts by your topics and activity, and says why a post is there; "Following" shows the people you follow
- **Direct messages**, one to one or in groups, with unread counts
- **Notifications** for follows, likes, comments and replies
- **Accounts**: email and password, plus Google and GitHub sign-in when their keys are set
- **Visitors** can look around without an account and are asked to sign up when they want to take part

## Tech stack

| Part | Built with |
| --- | --- |
| Web app | Next.js 16 (App Router, Server Components, Server Actions), React 19, JavaScript |
| Styling | Tailwind CSS 4, Base UI, Lucide icons |
| Database | PostgreSQL (Supabase in production) with Prisma 7 |
| Sign-in | Auth.js 5, passwords hashed with scrypt |
| Images and video | Supabase Storage |
| Validation | Zod, on the server |
| Recommender training | Python and NumPy, in Google Colab |
| Tests | Node's test runner, Playwright, Python's unittest |
| Hosting and checks | Vercel, GitHub Actions |

## Getting started

You need [Node.js 22](https://nodejs.org) or newer and a PostgreSQL database. The
steps below use [Docker](https://www.docker.com) for a local one.

**1. Get the code**

```bash
git clone https://github.com/AnkitShaw-100/DevConnect.git
cd DevConnect
npm install
```

**2. Start a database**

```bash
docker run -d --name devconnect-db -p 5433:5432 \
  -e POSTGRES_USER=devconnect -e POSTGRES_PASSWORD=devconnect -e POSTGRES_DB=devconnect \
  postgres:17
```

**3. Add your settings**

Copy `.env.example` to `.env` and fill in these three. Everything else is optional.

```bash
DATABASE_URL="postgresql://devconnect:devconnect@localhost:5433/devconnect"
DIRECT_URL="postgresql://devconnect:devconnect@localhost:5433/devconnect"
AUTH_SECRET=""   # any long random text, for example from: openssl rand -base64 33
```

**4. Set up the database and start**

```bash
npm run db:generate   # create the database client
npm run db:deploy     # create the tables
npm run db:seed       # add demo people and posts
npm run dev
```

Open <http://localhost:3000> and sign in with `jordanlee@devconnect.test` and
`password123`.

> [!WARNING]
> Only seed a local or test database. The demo accounts share the password above, so on
> a public site anyone could sign in to them.

### Settings

| Name | Needed for |
| --- | --- |
| `DATABASE_URL`, `DIRECT_URL` | The database: for the app, and for migrations. **Required** |
| `AUTH_SECRET` | Signing sessions. **Required** |
| `NEXT_PUBLIC_SITE_URL` | The site's public address, used in the sitemap and link previews |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Uploading images and videos |
| `GIPHY_API_KEY` or `TENOR_API_KEY` | GIF search |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Google sign-in |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | GitHub sign-in |

[.env.example](.env.example) explains where to get each one. `.env` is ignored by git;
never commit it.

## The recommender

"For you" combines what each part of the site knows:

1. **Topics**: your interests, and the topics of posts you write, like, save, comment on or open
2. **Similar people**: posts liked or commented on by people with similar taste, trusted more as you become active
3. **Related topics**: which topics go together, learned from a public dataset, so the feed also works while the site is small
4. **Everything else**: who you follow, how new and how popular a post is, and whether you have already seen it

The related topics were trained on the
[Engage Corpus](https://github.com/engage-corpus/dataset): 2.36 million Reddit users,
of whom about 75,000 were active in programming topics. To compare methods, each one
predicted which new topics 3,697 people would join in the following three months:

| Method | Recall@10 | nDCG@10 |
| --- | --- | --- |
| Popular topics | 0.432 | 0.245 |
| Topics named in people's text | 0.449 | 0.256 |
| Matrix factorization | 0.540 | 0.323 |
| The app's rule before training | 0.557 | 0.343 |
| Similar topics (used in the app) | 0.563 | 0.352 |
| Hybrid of similar topics and text | **0.577** | **0.367** |

Recall@10 is the share of the topics people really joined that was among ten
suggestions. The app uses similar topics because the result fits in one small file; its
lead over the earlier rule is within the margin of error. The method, error margins and
limits are in [ml/README.md](ml/README.md).

## Tests

| Command | What it checks |
| --- | --- |
| `npm run lint` | Code style and common mistakes |
| `npm test` | Logic on its own, no database needed |
| `npm run test:db` | Database behaviour and permissions |
| `npm run test:e2e` | The whole site in a browser. First run `npx playwright install chromium` |
| `python -m unittest discover ml` | The training code (needs `numpy`) |

`test:db` and `test:e2e` change data. Run them only on a local, seeded database.
GitHub Actions runs all five on every push to `master` and every pull request.

## Project structure

```text
src/
  app/          pages, Server Actions and API routes
  components/   the interface, grouped by feature
  server/       business logic, permissions and rate limits
  lib/          shared helpers, including the feed's ranking
  data/         sample content and the trained topic model
prisma/         database schema, migrations and seed scripts
ml/             recommender training and its Colab notebooks
tests/          unit and database tests
e2e/            browser tests
doc/            roadmap, deployment guide and a report per milestone
```

Pages and API routes stay thin: they check the input and the session, then call a
service in `src/server/services`, where permissions are enforced.

## Security

- Every change is checked on the server for a valid session, valid input and ownership
- Sign-in, posting, messaging and uploads are rate limited
- Responses carry a Content Security Policy and other protective headers
- Secret keys stay on the server and are never sent to the browser

## Deployment

The site runs on Vercel with a Supabase database. Vercel builds each push to `master`,
but **does not run database migrations**: run `npm run db:deploy` against the production
database before pushing code that needs one. The full steps are in
[doc/deployment.md](doc/deployment.md) (partly in Hindi).

## Status and licence

DevConnect is a learning and portfolio project. The [roadmap](doc/roadmap.md) shows
what is finished and what may come next.

No licence has been chosen for the code yet, so all rights are reserved. The Engage
Corpus states no licence for its data and its paper is CC BY-NC 4.0, so treat the
trained topic model as non-commercial.
