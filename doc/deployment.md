# DevConnect — Deployment runbook (Milestone 16)

Target: **Vercel** (free Hobby) + **Supabase** (prod Postgres). Is setup mein
migrations **manually** chalti hain (build ke andar nahi), aur abhi ke liye
Vercel ka free **`*.vercel.app` subdomain** use hota hai (custom domain baad
mein add kar sakte ho — step 7).

> Actual deploy tumhare Vercel account se hota hai. Repo already deploy-ready
> hai (`vercel.json`, build Prisma client generate karta, smoke-test script).
> Ye steps follow karo.

---

## 0. Prereqs

- GitHub repo `master` pe pushed hai (`github.com/AnkitShaw-100/Devconnect`).
- Supabase project live hai (prod Postgres) — pehle se setup.
- Ek Vercel account (free Hobby kaafi hai).
- CI (M15) green hai.

## 1. Jo env vars chahiye

| Var | Kya | Notes |
|---|---|---|
| `DATABASE_URL` | Supabase **session pooler** (port **5432**) | App khud runtime pe shared mode (6543) use karta hai (`src/lib/pooler-url.js`); migrations 5432 pe chalti hain. Password ke special chars URL-encode (`@` → `%40`). |
| `DIRECT_URL` | Wahi session pooler (5432) | Migrations isse chalti hain. |
| `AUTH_SECRET` | Session JWT signing key | `npx auth secret` ya `openssl rand -base64 33`. |
| `NEXT_PUBLIC_SITE_URL` | Deployment ka origin, bina trailing slash | Pehle deploy ke baad milega (step 5). |

Sab secrets sirf Vercel env + local `.env` (git-ignored) mein rehte — **kabhi commit mat karo**.

## 2. Prod DB migrate karo (manual, apni machine se)

Apni local `.env` ko Supabase pe point karke:

```bash
npm ci
npm run db:deploy      # saari migrations Supabase pe apply (migrate deploy)
npm run db:seed        # OPTIONAL: demo users/posts, taaki live site khaali na dikhe
```

`db:deploy`/`db:seed` `--config prisma7.config.ts` use karte (M15 mein fix hua),
aur `DATABASE_URL`/`DIRECT_URL` `.env` se padhte.

## 3. Vercel import + env

1. vercel.com → **Add New → Project** → GitHub repo import karo.
2. Framework **Next.js** auto-detect hoga. Build command `vercel.json` se aata
   hai: `npm run db:generate && npm run build`. Install command default
   (`npm install`, `.npmrc` ka `legacy-peer-deps=true` respect karta).
3. **Settings → Environment Variables (Production)**: `DATABASE_URL`,
   `DIRECT_URL`, `AUTH_SECRET` set karo. (`NEXT_PUBLIC_SITE_URL` step 5 mein.)
4. **Deploy**.

## 4. Pehla deploy

Vercel generate + build karega aur ek URL dega, jaise
`https://devconnect-xxxx.vercel.app`.

## 5. Site URL set karo + redeploy

- Vercel env mein `NEXT_PUBLIC_SITE_URL` = wahi `https://…vercel.app` (no
  trailing slash) add karo.
- **Redeploy** karo. (`NEXT_PUBLIC_*` vars build-time pe bake hote hain, isliye
  canonical / OG image / sitemap ko sahi URL dene ke liye ek redeploy chahiye.)

## 6. Smoke test (release good hai ya nahi)

```bash
npm run smoke -- https://your-app.vercel.app
```

6 checks sab pass hone chahiye: home + security headers, `/api/health`,
`/api/health/db` (DB reachable), `robots.txt`, `sitemap.xml`, `/login`. Koi bhi
fail → exit 1.

## 7. (Baad mein) Custom domain

- Vercel → **Domains** → apna domain add karo, dikhaaye gaye DNS records set
  karo (HTTPS automatic). Phir `NEXT_PUBLIC_SITE_URL` usi domain pe update karke
  redeploy.

---

## Gotchas

- **Build ko DB nahi chahiye** — static pages dummy data se prerender hoti,
  dynamic pages prerender nahi hoti, Prisma adapter query tak connect nahi
  karta. DB env vars runtime + `db:generate` ke config ke liye hain.
- **Serverless + Supabase pooler**: session pooler (5432) sirf **15 connections**
  deta hai, jo live site ki kuch hi copies mein khatam ho jaate hain
  (`EMAXCONNSESSION`). Isliye app runtime pe khud transaction pooler (6543) use
  karta hai (`src/lib/pooler-url.js`). `.env` / Vercel mein 5432 URL rehne do.
- **Region**: `vercel.json` mein `fra1` (Frankfurt), database ke paas.
- Pehle **CI green** karo (M15), phir deploy.
- Deploy khud outward-facing hai — isliye repo yahan deploy-ready banaaya gaya,
  par Vercel ke steps tum apne account se chalao.
