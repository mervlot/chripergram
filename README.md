# Chirpergram — a full-stack social network (Twitter/X-style)

> *Where the world thinks out loud.*

A working social network built with a RESTful Node.js/Express + SQLite backend and
a React + TypeScript + Tailwind frontend, with Socket.io for realtime notifications
and direct messages. All data is persisted in a real database — there are no mocks.

The project runs out-of-the-box on **SQLite** (zero install) and can switch to
**PostgreSQL** for production by changing one line (see *Database* below).

---

## ✨ Features

**Auth & profiles**
- Register, login, logout, password reset, change password
- JWT access tokens (in memory) + rotating refresh tokens (httpOnly cookie), bcrypt password hashing
- Profiles with avatar, banner, bio, link, location, join date; profile editing
- Follow / unfollow with live follower & following counts

**Posts**
- Compose posts (280-char limit) with images, video and GIFs (up to 4 attachments)
- Polls (2-4 options, 1h-7d) with live-updating animated results, vote
  switching until close, and leader highlighting
- Likes, reposts (retweets), quote-reposts
- Replies with nested threads (ancestors + replies)
- Delete your own posts; pin a post to your profile
- Like / repost / reply counters update in **realtime** via WebSocket

**Timelines**
- Home: "Following" (chronological) and "For you" (ranked) tabs
- Explore with a basic engagement+recency ranking algorithm
- Infinite scroll everywhere (cursor / page pagination)

**Discovery**
- Search users and posts
- Clickable hashtags with dedicated hashtag pages
- Trending hashtags (last 7 days)

**Stories**
- 24-hour photo/video stories with a story ring bar on the Home feed
- Full-screen viewer: segmented progress bars, auto-advance, hold-to-pause,
  tap / arrow-key navigation
- Unseen/seen rings, view receipts with a per-story viewers list (author only),
  delete your own stories
- Reply to a story or send a quick emoji reaction — delivered as a DM with a
  thumbnail of the story
- Story composer: preview the photo/video and add a caption before publishing

**Notifications** (realtime)
- Likes, reposts, quotes, replies, follows, @mentions
- Unread badge pushed over WebSocket

**Direct messages** (realtime)
- 1:1 conversations, typing indicators, read receipts (✓ sent / ✓✓ read)
- Reply to messages (quoted snippet, click to jump back) and edit sent
  messages with an "edited" label
- Forward messages to other conversations
- Share any post into a conversation as a rich card that deep-links back to it
- "Online now" row and live "typing..." previews in the conversation list
- Post drafts autosave locally so a refresh never loses a half-written post

**Design ("Aurora")**
- Electric-violet + cyan palette over an ambient aurora backdrop, Manrope
  typeface (bundled locally, CSP-safe)
- Feed rendered as floating frosted-glass cards; floating rounded dock
  navigation on mobile, gradient pill navigation on desktop
- Living motion design: slowly-drifting aurora background, confetti like
  bursts, light sweeps on buttons, spinning unseen-story rings, spring
  modals, blurred page transitions — all disabled under
  `prefers-reduced-motion`

**Extras**
- Interface translations: English, Русский, Українська, Español — picker in
  Settings, auto-detected from the browser on first visit
- Light / dark theme (persisted) with smooth transitions
- Fully responsive (mobile bottom-nav + desktop three-column layout)
- Bookmarks
- Block & mute users
- Polished animations throughout (post entry, like burst, modal/lightbox)
- In-app toast notifications for actions
- Full-screen media lightbox with keyboard navigation
- Compose character-count ring
- @mention and #hashtag autocomplete while composing (keyboard-navigable)
- "Who to follow" suggestions
- Per-post view counts
- Skeleton loading states

---

## 🧱 Tech stack

| Layer      | Choice                                                        |
| ---------- | ------------------------------------------------------------- |
| Frontend   | React, TypeScript, Vite, Tailwind CSS, TanStack Query, Zustand |
| Backend    | Node.js, Express, TypeScript                                  |
| Database   | PostgreSQL via SQLite ORM                                     |
| Auth       | JWT + refresh tokens, bcryptjs                                |
| Realtime   | Socket.io                                                     |
| Media      | Local disk storage via multer (abstracted behind a URL helper)|
| API style  | **REST** (`/api/...`)                                          |

---

## 📋 Prerequisites

- **Node.js** ≥ 18
- For the default setup: **nothing else** — SQLite is file-based.
- For production: **PostgreSQL** ≥ 13 (optional, see *Database*).

---

## 🚀 Getting started

```bash
# from the repository root
cd social-network
```

### 1. Backend

```bash
cd server
npm install
cp .env.example .env        # (Windows cmd: copy .env.example .env)
```

The committed `.env.example` defaults to SQLite, so you usually only need to set
the JWT secrets:

```env
SQLITE_PATH="./data/social-network.db"
JWT_ACCESS_SECRET=<random string>
JWT_REFRESH_SECRET=<random string>
CLIENT_URL=http://localhost:5000
API_URL=http://localhost:4000
```

Initialize the SQLite schema, then start the API and web app:

```bash
cd server
npm run db:init                # creates/updates and validates the SQLite schema
cd ..
npm run dev                    # API on :4000, web app on :5000
```

### 2. Frontend

```bash
cd ../client
npm install
cp .env.example .env          # keep VITE_API_URL unset so the Vite proxy is used
npm run dev                   # http://localhost:5173
```

Open **http://localhost:5000** and create an account to get started. The Vite
server proxies API and Socket.io requests to the backend.
Unhandled API and startup errors in development are also appended to
`server/logs/dev-errors.log`; production does not write this local log.

### Calls from a phone (HTTPS in development)

Browsers only expose `navigator.mediaDevices` (microphone/camera) in a **secure
context**. `http://localhost:5000` works on the dev machine, but opening
`http://<LAN-IP>:5000` on a phone is plain HTTP, so iOS/Android browsers block
calls and voice recording.

`npm run dev` (or `./dev.sh`) generates a local development CA in `.cert/`
(gitignored) and starts an HTTPS proxy on **https://<LAN-IP>:5443** that forwards
to the normal Vite server. To use it on an iPhone on the same Wi-Fi:

1. Run `npm run dev:cert` (or read the printed instructions when `npm run dev`
   starts) to see the exact LAN URL, or find your LAN IP with `hostname -I`.
2. On the iPhone open `http://<LAN-IP>:5000/__dev/ca.mobileconfig` and allow the
   profile download.
3. Install it under **Settings → General → VPN & Device Management**.
4. Enable full trust under **Settings → General → About → Certificate Trust
   Settings → Chirpergram Dev CA**.
5. Open `https://<LAN-IP>:5443` and sign in. Allow microphone/camera when prompted.

Other devices can download the CA certificate directly from
`http://<LAN-IP>:5000/__dev/ca.crt`. If your LAN IP changes, run
`npm run dev:cert` again and restart `npm run dev:https` (or the dev stack) so
the proxy loads the new certificate. Keep using `http://localhost:5000` on the
dev machine. The embedded OpenCode browser cannot grant camera/microphone
capture on this machine; use a system browser for calls there.

> **Password reset in dev:** `POST /api/auth/forgot-password` returns the
> six-digit reset code directly in the JSON. Production sends it by SMTP.

---

## 🗂 Project structure

```
social-network/
├── server/
│   ├── scripts/                 # SQLite initialization, validation, and tests
│   └── src/
│       ├── config/               # env + built-in node:sqlite data layer
│       ├── middleware/           # auth, validation, rate-limit, uploads, errors
│       ├── validators/           # zod schemas
│       ├── services/             # business logic (auth, post, feed, user, …)
│       ├── controllers/          # thin HTTP handlers
│       ├── routes/               # REST route definitions
│       ├── sockets/              # Socket.io setup + emit helpers
│       ├── utils/                # jwt, password, errors, text parsing
│       ├── app.ts                # express app (helmet, cors, routes)
│       └── index.ts              # http server + socket bootstrap
└── client/
    └── src/
        ├── components/           # reusable UI (PostCard, Feed, Layout, …)
        ├── pages/                # routed screens
        ├── store/                # zustand stores (auth, theme, realtime)
        ├── hooks/                # custom hooks (infinite scroll)
        ├── lib/                  # api client, socket, formatters
        └── types.ts              # shared TypeScript types
```

---

## 🔌 API overview (REST)

Base URL: `http://localhost:4000/api`

### Auth
| Method | Endpoint                | Description                       |
| ------ | ----------------------- | --------------------------------- |
| POST   | `/auth/register`        | Create account                    |
| POST   | `/auth/login`           | Login (email or username)         |
| POST   | `/auth/refresh`         | Rotate refresh token → new access |
| POST   | `/auth/logout`          | Revoke refresh token              |
| GET    | `/auth/me`              | Current user                      |
| POST   | `/auth/forgot-password` | Request reset code                |
| POST   | `/auth/reset-password`  | Reset with email code             |
| POST   | `/auth/change-password` | Change while logged in            |

### Users
| Method | Endpoint                       | Description                  |
| ------ | ------------------------------ | ---------------------------- |
| GET    | `/users/:username`             | Public profile + relationship|
| PATCH  | `/users/profile`               | Edit own profile (multipart) |
| GET    | `/users/:username/posts?tab=`  | posts/replies/media/likes    |
| GET    | `/users/:username/followers`   | Followers (paginated)        |
| GET    | `/users/:username/following`   | Following (paginated)        |
| POST   | `/users/:username/follow`      | Follow / unfollow (DELETE)   |
| POST   | `/users/:username/block`       | Block / unblock (DELETE)     |
| POST   | `/users/:username/mute`        | Mute / unmute (DELETE)       |

### Posts
| Method | Endpoint                | Description                         |
| ------ | ----------------------- | ----------------------------------- |
| POST   | `/posts`                | Create (multipart, up to 4 media)   |
| GET    | `/posts/:id`            | Single post                         |
| GET    | `/posts/:id/thread`     | Post + ancestor chain               |
| GET    | `/posts/:id/replies`    | Replies (paginated)                 |
| DELETE | `/posts/:id`            | Delete own post                     |
| POST   | `/posts/:id/like`       | Like / unlike (DELETE)              |
| POST   | `/posts/:id/repost`     | Repost / undo (DELETE)              |
| POST   | `/posts/:id/bookmark`   | Bookmark / remove (DELETE)          |
| POST   | `/posts/:id/pin`        | Pin / unpin (DELETE)                |
| GET    | `/posts/bookmarks`      | Your bookmarks                      |

### Feed / discovery
| Method | Endpoint              | Description                |
| ------ | --------------------- | -------------------------- |
| GET    | `/feed/home`          | Following timeline         |
| GET    | `/feed/explore`       | Ranked "for you" feed      |
| GET    | `/search?q=&type=`    | type = top/users/posts     |
| GET    | `/hashtags/:tag`      | Posts for a hashtag        |
| GET    | `/trends`             | Trending hashtags          |

### Notifications & messages
| Method | Endpoint                          | Description           |
| ------ | --------------------------------- | --------------------- |
| GET    | `/notifications`                  | List (paginated)      |
| GET    | `/notifications/unread-count`     | Unread count          |
| POST   | `/notifications/read`             | Mark all read         |
| GET    | `/conversations`                  | Conversation list     |
| POST   | `/conversations`                  | Start/get with a user |
| GET    | `/conversations/:id/messages`     | Messages (paginated)  |
| POST   | `/conversations/:id/messages`     | Send a message        |
| POST   | `/conversations/:id/read`         | Mark conversation read|

### WebSocket events (Socket.io)
Authenticate by passing the access token in the handshake `auth.token`.

- Server → client: `notification:new`, `notification:count`, `dm:new`, `dm:typing`, `dm:read`, `post:counts`
- Client → server: `post:subscribe`/`post:unsubscribe` (live counts), `dm:typing`, `dm:read`

---

## 🔐 Security

- **Passwords** hashed with bcrypt (12 rounds).
- **JWT access tokens** are short-lived and kept in memory (not localStorage);
  **refresh tokens** are random, stored only as SHA-256 hashes, rotated on use,
  and delivered via an httpOnly cookie scoped to `/api/auth`.
- **SQL injection**: all DB access goes through SQLite's parameterised queries.
- **XSS**: post content is rendered as React text nodes / elements — never via
  `dangerouslySetInnerHTML`.
- **Validation**: every endpoint validates input with zod (mirrored on the client).
- **Rate limiting**: global limiter + stricter limiters on auth and write endpoints.
- **Headers/CORS**: `helmet` security headers; CORS restricted to `CLIENT_URL`.

---

## 🛠 Useful commands

```bash
# server (run from server/)
npm run dev              # dev server with reload
npm run build            # compile TypeScript to dist/
npm start                # run compiled server
npm run db:init           # initialize / migrate schema
npm run db:check          # verify tables, columns, storage types, and integrity
npm run test:sqlite       # exercise adapter operations in an in-memory database

# client (run from client/)
npm run dev              # Vite dev server
npm run build            # production build
npm run preview          # preview the production build
```

---

## 🗄 Database

The server uses Node.js's built-in `node:sqlite` module; no Prisma or external
database package is required. Node.js 22.5 or newer is required. The default
database file is `server/data/social-network.db`; set `SQLITE_PATH` to use a
different location. Startup applies additive schema changes in a transaction
and checks required tables, columns, declared types, and primary keys. Run
`npm run db:check` from `server/` to validate stored value types and SQLite
integrity without changing the database.

The database file is local state and is ignored by Git. If deploying to a host
with an ephemeral filesystem, configure persistent storage for `SQLITE_PATH`
before relying on it to retain user data.

---

## Permanent photo storage

Local development needs no extra setup: uploads are saved under
`server/uploads`.

Render's filesystem is temporary, so production uploads should use Cloudinary:

1. Create a Cloudinary account and open the API Keys page.
2. In the Render service environment, set `CLOUDINARY_CLOUD_NAME`,
   `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
3. Redeploy the backend.

`CLOUDINARY_FOLDER=murmur` is optional. After the three credentials are set,
new post media, avatars, banners, and chat images are uploaded to Cloudinary
automatically. Existing local files are left unchanged.

---

## Deploying the frontend on Netlify with the API on Render

`client/public/_redirects` proxies `/api/*`, `/socket.io/*`, and `/uploads/*`
to the Render service. This makes the `HttpOnly` `refreshToken` cookie
**first-party** on the Netlify origin, so sessions survive page reloads even
where third-party cookies are blocked.

1. Build the client with `VITE_API_URL` **unset / empty** (so `API_ORIGIN`
   falls back to `window.location.origin`). If `VITE_API_URL` is set to the
   Render URL, the cookie becomes third-party and users are logged out on
   refresh.
2. Deploy the `client/` directory to Netlify (`npm run build`, publish `dist`).
3. On Render set `CLIENT_URL=https://<your-site>.netlify.app` and
   `API_URL=https://<your-service>.onrender.com`.
4. Verify `https://<your-site>.netlify.app/api/health` returns
   `{"status":"ok"}` (not HTML).

Note: Netlify proxy rewrites have a 26-second timeout; Socket.IO uses
WebSockets when available and otherwise falls back to polling.

---

## 📝 Notes & possible extensions

- Media is stored on local disk under `server/uploads` during development.
  For production, set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
  `CLOUDINARY_API_SECRET`; new post media, avatars, banners, and chat images
  will then be stored permanently in Cloudinary.
- (Superseded: codes are now emailed and never returned over HTTP; see "Email, verification and legal setup" below.) Previously: token returned in
  dev). Wire up a provider (e.g. SES/Resend) in `auth.service.ts`.
- The ranking algorithm in `feed.service.ts` is deliberately simple
  (engagement with time decay) and is a good place to iterate.


## Email, verification and legal setup

1. `cp server/.env.example server/.env` and `cp client/.env.example client/.env`.
2. **Best for Render/production (recommended for OTPs):** use Resend over HTTPS (no SMTP ports, no Render blocking). Set `RESEND_API_KEY` and `MAIL_FROM` (a sender on your verified Resend domain). This is the most reliable option.
3. **Gmail SMTP fallback:** turn on 2-Step Verification, create an *App password* and put it in `SMTP_PASS`; set `SMTP_USER` and `MAIL_FROM`. Use `SMTP_PORT=587` with `SMTP_SECURE=false` (STARTTLS). On Render, outbound SMTP ports may be blocked; if SMTP times out, use Resend/webhook instead.
4. **Generic webhook fallback:** set `MAIL_WEBHOOK_URL` + `MAIL_WEBHOOK_TOKEN` to POST mail over HTTPS to your own endpoint.
5. In development with no mail configured, set `LOG_OTP_TO_CONSOLE=1` and codes print in the server console. Codes are never returned in API responses.
4. **Production requires** `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`: two different random strings of 32+ characters. The server refuses to start otherwise.
   The example file leaves secrets blank; development uses local fallback keys, while production must use unique generated values.
7. Fill in `LEGAL_ENTITY_NAME`, `LEGAL_POSTAL_ADDRESS`, `SUPPORT_EMAIL`, `PRIVACY_EMAIL` (server) and the `VITE_LEGAL_*` values (client). They appear in email footers and in the Terms/Privacy pages. Anything left in `[brackets]` is a placeholder.
6. When you change the legal text materially, bump `LEGAL_VERSION` (`server/src/config/legal.ts`) and `LEGAL.version` (`client/src/lib/legal.ts`).
7. Legal pages are product drafts, not legal advice. Before launch, have counsel review them for the operator's location, audience and markets served. Confirm the legal entity/address, governing law, privacy contact, age requirements, AI/data-use choices, cookie and push-notification rules, copyright contact/process, and actual provider/retention practices; remove or correct any statement the deployed service does not meet.
8. The service worker caches static app resources only. API and uploaded media responses are excluded to avoid retaining private or account-specific data in the browser cache.

Auth flow: register → emailed 6-digit code → verify (session starts only now). Login for an unverified account re-sends a code. Codes: single use, 10-minute expiry, 5 wrong guesses burns the code, 60-second resend cooldown, stored as keyed HMAC.

Endpoints added: `POST /auth/verify-email`, `POST /auth/resend-verification`, `GET|POST /email/unsubscribe` (one-click, signed link), `GET /account/export`, `POST /account/delete-code`, `DELETE /account`.
