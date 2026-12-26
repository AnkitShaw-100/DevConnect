# DevConnect – `src` Folder Structure

`src` folder ke andar kya hai aur kaunsi file kya karti hai, iska simple guide. (Updated: Milestone 4 — UI polish aur accessibility ke baad.)

## Overall structure

```
src/
├── app/                     → Har folder = ek URL (Next.js file-based routing)
│   ├── layout.js            → Poore app ka frame: navbar + sidebars, dark theme on
│   ├── globals.css          → Saare theme colours (ek hi jagah)
│   ├── page.js              → /
│   ├── explore/page.js      → /explore
│   ├── bookmarks/page.js    → /bookmarks
│   ├── profile/page.js      → /profile
│   ├── developers/
│   │   └── [username]/page.js → /developers/kuch-bhi-username
│   ├── not-found.js         → 404 page
│   ├── loading.js           → Loading skeleton
│   ├── error.js             → Error page (layout ke andar)
│   ├── global-error.js      → Root layout hi fail ho jaaye tab ka error page
│   ├── actions.js           → Server Actions (createPost, like, follow... "use server")
│   └── api/                 → Route Handlers (REST): posts, comments, likes, follow, health
├── components/              → UI ke saare chhote-bade tukde
│   ├── providers/           → Shared state: likes, follows, bookmarks, comments, naye posts
│   ├── layout/              → Navbar, sidebars, nav links, user menu, follow button
│   ├── feed/                → Post card ke hisse, comments, menus, dialogs, create-post form
│   ├── profile/             → Profile ke client hisse (stats, posts)
│   ├── developers/          → Developer cards (Explore page ke liye)
│   ├── pages/               → Har route ka asli content
│   ├── shared/              → Baar-baar use hone wale chhote components
│   └── ui/                  → shadcn ke components
├── data/                    → Dummy data (posts, comments, developers) — abhi UI yahi use karta hai
├── server/                  → Server-only backend: services (DB queries), errors, http, current-user
├── lib/                     → Helpers: data, URLs, avatar, validation, Zod schemas, store, a11y, db.js
└── generated/prisma/        → Prisma ka generated client (git-ignored, `prisma generate` banata hai)

prisma/                      → schema.prisma, migrations/, seed.mjs (project root mein)
prisma7.config.ts            → Prisma 7 config (schema path, migrations, DATABASE_URL)
tests/                       → Unit tests + *.integration.mjs (DB tests; project root mein)
e2e/                         → Browser tests, Playwright (project root mein)
```

Ek line mein: **`app` ka folder structure hi URL hai, `data` mein content hai, `lib` usse padhta hai, `components` mein design hai, `globals.css` mein rang hain.**

---

## Routes (kaunsa URL, kaunsi file)

| URL | File | Page |
|---|---|---|
| `/` | `app/page.js` | Home feed |
| `/explore` | `app/explore/page.js` | Trending topics, developers, popular posts |
| `/bookmarks` | `app/bookmarks/page.js` | Saved posts |
| `/profile` | `app/profile/page.js` | Aapka apna profile (Jordan Lee) |
| `/developers/:username` | `app/developers/[username]/page.js` | Kisi bhi developer ka profile, jaise `/developers/priyacodes` |
| Baaki sab | `app/not-found.js` | Page not found (404) |

**Rule simple hai:** naya page chahiye? `app/` mein folder banao, andar `page.js` rakho. Bas, URL ban gaya.

---

## 1. `app/` – Routes aur special files

### `app/layout.js` ⭐ (sabse important file)

- Har page isi ke andar dikhta hai. Isme `<InteractionsProvider>` (shared state) aur `<AppShell>` (navbar, left sidebar, right sidebar) hain.
- Page badalne pe **layout dobara nahi banta**, sirf beech wala content (`children`) badalta hai. Isliye sidebar ka Follow state navigation ke baad bhi bana rehta hai.
- Fonts: Geist (text), Geist Mono (code), aur **Noto Color Emoji**, taaki emoji har OS pe ek jaise colorful dikhein (Windows ka default emoji font flat hai). Emoji font pehle se load nahi hota, sirf jab koi emoji dikhe.
- `<html>` pe `dark` class lagi hai, isliye **poora app by default dark theme** mein hai. `scheme-dark` se browser ke scrollbars aur inputs bhi dark ho jaate hain. Abhi koi theme toggle nahi hai.

### `app/page.js`, `explore/page.js`, `bookmarks/page.js`, `profile/page.js`

Chhoti files. Bas `components/pages/` se sahi page component render karti hain.

### `app/developers/[username]/page.js`

- `[username]` ke square brackets ka matlab hai **dynamic segment**: URL ka wo hissa kuch bhi ho sakta hai.
- `generateStaticParams`: build ke time pe saare 7 developers ke profile pehle se ready rakh leta hai.
- Koi aur username aaye (jaise `/developers/nobody`) toh `findDeveloperByParam` check karta hai. Developer nahi mila → `notFound()` → 404 page.

### `app/not-found.js`

404 page. Layout ke andar dikhta hai, isliye navbar aur sidebars rehte hain aur user wahan se kahin bhi ja sakta hai. Do case mein aata hai: (1) URL kisi folder se match nahi hua (jaise `/settings`), (2) kisi page ne `notFound()` call kiya.

### `app/loading.js`

Jab koi page server pe ban raha ho, tab **sirf beech wale column** mein skeleton dikhta hai; navbar aur sidebars asli rehte hain. Pehle se bane (prerendered) pages pe ye dikhta hi nahi.

### `app/developers/[username]/loading.js`

Profile ki shape wala skeleton (banner, gol avatar, naam, stats), jab koi naya profile server pe ban raha ho.

### `app/global-error.js`

Agar **root layout hi** (navbar, sidebars, provider) fail ho jaaye, toh `error.js` use nahi pakad sakta. Tab ye page aata hai. Ye apna `<html>`, `<body>`, CSS aur dark theme khud lagata hai, aur sirf saade HTML elements use karta hai (agar shared components hi toote hon). Buttons: Try again, Reload page.

### `app/error.js`

Page banate waqt error aaye toh beech wale column mein "Something went wrong" card, **Try again** aur **Go to home** ke saath. Error ki details sirf console mein jaati hain.

> Dhyan do: `error.js` layout ke andar ke errors pakadta hai, **layout ke khud ke** errors nahi. Uske liye Next.js mein alag `global-error.js` hota hai (abhi nahi banaya).

### `app/globals.css` 🎨 (saare rang yahin)

Global styling: Tailwind, theme colours aur font. Rangon ke liye neeche wala section **"Theme colours kahan rehte hain"** dekho.

---

## 2. `components/layout/` – Page ka dhaancha

| File | Kya karti hai |
|---|---|
| `app-shell.jsx` | 3-column layout: left sidebar, beech mein content, right sidebar. Sabse upar "Skip to main content" link (Tab dabate hi dikhta hai). `<main id="main-content">` pe focus aa sakta hai. Phone pe neeche bottom tab bar ki jagah chhodi jaati hai. |
| `bottom-nav.jsx` | Phone pe neeche fixed tab bar: Home, Explore, Bookmarks, Profile, current tab highlight. `md` se bade screens pe chhupa rehta hai. |
| `nav-link.jsx` | Nav ka link, do `variant`: `sidebar` (icon + label ek line mein) aur `tab` (icon ke neeche chhota label, bottom bar). `usePathname()` se active link **blue highlight**. (Client Component) |
| `navbar.jsx` | Upar ki bar: logo, **beech mein** search, notification bell, avatar. Bade screens pe 3-column grid (`1fr`, search, `1fr`), isliye search hamesha center mein. |
| `user-menu.jsx` | Navbar avatar ka dropdown: naam, My profile / Bookmarks / Explore links, Settings aur Sign out (disabled, auth abhi nahi). Keyboard se chalta hai. |
| `logo.jsx` | Blue box wala `</>` icon + "DevConnect" naam (click → Home) |
| `search-bar.jsx` | Search box with search icon |
| `mobile-nav.jsx` | Mobile pe ☰ button, jo left se menu slide karke kholta hai. Link click karo toh band ho jaata hai. |
| `sidebar.jsx` | Left side: profile card (naam click → `/profile`) + Home/Explore/Bookmarks/Profile links |
| `right-sidebar.jsx` | Right side ke 3 cards: Trending technologies, Suggested developers (naam click → unka profile), Community stats |
| `follow-button.jsx` | Follow / Following. State shared store mein, username se, isliye sidebar, Explore aur profile ke buttons sync rehte hain. "Following" pe hover/focus karo toh "Unfollow" dikhta hai. |

**`nav-link.jsx` mein `<Suspense>` kyun hai?** Cache Components on hone par, agar URL ka username build ke time pata nahi tha (jaise `/developers/nobody`), toh `usePathname()` server pe ruk (suspend) jaata hai. `<Suspense>` us waqt bina highlight wala same link dikha deta hai, taaki baaki layout ban sake. Iske bina build fail hota hai.

---

## 3. `components/feed/` – Posts wala hissa

| File | Kya karti hai |
|---|---|
| `post-card.jsx` | Post card, chhote hisson se bana: `PostHeader` (author + "…" menu), `PostBody` (text mein **#hashtags blue**, images grid), `PostTags` (sirf wo tags jo text mein nahi hain), aur `PostActions`. Khud mein koi hook nahi, isliye server **aur** client dono jagah render ho sakta hai. |
| `post-actions.jsx` | Post ka interactive hissa (client island): Like, Comments, Bookmark, Share. Comment button comments panel kholta/band karta hai. |
| `like-button.jsx` ❤️ | Like/unlike. State shared store mein, isliye same post har page pe same dikhta hai. |
| `bookmark-button.jsx` | Bookmark lagana/hatana; Bookmarks page turant badal jaata hai |
| `comment-section.jsx` | Comments ki list (avatar, naam, time, text) + neeche form |
| `comment-form.jsx` | Comment likhne ka form: live character count (max 300), validation, `Ctrl+Enter` se bhejna |
| `post-menu.jsx` | "…" dropdown: Bookmark, author ka profile, Report post (dusron ke post) ya Delete post (apne post) |
| `share-dialog.jsx` | Share dialog: post ka link aur Copy button |
| `report-dialog.jsx` | Report form dialog: reason (radio, zaroori), details ("Something else" pe zaroori) |
| `delete-post-dialog.jsx` | "Delete this post?" confirm (alert dialog: bahar click karke band nahi hota) |
| `create-post.jsx` | Post likhne ka form, X jaisa: border-less bada text box, neeche toolbar mein **Media** (max 4 images, preview aur hatane ka button) aur **Emoji**, likhte waqt hi count (max 500), gol Post button. Hashtags text mein hi likhte hain (`#React`), wahi post ke tags bante hain (max 5). Sirf image wala post bhi chalta hai. `Ctrl+Enter` se post. Focus card ke ring se dikhta hai. |
| `emoji-picker.jsx` | Emoji button + popover grid (40 emoji). Cursor ki jagah emoji daalta hai, phir focus wapas text box pe. Har emoji ka naam screen reader ko sunai deta hai. |
| `new-posts.jsx` | User ke is session ke likhe posts (client), wahi `PostCard` use karke |
| `bookmarked-posts.jsx` | Bookmarks page pe sirf bookmarked posts dikhata hai (client filter, server-rendered cards) |
| `post-card-skeleton.jsx` | Loading ke time post card ki jagah grey placeholder |

---

## 4. `components/developers/`

| File | Kya karti hai |
|---|---|
| `developer-card.jsx` | Chhota developer card: avatar, naam (click → profile), role, top 3 skills, Follow button. Explore page pe grid mein dikhta hai. |

---

## 4b. `components/profile/` aur `components/providers/`

| File | Kya karti hai |
|---|---|
| `profile/profile-stats.jsx` | Profile ke inline stats (Following, Followers, Posts). Follow karo toh followers +1, apna post likho toh posts +1. |
| `profile/profile-posts.jsx` | Server pe bane posts `children` ki tarah leta hai, apne profile pe naye posts upar jodta hai, aur dono khaali hon toh empty state |
| `profile/profile-skeleton.jsx` | Profile header ki shape ka loading skeleton |
| `providers/interactions-provider.jsx` | Poore app ka shared state (likes, follows, bookmarks, comments, naye posts) aur screen-reader announcer (`useAnnounce`). Root layout mein hai. |

---

## 5. `components/pages/` – Har route ka asli content

| File | Kya karti hai |
|---|---|
| `home-page.jsx` | "Welcome back, Jordan" + create post + feed |
| `explore-page.jsx` | Trending topics, "Developers to follow" grid, "Popular this week" posts |
| `bookmarks-page.jsx` | Saved posts. Kuch saved nahi hai toh "No bookmarks yet". |
| `developer-profile-page.jsx` | Profile page, social-profile layout mein: lamba banner (3:1), bada avatar (128px) jo banner ke kinare pe latakta hai, right side pe "Edit profile" (disabled) ya "Follow", bada naam, @username, bio, role/location/joined, aur inline stats. Phir skills aur posts. |
| `not-found-page.jsx` | "Page not found" + Home aur Explore ke buttons |

`app/` ki `page.js` files patli hain aur asli design yahan hai. Isse `app/` mein sirf routing dikhti hai.

---

## 6. `components/shared/` – Reusable chhote parts

| File | Kya karti hai |
|---|---|
| `action-button.jsx` | Post ke Like/Comment/Bookmark/Share ka **ek reusable button**: icon + label/count, `active` hone pe rang aur bhara icon |
| `page-header.jsx` | Har page ke upar title + chhota description |
| `page-skeleton.jsx` | Loading ke time beech wale column ka skeleton (`app/loading.js` use karta hai) |
| `empty-state.jsx` | Icon + message wala card, jab dikhane ko kuch na ho (no bookmarks, no posts, 404, error) |
| `user-avatar.jsx` | Gol avatar jisme naam ka **pehla letter** hota hai (jaise "Priya Raman" → "P"). Letter `lib/avatar.js` se aata hai. |
| `tech-tag.jsx` | `#React`, `#DevOps` jaise chhote tags |

---

## 7. `components/ui/` – shadcn components

Button, Card, Avatar, Badge, Input, Sheet, Separator, Dialog, Dropdown Menu, Skeleton. Ye shadcn/ui se aaye hain aur baaki components inhe use karte hain.

Milestone 3 mein add kiye (shadcn ke style mein, koi naya package nahi):
- `textarea.jsx`: multi-line field, Input jaisa
- `alert-dialog.jsx`: confirm dialogs ke liye (Base UI `AlertDialog`, `role="alertdialog"`)
- `dropdown-menu.jsx` mein `DropdownMenuLinkItem`: menu ka item jo asli link hai

**Avatar ka size:** custom size (`size-24` jaisa) chahiye toh `size="lg"` mat do. `size="lg"` ki `data-[size=lg]:size-10` class plain `size-*` se strong hai aur tumhara size ignore ho jaata hai.

---

## 8. `data/` – Fake data (UI se alag)

| File | Kya hai |
|---|---|
| `developers.js` | Saare 7 developers: naam, username, role, bio, location, skills, followers, avatar ka rang (light + `dark:` shade). Initials ab store nahi hote, avatar letter `name` se banta hai. **Baaki sab files developers ko username se refer karti hain.** |
| `posts.js` | 3 sample posts. Har post mein bas `authorUsername` hai, poora author nahi. |
| `comments.js` | Har post ke sample comments. Post pe dikhne wali comment ginti isi list ki lambai hai. |
| `bookmarks.js` | Kaunse posts bookmark hain (post ids) |
| `community.js` | Trending tech, suggested developers ke usernames, community stats |
| `navigation.js` | Sidebar ke 4 links + unke icons. Desktop aur mobile dono yahin se lete hain. |
| `current-user.js` | Logged-in user "Jordan Lee" (abhi fake) |

---

## 9. `lib/` – Helpers

| File | Kya karti hai |
|---|---|
| `developers.js` | Data padhne wale functions: `getDeveloper`, `getFeedPosts`, etc. Abhi dummy data (`src/data`) se padhta hai; database wiring agle milestone mein. |
| `db.js` | **Server-only** Prisma client (ek hi instance). pg driver adapter use karta hai, `DATABASE_URL` se connect. Client Component mein kabhi import mat karna. |
| `paths.js` | Saare URLs ek jagah (`paths.developer("priyacodes")` → `/developers/priyacodes`), aur `isActivePath`, jo batata hai kaunsa nav link active hai |
| `avatar.js` | `getAvatarLetter(name)`: first name ka pehla letter, capital mein. Details neeche wale section mein. |
| `interactions.js` | Shared store ka **reducer** (pure function): like, follow, bookmark, comment add, post create/delete. Unit tested. |
| `validation.js` | **Client** forms ki validation (instant feedback): `validatePost`, `validateImages`, `validateComment`, `validateReport`, aur `extractHashtags`/`splitHashtags`. |
| `schemas.js` | **Server** ki Zod schemas (`createPostSchema`, `updatePostSchema`, `createCommentSchema`) + `parse()` jo galat input pe 400 throw karta hai. Server kabhi client validation pe bharosa nahi karta — yahan dobara check hota hai. |
| `a11y.js` | Accessibility helpers: `MAIN_CONTENT_ID`, aur `focusMainContent()` / `isFocusLost()`, jo focused cheez page se hat jaaye (post delete, bookmark hata) toh focus main content pe le aate hain |
| `format.js` | `formatCount`: `1200` → `1.2K`. `formatNumber`: `1871` → `1,871` (profile stats, taaki follow karne pe +1 dikhe). |
| `utils.js` | `cn` (CSS classes jodna) aur `idList` (`aria-describedby` ke liye ids jodna) |

---

## 10. `tests/` – Unit tests (project root mein)

| File | Kya check karta hai |
|---|---|
| `routing.test.mjs` | Har URL ke liye `page.js` file hai; galat usernames reject hote hain; har developer ka username valid hai; active link ka logic sahi hai |
| `avatar.test.mjs` | Avatar letter: normal naam, single naam, extra spaces, lowercase, khaali input, `ß`, alag accent, emoji, aur `Intl.Segmenter` na ho tab bhi; data mein `initials` nahi bacha |
| `theme.test.mjs` | `globals.css` aur Tailwind ke asli colour values se **WCAG contrast** calculate karta hai: text, tags, blue accent, har component ka focus ring, like/trend colours aur har avatar |
| `developers.test.mjs` | Data helpers sahi posts, bookmarks, developers aur comments dete hain |
| `validation.test.mjs` | Post, comment aur report forms ke saare rules: khaali, bahut lamba, galat tags, "Something else" bina details |
| `design-system.test.mjs` | Design system ke guards: components mein hard-coded neutral/blue rang nahi; custom avatar size ke saath `size="lg"` nahi; `outline-hidden` ke focus outline mein `outline-solid` zaroori; hooks wali file pe `"use client"` |
| `interactions.test.mjs` | Store reducer: like/unlike, follow, bookmark, comment, apna post banana/delete karna, data ke post delete na ho paana |
| `schemas.test.mjs` | Server Zod schemas: valid/invalid post, comment; field errors |
| `db.integration.mjs` | **(DB chahiye)** Schema ke rishte: 1-many, m-m, composite key, cascade |
| `services.integration.mjs` | **(DB chahiye)** Backend services: feed, create/update/delete (ownership), comment, like, follow |

Chalane ke liye: `npm test` (Node ka built-in test runner, koi extra package nahi).

## 11. `e2e/` – Browser tests (Playwright, project root mein)

Ye tests asli Chromium browser mein app kholte hain aur user ki tarah click karte hain. Production build pe chalte hain (`playwright.config.mjs` khud build karke server start karta hai).

| File | Kya check karta hai |
|---|---|
| `global-setup.mjs` | Tests se pehle har route ek baar khol ke server "warm up" karta hai, taaki pehle tests cold start ki wajah se timeout na hon |
| `fixtures.mjs` | Har test mein console error ya hydration error aaye toh test fail. Har `page.goto` ke baad React ke hydrate hone (`<html data-hydrated>`) ka wait, taaki click kho na jaaye. Navigation bina reload hui ya nahi, uska helper. |
| `navigation.spec.mjs` | Har page direct khulta hai, sahi link active hota hai, bina reload page badalta hai, back/forward, scroll karne ke baad naya page upar se dikhta hai, layout ka state navigation mein bana rehta hai |
| `profiles.spec.mjs` | Author, Explore cards aur suggestions se profile khulta hai; encoded username (`meilin%2Edev`); Follow vs Edit profile; "No posts yet" |
| `not-found.spec.mjs` | Galat URLs pe 404 page + `noindex`, aur 404 page se wapas app mein jaana |
| `interactions.spec.mjs` | Like button count badhata/ghatata hai, Follow toggle hota hai, Post button text likhne pe hi enable hota hai |
| `posts.spec.mjs` | Post likhna (hashtags highlight, validation, `Ctrl+Enter`, profile pe dikhna), composer ka emoji picker aur images (attach, hatana, sirf image wala post, galat file, 4 se zyada), apna post delete karna, comments (padhna, likhna, ginti har page pe), likes aur bookmarks pages ke beech sync, Share aur Report dialogs |
| `follow-and-menus.spec.mjs` | Follow har jagah sync aur followers +1, hover pe "Unfollow", account menu aur post menu keyboard se |
| `mobile.spec.mjs` | Phone size pe sidebars chhupte hain, ☰ menu khulta hai, link click pe page badalta hai aur menu band hota hai, bottom tab bar navigate karta hai aur aakhri post uske peeche nahi chhupta |
| `accessibility.spec.mjs` | Skip link, post delete aur bookmark hatane ke baad focus aur announcement, menu items ka keyboard outline, empty states ke buttons, har button/link ka naam |
| `theme.spec.mjs` | Dark theme on hai, background aur cards theme tokens se aate hain, inputs ka background sahi token se aata hai, banner pe avatar ka fill solid hai, active link brand colour mein hai, har avatar mein sirf ek letter hai, profile avatar bada (96px+) aur banner pe overlap, navbar search center mein |

Chalane ke liye: `npm run test:e2e`

---

## 12. 🗄️ Database (Prisma + PostgreSQL) — Milestone 5

Backend ke liye **Neon** (hosted PostgreSQL) use karenge, ORM **Prisma 7**. Abhi tak app dummy data (`src/data`) pe chalta hai; ye milestone sirf **database ki neenv** rakhta hai (schema, migrations, seed). App ko DB se jodna agle milestone mein.

### Files

| File | Kya hai |
|---|---|
| `prisma/schema.prisma` | Saare models aur unke rishte (neeche). URL yahan **nahi** hai — Prisma 7 mein wo config/.env mein hoti hai. |
| `prisma/migrations/` | Har schema change ka SQL. `migrate dev` banata hai, `migrate deploy` production pe lagata hai. Git mein commit hote hain. |
| `prisma/seed.mjs` | `src/data` ke dummy data se DB bharta hai. Idempotent (upsert), baar-baar chal sakta hai. |
| `prisma7.config.ts` | Prisma 7 ka config: schema path, migrations path, seed command, `DATABASE_URL`/`DIRECT_URL`. |
| `src/lib/db.js` | Ek hi Prisma client (server-only), pg adapter ke saath. |
| `src/generated/prisma/` | Generated client (git-ignored). `prisma generate` banata hai. |
| `.env` | `DATABASE_URL` aur `DIRECT_URL` (git-ignored). `.env.example` template hai. |

### Models aur rishte

| Model | Kya | Rishte |
|---|---|---|
| `User` | Developer (username unique, name, role, bio, skills[]) | — |
| `Post` | Feed ka post (content, images[]) | **1-to-many**: ek author (`User`) |
| `Comment` | Post pe comment | **1-to-many**: ek `Post`, ek author (`User`) |
| `Tag` | Technology tag | **many-to-many** `Post` ke saath (implicit `_PostTags`) |
| `Like` | Kis user ne kaunsa post like kiya | **many-to-many** `User`↔`Post` (explicit, composite key) |
| `Bookmark` | Saved posts | **many-to-many** `User`↔`Post` (explicit) |
| `Follow` | Kaun kisko follow karta hai | **self many-to-many** `User`↔`User` |

- **One-to-many:** `User → Post`, `User → Comment`, `Post → Comment`.
- **Many-to-many:** `Post ↔ Tag` (implicit join), aur `Like`/`Bookmark`/`Follow` explicit join models (har ek ka apna `createdAt` + composite primary key, jo duplicate rok deta hai).
- **Cascade delete:** User delete → uske posts/comments/likes bhi delete (FK `ON DELETE CASCADE`).
- **Indexes:** feed ke liye `Post.createdAt`, aur har foreign key / count query pe index.

### Prisma 7 ki khaas baatein (purane Prisma se alag)

- Koi built-in query engine nahi; client ek **driver adapter** (`@prisma/adapter-pg` + `pg`) se baat karta hai. Wahi adapter local Postgres, Neon, kahin bhi chalta hai — sirf `DATABASE_URL` badalti hai.
- `DATABASE_URL` schema mein nahi, **config/.env** mein. `.env` apne aap load nahi hoti — config `import "dotenv/config"` karta hai.
- Client `node_modules` mein nahi, `src/generated/prisma` mein banta hai (TypeScript). Next.js use transpile kar leta hai; schema badlo toh `prisma generate` dobara chalao.

### Commands

| Command | Kya karta hai |
|---|---|
| `npm run db:generate` | Client (re)generate |
| `npm run db:migrate` | Migration banao + local DB pe lagao (dev) |
| `npm run db:deploy` | Pending migrations production DB pe lagao |
| `npm run db:seed` | Seed data daalo |
| `npm run db:studio` | Prisma Studio (DB browser) |
| `npm run db:reset` | DB reset + migrations (⚠️ data chala jaata hai; Prisma pehle consent maangta hai) |
| `npm run test:db` | Integration tests (chalu DB chahiye) |

### Local Postgres (verification ke liye)

Is milestone ko Docker ke local Postgres pe verify kiya:
```
docker run -d --name devconnect-pg -e POSTGRES_USER=devconnect   -e POSTGRES_PASSWORD=devconnect -e POSTGRES_DB=devconnect   -p 5433:5432 postgres:17-alpine
```
Hata do: `docker rm -f devconnect-pg`.

### Neon pe jaana (sirf env badalni hai)

1. [neon.tech](https://neon.tech) pe project banao.
2. Dashboard → Connection Details se do URLs lo aur `.env` mein daalo:
   - `DATABASE_URL` = **Pooled** connection (host mein `-pooler`), already `?sslmode=require`.
   - `DIRECT_URL` = **Direct** connection (wahi host, `-pooler` ke bina) — migrations isse chalti hain.
3. `npm run db:deploy && npm run db:seed`.

Code mein kuch nahi badalta — Prisma + pg adapter Neon ke Postgres se waise hi baat karta hai. (Edge runtime chahiye toh `@prisma/adapter-neon` alternative hai, jo Neon ka serverless driver use karta hai.)

---

## 13. 🔌 Backend API (Milestone 6) — Route Handlers, Server Actions, services

Database ab bana hai (Milestone 5); ye milestone uske upar **backend** banata hai: REST route handlers, Server Actions, server-side queries, Zod validation aur ek jaisa error handling. **App abhi bhi dummy data pe chalta hai** — ye backend layer ready hai, UI ko isse jodna aage. (Auth abhi nahi; `getCurrentUser()` filhaal seeded demo user lautata hai.)

### Teen parat

```
Route Handler (src/app/api/.../route.js)   Server Action (src/app/actions.js)
                     \                       /
                      \  dono inhe call karte hain  /
                       v                     v
                 Services (src/server/services/*.js)  <- yahan asli kaam
                              |
                         Prisma (src/lib/db.js) -> PostgreSQL
```

Services pure async functions hain (koi Next.js API nahi), isliye plain Node se test ho jaate hain. Route handlers HTTP sambhalte hain; Server Actions components se seedha call hote hain.

### `src/server/`

| File | Kya |
|---|---|
| `services/posts.js` | `listFeed` (keyset pagination), `getPost`, `createPost`, `updatePost`, `deletePost`. Update/delete pe **ownership check** (apna hi post). |
| `services/comments.js` | `listComments`, `addComment` |
| `services/likes.js` | `likePost`, `unlikePost` — idempotent, live count |
| `services/follows.js` | `followUser`, `unfollowUser` — khud ko follow nahi; idempotent |
| `current-user.js` | `getCurrentUser()` — abhi seeded user; auth aane pe sirf yahi badlega |
| `serialize.js` | Prisma rows → saaf JSON (har jagah ek jaisa post/comment shape) |
| `errors.js` | `AppError` + helpers (`notFound`, `forbidden`, `badRequest`, `conflict`) aur `toClientError` jo Zod/Prisma errors ko sahi HTTP status mein badalta hai, bina internal detail leak kiye |
| `http.js` | Route handler wrapper `handle()` (errors → JSON), `json()`, `readJson()` |

### Route Handlers (`src/app/api/`)

| Route | Methods |
|---|---|
| `/api/posts` | `GET` (feed), `POST` (create → 201) |
| `/api/posts/[id]` | `GET`, `PATCH` (edit), `DELETE` |
| `/api/posts/[id]/comments` | `GET`, `POST` |
| `/api/posts/[id]/likes` | `POST` (like), `DELETE` (unlike) |
| `/api/developers/[username]/follow` | `POST`, `DELETE` |
| `/api/health/db` | `GET` (counts) |

Status codes: `200` ok, `201` created, `400` galat input (field errors ke saath), `403` dusre ka post, `404` nahi mila, `405` galat method (Next auto), `409` duplicate.

### Server Actions (`src/app/actions.js`)

`"use server"` file. Har export ek mutation hai jo seedha POST se bhi call ho sakta hai, isliye har ek **phir se auth aur validate** karta hai (services ke through), phir `revalidatePath` se UI refresh karta hai. `{ ok, data }` ya `{ ok: false, error }` lautate hain. Example: `createPostAction`, `likePostAction`, `followAction`.

### Zod validation

Server ka sach `src/lib/schemas.js` (Zod) hai. Client ki `validation.js` sirf turant feedback deti hai; server kabhi uspe bharosa nahi karta — har request yahan dobara validate hoti hai (defense in depth).

### Verify

- `npm test` — Zod schema unit tests (DB nahi chahiye).
- `npm run test:db` — services + schema integration tests (DB chahiye).
- Live HTTP: har method curl se check kiya (200/201/400/403/404/405), aur `/api/health/db` ne live counts diye.

---

## 14. 🔐 Authentication (Milestone 7) — Auth.js, sessions, roles

Milestone 6 ka `getCurrentUser()` ek stub tha; ab real auth hai: **Auth.js v5**, email+password login, **JWT session**, aur server-side authorization. **App UI abhi bhi dummy data pe** — login/register pages kaam karte hain. Navbar mein ek **"Sign in" button** hai (`/login`); session-aware navbar aur working Sign out UI-wiring milestone mein (account menu ka Sign out abhi disabled, taaki e2e intact rahe).

### Files
| File | Kya |
|---|---|
| `src/auth.config.js` | Edge-safe base config: JWT + session callbacks (id, username, accountRole), signIn page `/login` |
| `src/auth.js` | `NextAuth()` + Credentials provider. `authorize()` = loginSchema + DB lookup + scrypt verify. Exports `handlers, auth, signIn, signOut` |
| `src/app/api/auth/[...nextauth]/route.js` | Auth.js ke GET/POST endpoints |
| `src/lib/password.js` | `hashPassword`/`verifyPassword` — Node built-in `scrypt`, zero dependency, constant-time |
| `src/server/services/users.js` | `registerUser()` — Zod + uniqueness + hash + create |
| `src/server/current-user.js` | `getCurrentUser()` (throws 401), `getOptionalUser()` (null), `assertAdmin()` — session se |
| `src/app/login/page.js`, `register/page.js` | Auth pages (patli, forms render karti hain) |
| `src/components/auth/login-form.jsx`, `register-form.jsx` | Client forms (`signIn` / `registerAction`) |

### Model change
`User` mein `email` (unique), `passwordHash`, aur `accountRole` (`USER`/`ADMIN` enum — authorization role, display `role` job-title se **alag**). Migration `add_auth_fields`. Seed har demo user ko `email` + password `password123` (dev only), sab `USER`.

### Rules
- **Public read, login for writes:** feed/post GET logged-out bhi 200; mutations (POST/PATCH/DELETE) pe 401.
- **Ownership + roles:** apna post hi edit/delete; `ADMIN` kisi bhi post ko delete kar sakta (moderation).
- **Sessions JWT** (Credentials provider ke saath zaroori). `AUTH_SECRET` `.env` mein chahiye (`npx auth secret`).
- **Server kabhi client auth pe bharosa nahi** — har mutation getCurrentUser + Zod re-validate.

### Next.js 16 note
`next-auth@beta` (v5.0.0-beta.32), install `--legacy-peer-deps`. Next 16 ne `middleware.ts` ko `proxy.ts` rename kiya; hum middleware use nahi karte — protection server-side (`getCurrentUser`) se hai. Lint ke liye `typescript@6` pin kiya (typescript-eslint abhi TS7 support nahi karta).

### Tests
`tests/auth.test.mjs` (password + schemas, DB nahi chahiye), `tests/auth.integration.mjs` (register, duplicate email/username, lowercase — DB chahiye). `npm run test:db` ab serial (`--test-concurrency=1`) chalti hai.

---

## 15. 👤 Profiles & interest onboarding (Milestone 8)

Signed-in user ab apni **profile edit** kar sakta hai aur **interests** chun sakta hai (Tag slugs), sab DB mein save. Milestone 7 ka disabled "Edit profile" button ab kaam karta hai. **Interests[]** recommender (Phase 5) ke liye base hai. Feed aur doosre developers ke pages abhi bhi dummy data pe — reads **Milestone 9** mein wire honge.

### Files
| File | Kya |
|---|---|
| `src/app/onboarding/page.js` | Interest picker page (login zaroori; warna `/login`). "Edit interests" ke liye bhi yahi (pre-selected) |
| `src/components/onboarding/interest-picker.jsx` | Client: Tag chips toggle (max 30) → `setInterestsAction` |
| `src/app/profile/page.js` | **Session-aware:** logged-in → real DB `OwnProfile`; logged-out → wahi dummy demo profile (disabled Edit) |
| `src/components/profile/own-profile.jsx` | Signed-in user ka real profile (server): counts, skills, interests, apne posts, working Edit |
| `src/components/profile/edit-profile-dialog.jsx` | Client dialog: name/role/bio/location/skills → `updateProfileAction` |
| `src/components/profile/readonly-post-card.jsx` | Real post ka read-only server card (interactive feed M9 mein DB se judega) |
| `src/server/services/users.js` | `getOwnProfile`, `updateProfile`, `setInterests`, `listInterestOptions`, `getInterestSlugs` |
| `src/server/services/posts.js` | `listByAuthor()` — user ke apne posts (serialized) |

### Model change
`User` mein `interests String[] @default([])` — Tag slugs ki scalar list (`skills` jaisa). Migration `add_interests` (non-destructive: empty array default). Koi naya table nahi — slug seedha `Tag.slug`/recommender se match karta hai.

### Rules
- **/profile session-aware:** logged-out wala path chhua nahi gaya, isliye 72 e2e intact.
- **Interests write pe validate:** sirf real Tag slugs store hote hain; unknown drop, de-dup, order preserve.
- **Request-time session read:** `/profile` + `/onboarding` mein `await connection()` (warna Next prerender pe `crypto` error).
- Naya signup → auto sign-in → `/onboarding`.

### Tests
`tests/profile.integration.mjs` (getOwnProfile, updateProfile, setInterests filter/de-dup/order, listInterestOptions, listByAuthor — DB chahiye). `tests/schemas.test.mjs` mein updateProfile/interests unit tests. `tests/db.integration.mjs` ka user count ab `>= 7` (real signup possible hai).

---

## 16. 📝 Post types & corpus seeding (Milestone 9)

Do cheezein: har post ab ek **type** rakhta hai, aur ek **corpus ingestion** pipeline hai jo tech-subreddit content ko DevConnect posts mein badalti hai (recommender ka "seed content" — Role 1). Corpus ka bhaari kaam (download/filter) **Google Colab** mein hota hai; app sirf chhota export file ingest karti hai. **Feed abhi bhi dummy data pe** — corpus posts feed mein M11 mein dikhenge.

### Post.type
`Post.type` enum: `TEXT` / `CODE` / `SHOWCASE` / `QUESTION` (default `TEXT`). Migration `add_post_type` (non-destructive) + `Post_type_idx` index (type-aware ranking ke liye). `createPost`/`updatePost` type accept + validate karte hain (Zod `postType`). `inferPostType(content)` (pure heuristic) seeded corpus posts ko type deta hai.

### Corpus ingestion (bridge: subreddit = Tag)
| File | Kya |
|---|---|
| `src/lib/corpus-normalize.js` | Pure normalisers (prisma-free, unit-tested): `subredditToTag`, `authorToUsername`, `normalizeRecord` |
| `src/server/services/corpus.js` | `ingestCorpus(records)` — Prisma writes, **idempotent** (post id = `corpus-<externalId>`), subreddit→Tag, author→login-less User |
| `prisma/seed-corpus.mjs` | `npm run db:seed:corpus` — file padhti hai, `ingestCorpus` call karti hai. `CORPUS_FILE=...` se apna Colab export |
| `prisma/seed-data/corpus-sample.json` | Committed representative sample (16 dev posts) — Colab export ka format dikhata hai |
| `src/server/services/posts.js` | `countsByType()` — content-management overview (har type ka zero-filled count) |

Format spec: **`doc/corpus-import.md`**. Corpus seed **additive aur alag** hai (base `prisma/seed.mjs` ko nahi chhoota), isliye base demo counts intact. Corpus users ke paas email/password nahi (sign in nahi kar sakte). License: Engage Corpus CC-BY-NC-4.0 (non-commercial).

### Tests
`tests/corpus.test.mjs` (unit: inferPostType + normalisers, DB nahi chahiye), `tests/corpus.integration.mjs` (ingest/idempotency/skip-malformed + createPost/updatePost type + countsByType — isolated `itest` fixture, cleanup ke saath). `tests/schemas.test.mjs` mein post-type schema tests.

---

## 17. 🔁 Social interactions (Milestone 10)

like / comment / bookmark / follow ka server-side layer **poora aur consistent**. Likes/follows M6 mein the; comments ka add/list tha. Ab: **bookmark** ka service/API/action (jo missing tha), **comment delete**, aur har op pe **dedupe + consistency**. **Feed/interactions UI abhi dummy data pe** — in buttons ko DB se jodna **M11** mein.

| Interaction | Service | API | Dedupe / consistency |
|---|---|---|---|
| Like / unlike | `likes.js` | `POST/DELETE /api/posts/[id]/likes` | upsert/deleteMany; `likes` count + `likedByViewer` |
| Comment add | `comments.addComment` | `POST /api/posts/[id]/comments` | post ke `_count` se count |
| Comment delete | `comments.deleteComment` **(naya)** | `DELETE .../comments/[commentId]` | comment-author / post-author / ADMIN; missing → 404 |
| Bookmark / unbookmark | `bookmarks.js` **(naya)** | `POST/DELETE /api/posts/[id]/bookmark` | upsert/deleteMany; **private**; `bookmarkedByViewer` |
| Follow / unfollow | `follows.js` | `POST/DELETE /api/developers/[username]/follow` | upsert/deleteMany; self-follow reject; `followers` count |

**Dedupe:** composite primary keys (`userId,postId` aur `followerId,followingId`) DB level pe duplicate rokte hain; writes `upsert` (idempotent), deletes `deleteMany` (absent ho to error nahi). **Consistency:** har op fresh state (count + viewer flag) deta hai; post delete apne comments/likes/bookmarks ko cascade karta. Bookmarks **private** hain (koi public count nahi). `bookmarks.listBookmarkedPosts(user)` service bhi hai (bookmarks page M11 mein wire hogi). `postInclude` ab `posts.js` se export hota hai (bookmark list wahi feed-shape reuse kare).

### Tests
`tests/interactions.integration.mjs` (DB chahiye): like/bookmark/follow dedupe + idempotency, comment-delete authorization, missing-post 404, post-delete cascade — throwaway `m10_` users (user delete cascade se cleanup).

---

## 18. 🧭 Feed & discovery (Milestone 11)

Yahan dummy UI **live DB se wire** hoti hai. Signed-in user ko **personalized feed**, **search** (developers + posts), aur **pagination** milta hai. Logged-out users ko wahi pehle wala dummy demo dikhta hai (e2e green rehta hai).

### Session-aware routing (middleware rewrite)

`/`, `/explore`, `/bookmarks` ko **statically prerender** hi rakha (fast first paint, zero per-nav server work — isi pe 72 logged-out e2e depend karte hain). Signed-in user ko **same URL pe** dynamic, DB-backed version chahiye tha. Pehle page ke andar `connection()` + auth branch try kiya tha, par usse ye teen routes **dynamic** ban gaye aur `fullyParallel` e2e load pe har soft-nav ka server render 5s assertion ko blow karta tha (contention).

Fix: `src/middleware.js` (Next 16 mein convention `proxy`, warning aata hai par chalta hai) edge-safe `authConfig` se session cookie decode karta hai aur signed-in request ko rewrite karta hai:

| Public (static, logged-out) | Rewrite target (dynamic, signed-in) | Content |
|---|---|---|
| `/` | `/home` | `DbHome` — personalized feed + composer |
| `/explore` | `/discover` | `DbExplore` — suggested developers |
| `/bookmarks` | `/saved` | `DbBookmarks` — saved posts |

URL nahi badalta (rewrite, redirect nahi), to navbar active-link highlight waise ka waisa. DB routes `getOptionalUser()` + `redirect("/login")` se guard karte hain, so direct `/home` hit logged-out → login.

**Prefetch gotcha:** Next ek static route ka prefetch middleware-rewrite ke through dynamic route pe nahi bhej sakta — prefetch **404** deta hai (signed-in user ke console pe error). Isliye in teen paths ke nav links prefetch **disable** karte hain via `AppLink` (`src/components/shared/app-link.jsx`), jo `sessionRewritePaths` (single source of truth, `lib/paths.js`) ko dekh ke prefetch off karta hai. Click navigation unaffected.

### Services

| Service | Kya karta hai |
|---|---|
| `feed.js` `listPersonalizedFeed(user, {offset, limit})` | Heuristic scoring: follow (W=3), interest-tag match (1.5/tag, cap 3), recency (~daily half-life), popularity (log1p likes ×0.3), same-author diversity penalty. Apne posts exclude. `CANDIDATE_WINDOW=300`, offset pagination, `{posts, nextOffset}`. |
| `search.js` `search(viewer, query, {limit})` | Posts (content / tag label+slug, case-insensitive) + developers (name / username / skills). Signed-in viewer ko `followedByViewer` annotate karta hai. `{query, posts, developers}`. |
| `users.listSuggestedDevelopers(user, {limit})` | Jinhe follow nahi karte, follower-count desc. Explore/discover ke liye. |

`loadMoreFeedAction(offset)` (`actions.js`) read-only server action — "Load more" pagination `DbFeedClient` se.

### UI (`src/components/feed/db/`)

`DbHome`, `DbExplore`, `DbBookmarks` (server components, real DB se read). Client bits: `DbFeedClient` (feed state + prepend-on-create + Load more), `DbCreatePost` (post-type select, M9), `DbPostCard` / `DbPostActions` / `DbLikeButton` / `DbBookmarkButton` / `DbComments` (lazy fetch, add/delete-own), `DbFollowButton`, `DbDeveloperCard`. Search page `src/app/search/page.js` (public read; follow button sirf signed-in). Search bar native GET form (`action="/search"`).

### Tests
`tests/feed.integration.mjs` (DB): feed ranking (follow/interest/recency order), pagination (`nextOffset`), search (post + developer match) — throwaway `m11_` users + `m11*` tags, cleanup. `e2e/authenticated.spec.mjs` (naya): seeded user (`jordanlee@devconnect.test` / `password123`) login karke DB home/search/explore render read-only verify karta. `e2e/global-setup.mjs` ab ek signed-in warm-up bhi karta (DB path cold na rahe).

---

## 19. 🔔 Notifications (Milestone 12)

Follow / like / comment pe recipient ko **in-app notification** milta hai. Live **unread count** navbar bell pe, aur ek `/notifications` page jahan list + "Mark all as read" hai.

### Model

`Notification` (migration `add_notifications`, non-destructive naya table + `NotificationType` enum FOLLOW/LIKE/COMMENT):

| Field | Note |
|---|---|
| `recipientId` | kisko notify karna hai (User, cascade) |
| `actorId` | kisne trigger kiya (User, cascade) |
| `type` | FOLLOW / LIKE / COMMENT |
| `postId?` | LIKE/COMMENT ke liye post (cascade); FOLLOW pe null |
| `commentId?` | COMMENT ke liye comment (cascade) — isi se undo kaam karta |
| `read` | default false |

Index: `(recipientId, createdAt)` list ke liye, `(recipientId, read)` unread-count ke liye.

### Generation + undo-consistency (service layer)

`notifications.js` ke helpers (`createNotification` / `removeLikeNotification` / `removeFollowNotification`) ek `db` (prisma ya transaction client) lete hain, taaki trigger karne wali action ke saath **ek hi transaction** mein chalein. Hooks:

| Event | Generate | Undo → remove |
|---|---|---|
| Like (`likes.js`) | `createMany({skipDuplicates})` ka `count>0` → naya like → LIKE notif | `unlikePost` → `removeLikeNotification` |
| Follow (`follows.js`) | same pattern → FOLLOW notif | `unfollowUser` → `removeFollowNotification` |
| Comment (`comments.js`) | `addComment` → COMMENT notif (with `commentId`) | `deleteComment` → **DB cascade** `commentId` pe (koi manual code nahi) |

**Self-action pe koi notif nahi** (`createNotification` recipient===actor pe skip). `skipDuplicates` ka count idempotency deta — retry pe double notif nahi. Post delete → uske LIKE/COMMENT notifs cascade.

### Read side + UI

`listNotifications(user,{limit,offset})`, `countUnread(user)`, `markAllRead(user)`. API `GET /api/notifications/unread-count` (signed-out pe `{count:0}`, 401 nahi). Action `markAllNotificationsReadAction`.

**Layout static rehna chahiye (M11)** — isliye navbar bell ek chhota **client island** `NotificationBell` hai jo mount + window-focus pe count fetch karta (layout session nahi padhta, warna sab dynamic ho jata). `/notifications` page dynamic + signed-in (getOptionalUser + redirect login); visit pe kuch read-mark NAHI hota (woh explicit button `MarkAllReadButton`), to page pure read hai.

### Seed + Tests
`prisma/seed.mjs` ka `seedNotifications()` demo user (jordanlee) ke liye notifications banata — already-seeded follows/likes/comments se DERIVED (deterministic ids, idempotent, unread rehte). `tests/notifications.integration.mjs` (`m12_` throwaway users): generate-on-action, no-self-notif, remove-on-undo, comment-delete + post-delete cascade, countUnread/markAllRead. `e2e/authenticated.spec.mjs` mein ek read-only test: bell count + `/notifications` list.

---

## 20. 🔎 SEO & metadata (Milestone 13)

M13 "Advanced Next.js" tha, par SSR/SSG (PPR), streaming/Suspense, aur **optimistic updates** (like/bookmark/follow buttons M11 mein hi optimistic the) pehle se ho chuke the. To M13 ka asli kaam **SEO** raha (caching layer jaan-boojh ke chhoda — M11 ke static/dynamic balance ko risk mein na daalne ke liye).

### Site config + metadata

`src/lib/site.js` — `siteUrl` (`NEXT_PUBLIC_SITE_URL` se, warna localhost:3000), `siteName`, `siteDescription`, `absoluteUrl(path)`. Koi import nahi, to client-safe.

Root `layout.js` metadata upgrade:
- `metadataBase` — saari relative URLs (OG image, canonical) ko absolute banata.
- `title: { default: "DevConnect", template: "%s · DevConnect" }` — har page sirf apna naam set kare ("Explore" → "Explore · DevConnect"). Purane full titles ("Sign in · DevConnect") ko **bare** kiya.
- `openGraph` + `twitter` defaults — ek branded static OG image `public/og-default.png` (1200×630, Pillow se banayi, dark + blue-600 brand).

### Dynamic metadata + structured data

| Route | Kya |
|---|---|
| `/developers/[username]` | `generateMetadata` — per-person title `Name (@user)`, bio description, canonical, `og:type=profile`. Plus **Person JSON-LD** (name, jobTitle, knowsAbout, url). |
| `/search` | `generateMetadata` — title query se; result pages `robots: { index: false }` (thin/infinite). |
| `/` (home) | **WebSite JSON-LD** + `SearchAction` (sitelinks search box → /search). Static rehta. |
| `/explore`, `/bookmarks` | static title + canonical. |

JSON-LD ek chhoti `JsonLd` component (`src/components/shared/json-ld.jsx`) se — `<` ko escape karti hai taaki user bio `</script>` se bahar na nikal paye.

### Crawl files

- `src/app/sitemap.js` → `/sitemap.xml`: public routes (/, /explore, /login, /register) + har developer profile (dummy data se, no DB).
- `src/app/robots.js` → `/robots.txt`: public allow; `/api/`, `/onboarding`, `/profile`, signed-in routes (`/home`,`/discover`,`/saved`,`/notifications`), aur `/search` disallow; sitemap advertise.

### Tests
`e2e/seo.spec.mjs` (logged-out — jaisa crawler dekhta): robots.txt rules + sitemap, home OG/Twitter/WebSite JSON-LD, developer profile ka per-person title + Person JSON-LD, title template. Koi DB/schema change nahi, to integration suite unchanged.

---

## 21. 🔐 Security & performance (Milestone 14)

Pehle se strong base tha (Zod validation har input pe, service-layer authz + ownership checks, typed errors jo internals leak nahi karte, achhe indexes, React auto-escape). M14 ne uske upar **hardening** add kiya — kuch bhi refactor nahi, sirf naye guards.

### Rate limiting (Postgres-backed fixed window)
- `src/server/rate-limit.js` — `enforce(rule, id)` ek atomic upsert `"RateLimit"` table pe chalata (window expire hua to reset, warna increment); limit cross → `429` (`Retry-After` header). **Transport layer only** — services isko nahi chhute, isliye seed aur integration tests (jo services ko seedhe call karte) kabhi throttle nahi hote.
- Kyun Postgres aur Map nahi: Vercel pe har request alag serverless instance pe ja sakti hai, to per-instance counter production mein kuch enforce nahi karta. Shared DB counter sahi hai, free hai, extra infra (Redis) nahi chahiye.
- Kahan laga: saare authenticated **mutations** (server actions ka `run()` choke point + mirror REST route handlers), **register** (per-IP), aur **login** (`authorize()` mein per-IP, over-limit = failed sign-in taaki account-existence leak na ho). Buckets: auth 10/15min, post 15/min, comment 30/min, general write 60/min.

### Input sanitization
- `imageUrl` schema ab **safe-scheme allowlist**: sirf `http(s)://`, app-relative `/…`, `blob:` (local preview), `data:image/…`. `javascript:`, `data:text/html`, `vbscript:`, `file:` reject — stored value kabhi script-bearing URL na ban paye.

### Security headers (`next.config.mjs` → `headers()`)
Har route pe: `Content-Security-Policy` (default-src 'self'; object/base/frame/form locked; img-src data:/blob:/https:), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`. CSP mein `script-src 'unsafe-inline'` rakha (Next App Router + PPR inline bootstrap scripts; nonce-based CSP future hardening — milestone doc mein noted).

### Indexing
- `Post` `[authorId]` → **`[authorId, createdAt]`** (profile feed: author ke posts newest-first, sort index se).
- `Comment` `[postId]` → **`[postId, createdAt]`** (post ke comments oldest-first).
- Migration `20261225130000_security_perf` — non-destructive (index change = koi data loss nahi) + `RateLimit` table.

### Monitoring (in-app, lightweight)
- `src/server/logger.js` — ek JSON line per event (`request` / `request_error` / `rate_limited`), koi body/credential nahi. `handle()` ab har route ko time karke log karta; Next ke control-flow signals (`NEXT_*` digest: redirect/notFound/prerender bail-out) re-throw hote hain, 500 mein convert nahi.
- `src/app/api/health` — cheap liveness probe (DB nahi chhuta; `/api/health/db` wo karta).

### Tests
- Unit: `schemas.test.mjs` mein safe/dangerous image-URL scheme tests (+2).
- Integration: `tests/rate-limit.integration.mjs` — under-limit allow, over-limit 429, per-id isolation, window reset (throwaway `m14_` keys).
- E2E: `e2e/security.spec.mjs` — security headers present + `/api/health` ok. `global-setup.mjs` ab har run se pehle `RateLimit` clear karta (raw `pg`, kyunki Prisma `.ts` client Playwright setup context mein load nahi hota) — localhost pe sab ek hi IP share karte, warna auth counter re-runs ke across jama ho ke login block kar deta.

---

## 22. 🏭 CI/CD & production readiness (Milestone 15)

Testing pehle se 3 tier pe thi (unit/integration/e2e); M15 ne unko ek **GitHub Actions pipeline** mein daala aur deploy-reproducibility ke chhote gaps band kiye. Koi app code change nahi.

### CI pipeline (`.github/workflows/ci.yml`)
Push/PR to `master` (+ manual dispatch) pe 3 parallel jobs:
- **quality** — `npm ci` → `db:generate` → `lint` → `test` (unit) → `build`. **Koi DB nahi**: build static pages dummy data se prerender karta, dynamic pages prerender nahi hote, aur Prisma client query tabhi karta jab koi request aaye — isliye build ko reachable DB ki zaroorat nahi (placeholder `DATABASE_URL` kaafi; locally unreachable URL se verify kiya).
- **integration** — ek throwaway `postgres:17` **service container** (kabhi real Supabase nahi), fir `db:generate` → `db:deploy` → `db:seed` → `test:db`.
- **e2e** — wahi postgres service + seed, `playwright install --with-deps chromium`, fir `test:e2e` (jo khud build+start karta). GitHub `CI=true` set karta to config retries:2 use karta, server reuse nahi.
- Concurrency: naya push purane run ko cancel kar deta. e2e fail pe `playwright-report` artifact upload hota.

**Fresh-DB verify:** CI empty DB pe saari 6 migrations deploy karke seed karta — ye flow ab tak Supabase pe sirf **incremental** chala tha. Local Prisma dev Postgres (no Docker) pe scratch se verify kiya: 6 migrations clean, seed (7 users/3 posts/…), integration 51/51.

### Production-readiness housekeeping
- **`db:*` npm scripts** ab `--config prisma7.config.ts` pass karte (pehle flag missing tha → scripts config hi load nahi karte the; sirf manual `npx prisma … --config` chalta tha). Ab `npm run db:deploy`/`db:seed`/`db:generate` seedhe kaam karte — reproducible deploy/CI ke liye zaroori.
- **`.nvmrc` (22)** + `package.json` `engines.node >=22` — CI aur deploy ek hi Node pin karein.
- **`.npmrc` `legacy-peer-deps=true`** — next-auth beta ka peer conflict `npm ci` ko na tode (pehle manually `--legacy-peer-deps` dena padta tha).

---

## 23. 🚀 Deployment & launch (Milestone 16)

Repo ko **Vercel + Supabase** pe deploy-ready banaya. Actual deploy developer ke Vercel account se hota (outward-facing), isliye yahan config + runbook + smoke-test banaye — deploy ke steps `doc/deployment.md` mein.

### Deploy artifacts
- **`vercel.json`** — framework nextjs; build command `npm run db:generate && npm run build` (Vercel pe Prisma client build se pehle generate ho, kyunki generated client git-ignored hai). Install default (`.npmrc` legacy-peer-deps respect hota).
- **`scripts/smoke.mjs`** (`npm run smoke -- <url>`) — post-deploy smoke test, pure Node fetch, READ-only (prod pe safe): home + security headers, `/api/health`, `/api/health/db` (DB reachable), `robots.txt`, `sitemap.xml`, `/login`. Koi bhi fail → exit 1. Local prod server (`next start`) pe verify kiya: 6/6 pass (DB probe users=8).
- **`.env.example`** mein `NEXT_PUBLIC_SITE_URL` add (prod origin: metadataBase / canonical / OG / sitemap).
- **`doc/deployment.md`** — step-by-step runbook (env vars, manual `db:deploy`, Vercel import + env, `NEXT_PUBLIC_SITE_URL` set + redeploy, smoke, custom domain later).

### Key decisions (user-approved)
- **I prep, developer deploys** — session se koi outward Vercel action nahi.
- **Vercel subdomain abhi** — `NEXT_PUBLIC_SITE_URL = https://<app>.vercel.app`; custom domain baad mein ek env change.
- **Migrations manual** — `npm run db:deploy` deploy se pehle machine/CI se; build command mein migrate nahi (ephemeral build ke andar schema change risky).
- **Pooler**: dono URLs session pooler **5432** (6543 transaction pooler pg adapter todta). Build ko DB nahi chahiye (static prerender), to env vars runtime + generate ke liye.

---

## 24. 🖼️ Rich media & emoji (Milestone 17)

Post composer mein ab **image + video upload, GIF search, aur full emoji picker** hai. `Post.images` (String[]) pehle se tha; is milestone ne upload backend + UI + card rendering jode. Standard limits: ek post mein **4 images/GIF _ya_ 1 video** (≤50 MB) — dono mix nahi.

### Upload backend (server-side, auth-gated)
- **`src/lib/media.js`** — pure helpers (client + server dono use karte): allowed types (image: png/jpeg/webp/gif/avif; video: mp4/webm/mov), per-kind size cap (image 5 MB, video 50 MB), `mediaObjectPath()` (random uuid + sahi extension), `checkUploadFile()`, `isVideoUrl()` (card decide karta `<img>` vs `<video>` — URL ka extension dekh ke, kyunki hamare storage path mein hamesha asli extension hota).
- **`src/server/storage.js`** — SERVER-ONLY Supabase Storage uploader. Raw REST (koi SDK nahi), service/`sb_secret_` key se (`apikey` + `Authorization` dono headers, taaki legacy service_role JWT aur naya secret key dono chalein). Bucket `post-media` (public read). Public URL `Post.images` pe save hota (SAFE_IMAGE_URL allowlist `https:` accept karta).
- **`src/app/api/uploads/route.js`** — POST multipart, ek `file`. `getCurrentUser()` (signed-in only) + rate-limit (`RL.upload`, 30/min/user). Type + size server-side validate, phir upload → `{ url }`. Real bytes pe bhi size recheck (client `file.size` spoof-proof).
- **`src/app/api/gifs/route.js`** — GIF search proxy. Key server-side (client ko kabhi nahi milti). **Giphy (`GIPHY_API_KEY`)** ya **Tenor (`TENOR_API_KEY`)** — jo bhi set ho (Giphy preferred). `RL.gif`. Query par (`new URL(request.url)`) request-time rehta.

### Composer + rendering (client)
- **`src/components/feed/db/db-create-post.jsx`** — unified `media` array (kind: image/gif/video, status: uploading/ready). Image/video alag file inputs, "4 images _ya_ 1 video" rule `handleFiles` mein. Blob previews (image `<img>`, video `<video controls>`), uploading spinner, remove. Submit par ready media ke URLs `images[]` mein jaate `createPostAction` ko.
- **`src/components/feed/gif-picker.jsx`** — Tenor/Giphy search popover; trigger ab **"GIF" text chip** (film icon confusing lag raha tha video ke saath). Debounced search, provider attribution (Giphy/Tenor terms).
- **`src/components/feed/emoji-picker.jsx`** + **`emoji-mart-panel.jsx`** — emoji-mart full set, **lazily loaded** (dataset sirf open hone pe). **Native rendering** (`set="native"`): image set (`google`) sprites CDN se aate the jo Brave/ad-blocker block kar deta tha → sab "#" dikhte the; native hamesha chalta hai aur posted character same. Skin-tone dot off.
- **`src/components/feed/db/db-post-card.jsx`** — `post.images` grid render; `isVideoUrl()` par `<video controls>` warna `<img>`. Letterbox `bg-muted` token (hard-coded `bg-black` design-system test todta).

### Env (sab `.env`, git-ignored)
- `NEXT_PUBLIC_SUPABASE_URL` (`https://<ref>.supabase.co` — project home page pe), `SUPABASE_SECRET_KEY` (server-only), `GIPHY_API_KEY` ya `TENOR_API_KEY`.

### Checks
- ESLint clean · unit 99/99 (incl. `tests/media.test.mjs`: type/kind/caps/path/`isVideoUrl`) · integration 4/4 (`tests/media.integration.mjs`: images persist/serialize, max-4, unsafe-URL reject) · build exit 0 · **live upload** `post-media` bucket pe 200 OK + Giphy API 200 verify kiya.

---

## 25. 🔓 Logged-out visitor mode (Milestone 18)

Pehle logged-out visitor ko ek **fake signed-in "Jordan Lee"** dikhता tha: "Welcome back, Jordan", navbar account menu/avatar, kaam karte like/follow/bookmark/comment/post (sab local, kuch persist nahi). Ab koi fake user nahi — visitor ko **asli logged-out experience** milta hai (X/Twitter jaisa): public feed dikhta hai, par **har interaction sign-up prompt kholta hai**.

### Kya badla (sab existing files, naya ek `signup-dialog.jsx`)
- **`src/components/feed/signup-dialog.jsx`** (NAYA) — controlled `<Dialog>` ("Join DevConnect" + "Sign up to {action}." + Create account / Sign in links). `InteractionsProvider` ise render + control karta.
- **`src/components/providers/interactions-provider.jsx`** — `signup` state + `promptSignup(action)` add. Saare action hooks ab mutate nahi karte, `promptSignup(...)` call karte: `useLike`→"like posts", `useFollow`→"follow developers", `useBookmark`→"save posts", `useComments.add`→"reply", `useCreatedPosts`→"post". **Selectors still seed data return karte** (feed normally render hota). `useSignupPrompt()` export bhi.
- **`src/components/pages/home-page.jsx`** — logged-out landing: `<PublicHero>` ("See what developers are building" + Create account / Sign in CTAs) + feed. Composer / NewPosts / currentUser hata diye.
- **`src/components/layout/navbar-auth.jsx`** — logged-out ab sirf **"Sign in" (ghost + LogIn icon) + "Sign up" (primary)** links; koi fake avatar/account menu nahi. Signed-in → asli account menu (pehle jaisa).
- **`src/components/layout/sidebar-profile.jsx`** — logged-out ab `<SignUpCard>` ("New to DevConnect?"), demo ProfileCard nahi. Signed-in → asli stats wala card.
- **`src/app/profile/page.js`** — logged-out → `redirect("/login")` (pehle demo Jordan profile). Signed-in → asli DB own-profile.
- **`src/app/bookmarks/page.js`** — logged-out → `redirect("/login")`; signed-in → `/saved` (middleware waise bhi rewrite karta). Ab `connection()` ke saath ◐ dynamic.

### Architecture decisions
- **Nav items static rahe** (Home / Explore / Bookmarks / My Profile). Logged-out Bookmarks/My Profile pe click → `/login` redirect (dead-end nahi, sign-in pe le jaata). Nav ko client island banane se bachne ke liye (mobile menu + bottom bar sab primaryNav share karte) — M18 ka core ask "fake identity hatao" tha, wo poora hua.
- **Share (copy-link) gated nahi** — ye mutation nahi, public post ka link copy karna auth nahi maangta (X bhi allow karta). Report dialog bhi local no-op rehta.
- `/`, `/explore` **static (○) hi rahe**; sirf personal routes ◐ dynamic hue (redirect ke liye session padhni padti).

### Tests
- **6 logged-out e2e specs rewrite** (interactions, navigation, posts, follow-and-menus, accessibility, not-found): ab assert karte — har interaction pe sign-up prompt, naya home hero, koi account menu nahi, profile/bookmarks → `/login`.
- theme / profiles / mobile specs ke stale demo assertions (account-menu "J", composer, Bookmarks nav) public-page equivalents se replace kiye.
- `authenticated.spec` **unchanged** — signed-in paths M18 ne preserve kiye.

---

## 🎨 Theme colours kahan rehte hain

**Saare rang ek hi jagah hain: `src/app/globals.css`.** Components mein ab `bg-white`, `text-neutral-900`, `bg-blue-50` jaise fixed rang nahi likhe; wo **theme tokens** use karte hain.

```
globals.css
├── :root { ... }     → Light theme ke rang (abhi use nahi ho rahe, future toggle ke liye)
├── .dark { ... }     → Dark theme ke rang (shadcn ka palette) ← abhi yahi chalta hai
└── @theme inline     → In variables ko Tailwind classes banata hai (bg-card, text-foreground...)
```

`layout.js` mein `<html className="dark">` hai, isliye `.dark` wale rang lagte hain.

| Token (Tailwind class) | Kahan use hota hai |
|---|---|
| `bg-background` | Page ka background, navbar |
| `bg-card` | Cards (posts, sidebar boxes) |
| `bg-muted` | Hover, search box, cover band, stat tiles, skeleton |
| `text-foreground` | Main text, headings, naam |
| `text-muted-foreground` | Chhota/secondary text: @username, time, labels |
| `border-border` | Lines aur borders |
| `ring-ring` | Keyboard focus ring |
| `bg-brand` / `text-brand-foreground` | Blue logo box (DevConnect ka apna token) |
| `bg-brand-soft` / `text-brand-soft-foreground` | Active nav link, blue icons, empty-state icon (DevConnect ka apna token) |

**Brand tokens kyun banaye?** Shadcn ke palette mein blue accent nahi hai. Isliye `globals.css` mein 3 chhote tokens add kiye (`--brand`, `--brand-soft`, `--brand-soft-foreground`), light aur dark dono ke liye. `.dark` ke shadcn wale rang waise hi hain.

**Kuch rang abhi bhi `dark:` ke saath likhe hain**, kyunki wo ek-ek jagah hi use hote hain:
- Avatar ke rang (`data/developers.js`): light mein `bg-rose-100 text-rose-700`, dark mein `dark:bg-rose-950 dark:text-rose-300`. Dark fill **solid** (`-950`) hai, transparent nahi, kyunki sidebar aur profile page pe avatar banner aur card dono ke upar aata hai. Transparent hota toh upar-neeche do alag shade dikhte.
- Like ka laal dil (`dark:text-rose-400`) aur trending ka hara % (`dark:text-emerald-400`)

**Contrast check:** `tests/theme.test.mjs` asli colour values se WCAG ratio nikalta hai. Text ke liye kam se kam 4.5:1, icons aur focus ring ke liye 3:1. Isi test ne dikhaya ki aadhe transparent focus indicators dark mein fail hote hain: `ring-ring/50` ~1.9:1, `ring-destructive/40` 1.95:1, aur `globals.css` ka global `outline-ring/50` 1.87:1. Isliye ab **saare** focus indicators solid hain: har component ka `ring-ring` / `ring-destructive` (shadcn Button, Input, Badge bhi) aur global `outline-ring`. Test har component file aur `globals.css` ke focus ring/outline ko unki asli opacity pe, har surface (background, card, muted, popover, active link ka tint) pe check karta hai. Koi faint ring wapas aaye toh test fail ho jaayega.

**Inputs ka ek pecha:** shadcn `Input` ki apni class `dark:bg-input/30` hai, jo dark mode mein plain `bg-muted` se zyada strong hai. Isliye search box aur create-post input pe `dark:bg-muted` jaisa `dark:` override bhi likha hai, warna unka rang lagta hi nahi.

**Naya rang chahiye?** Component mein fixed rang mat likho. `globals.css` mein token add karo (`:root` aur `.dark` dono mein), `@theme inline` mein map karo, phir class use karo.

---

## 🔤 Avatar letter kaise banta hai

Avatar mein **sirf first name ka pehla letter** dikhta hai, capital mein. Middle ya last name kabhi use nahi hota.

Ye kaam ek hi function karta hai, `src/lib/avatar.js` ka `getAvatarLetter(name)`:

1. Naam ke aage-peeche ke spaces hatao (`trim`)
2. Spaces pe tod ke pehla shabd lo (first name). Extra spaces ya tab ho toh bhi chalega.
3. Uska pehla **dikhne wala character** lo. Ye `Intl.Segmenter` se hota hai, taaki 👩‍💻 jaisa emoji ya alag se laga accent (e + ´) na toote. Purane browsers (jaise Firefox 125 se pehle) mein `Intl.Segmenter` nahi hota, wahan pehla code point liya jaata hai. Segmenter zaroorat pe hi banta hai, module load pe nahi, taaki aise browser mein page crash na ho.
4. Capital karo. Par agar capital karne se ek se zyada letter ban jaayein (jaise `ß` → `SS`), toh original letter hi rakho, kyunki avatar mein hamesha **ek hi** character dikhna chahiye.

| Naam | Letter |
|---|---|
| `"Priya Raman"` | `P` |
| `"Jordan Lee"` | `J` |
| `"   daniel   okafor "` | `D` |
| `"Madonna"` | `M` |
| `"ßtefan"` | `ß` (`SS` nahi) |
| `"👩‍💻 Dev"` | `👩‍💻` |
| `""` ya kuch nahi | `?` |

`components/shared/user-avatar.jsx` isi function ko call karta hai, aur **har avatar** (navbar, sidebar, post cards, create-post, suggestions, Explore cards, profile page) isi component se banta hai. Isliye rule ek jagah badlo, har jagah lag jaata hai. Data mein ab `initials` field nahi hai.

---

## 🧩 Design system (ek jaisa UI kaise rehta hai)

**1. Rang:** sirf theme tokens (`bg-card`, `text-muted-foreground`, `bg-brand-soft`...). Saare rang `globals.css` mein. Upar wala "Theme colours" section dekho.

**2. Typography:**

| Cheez | Class |
|---|---|
| Page title (h1) | `text-2xl font-semibold tracking-tight` (`PageHeader`) |
| Profile naam | `text-xl sm:text-2xl font-bold` |
| Card title | `font-semibold` (`CardTitle`) |
| Post text / bio | `text-[15px] leading-relaxed` |
| Meta (username, time) | `text-xs` ya `text-sm` + `text-muted-foreground` |

**3. Shapes aur spacing:** cards `rounded-xl` + `shadow-xs`, card ke andar `px-4 sm:px-5`, cards ke beech `space-y-4`. Buttons: actions ke liye `rounded-full` (Post, Follow, Edit profile), baaki shadcn default.

**4. Reusable components (naya UI banane se pehle yahi use karo):**

| Zaroorat | Component |
|---|---|
| Page ka title | `PageHeader` |
| Kuch dikhane ko nahi | `EmptyState` (icon, title, description, aur aage ka button) |
| Loading | `PageSkeleton`, `ProfileSkeleton`, `PostCardSkeleton` |
| Post ka action (like jaisa) | `ActionButton` |
| Avatar | `UserAvatar` (custom size ke saath `size="lg"` mat do) |
| Tag | `TechTag` |
| Confirm | `AlertDialog` |

**5. Accessibility rules:**
- Har button/link ka naam ho (icon-only pe `aria-label`).
- Focus hamesha dikhe: solid `ring-ring` / `outline-ring`, kabhi `/50` jaisa faint nahi.
- Koi cheez hatao jisme focus tha → `focusMainContent()` + `announce()`.
- Dialogs band hone pe focus wapas trigger pe (`finalFocus`).
- Errors field se jude: `aria-invalid` + `aria-describedby`.

Ye rules `tests/design-system.test.mjs`, `tests/theme.test.mjs` aur `e2e/accessibility.spec.mjs` mein check hote hain, taaki dobara na tootein.

---

## Server vs Client Components: simple trick

Jis file ke upar **`"use client"`** likha hai, wo **browser mein chalti hai**, kyunki usme click, state, menu ya current URL ki zaroorat hai:

- `components/providers/interactions-provider.jsx` (shared state)
- `components/layout/`: `nav-link`, `mobile-nav`, `follow-button`, `user-menu` (`bottom-nav` server hai, andar `nav-link` client)
- `components/feed/`: `emoji-picker`, `post-actions`, `like-button`, `bookmark-button`, `comment-form`, `post-menu`, `share-dialog`, `report-dialog`, `delete-post-dialog`, `create-post`, `new-posts`, `bookmarked-posts`
- `components/profile/`: `profile-stats`, `profile-posts`
- `app/error.js` aur `app/global-error.js` (Next.js mein error pages hamesha client pe hote hain)

Baaki sab **server pe ban ke aati hain**: pages, layout, `PostCard`, header, sidebars, empty states. 🚀

### Server aur Client ko jodne ke 4 tareeke (component composition)

1. **Client island:** `PostCard` (server) apne andar `PostActions` (client) rakhta hai aur use sirf zaroori data deta hai. Post ka baaki HTML server pe banta hai.
2. **Server `children` client ke andar:** `InteractionsProvider` (client) poore app ko wrap karta hai, phir bhi uske `children` (pages) Server Components rehte hain. `ProfilePosts` bhi server pe bane posts ko `children` ki tarah leta hai.
3. **Server elements props mein:** `BookmarksPage` (server) har post ka card bana ke `BookmarkedPosts` (client) ko deta hai. Client sirf decide karta hai ki kaun sa card dikhana hai.
4. **Hook-free shared component:** `PostCard`, `ActionButton` aur `CommentSection` mein koi hook nahi, isliye server aur client dono jagah chalte hain. `NewPosts` (client) wahi `PostCard` use karta hai jo feed (server) karta hai.

**Shared state kyun?** Likes, follows, bookmarks aur comments `InteractionsProvider` mein rehte hain, jo root layout mein hai aur navigation pe remount nahi hota. Isliye Home pe like karo toh Explore pe bhi liked dikhta hai. Abhi kuch save nahi hota: page reload karo toh sab reset.

---

## 📚 Pehle vs Ab: React Router vs Next.js App Router

### Pehle (React Router ke saath)

```
Koi bhi URL → app/[[...slug]]/page.js  (ek hi Next.js page sab URLs ke liye)
                  ↓
            RouteTree: saare pages ek saath server pe bana ke bhejo
                  ↓
            React Router (browser mein) decide karta tha kaunsa page dikhana hai
```

- Next.js ko bas ek page dikhta tha. Asli routing React Router karta tha, browser mein.
- Server pe `StaticRouter`, browser mein `BrowserRouter`, dono ko match karwana padta tha.
- **Saare pages (har profile bhi) pehli load mein hi aa jaate the.** 7 developers ke liye theek tha, 7,000 ke liye nahi.
- URL valid hai ya nahi, ye check do jagah tha: server pe `lib/routes.js` aur browser mein `<Routes>`. Dono ko sync rakhna padta tha.
- Scroll top pe le jaane ke liye khud `ScrollToTop` likhna pada.

### Ab (Next.js App Router)

```
/explore → app/explore/page.js
/developers/priyacodes → app/developers/[username]/page.js
Koi match nahi → app/not-found.js
```

- **Folder hi route hai.** Alag se route list nahi likhni padti.
- Layout ek baar banta hai aur bana rehta hai, sirf page badalta hai.
- Har page ka data **alag se, zaroorat pe** aata hai. `<Link>` dikhte hi Next.js use pehle se prefetch kar leta hai, isliye click pe turant khulta hai.
- 404, loading, error: bas file ka naam rakho (`not-found.js`, `loading.js`, `error.js`), Next.js khud jod deta hai.
- Scroll, back/forward: Next.js khud sambhalta hai.

### Side-by-side

| Cheez | Pehle (React Router) | Ab (App Router) |
|---|---|---|
| Route kahan define hota hai | `app-routes.jsx` mein `<Route path="...">` | `app/` ke folders |
| Link | `<Link to="/explore">` (react-router-dom) | `<Link href="/explore">` (next/link) |
| Active link | `<NavLink>` ka `isActive` | `usePathname()` + `isActivePath()` |
| Dynamic URL | `/developers/:username` + `useParams()` | `developers/[username]/` folder + `params` prop |
| Unknown URL | `<Route path="*">` + server pe alag check | `not-found.js` + `notFound()` |
| Loading / error | Khud banana padta | `loading.js` / `error.js` files |
| Navbar/sidebar | Har route ke saath router ke andar | `layout.js` mein, ek baar |
| Pehli load mein kya aata | Saare pages | Sirf current page |
| Router ki client files | 3 | 0 (sirf `nav-link.jsx`, active highlight ke liye) |
| Extra package | `react-router-dom` | Kuch nahi, Next.js mein built-in |

**Seekhne wali baat:** Next.js khud ek poora router hai. Uske andar doosra router (React Router) daalne se dono ko sync rakhna padta hai, aur Next.js ke features (prefetch, layouts, loading/error files) adhe-adhure use hote hain. Isliye Next.js project mein App Router hi use karna sahi hai.
