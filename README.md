# ♟ Next-Chess

> Playful, tactical web chess with calibrated Stockfish bots, local pass-and-play, real-time online friend duels, post-game analysis, and an AI coach.

---

## Features

| Feature | Status |
|---|---|
| Local pass-and-play (two players, one screen) | ✅ Ready |
| vs Base Bot (client-side Stockfish 19 Lite WASM) | ✅ Ready |
| Online Friend Duel (room codes, direct friend invites on `/play?mode=friend`, Pusher real-time, server clocks) | ✅ Ready |
| Pre-game Setup Screen (Learner / Standard / Expert & custom presets) | ✅ Ready |
| Friends & Challenges (8-char friend code, 50-friend list, one-tap challenges from `/friends` & `/play?mode=friend`) | ✅ Ready |
| Online Match Rules (hint/takeback limits, server-verified finish & abandon, Unrated tracking) | ✅ Ready |
| Shared Focus mode layout (mobile portrait/landscape + desktop rail) | ✅ Ready |
| Captured pieces + live ECO opening names (`src/data/openings.json`, lazy-loaded) | ✅ Ready |
| Match history, profile, Elo chart & interactive match replay (`/history/[id]`) | ✅ Ready |
| Post-game Stockfish Analysis (win%, accuracy, move labels, eval graph) | ✅ Ready |
| AI Coach (Groq JSON-mode explanations + engine template fallback & daily quota) | ✅ Ready |
| Tactical Puzzles | 🗓 Planned |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) (App Router, `output: "standalone"`) |
| UI & Styling | [React 19](https://react.dev), strict TypeScript, [Tailwind CSS 4](https://tailwindcss.com), pure CSS claymorphism animations |
| Chess Logic & Board | [chess.js](https://github.com/jhlywa/chess.js), [react-chessboard v5](https://github.com/Clariity/react-chessboard) |
| Engine | [Stockfish 19 Lite WASM](https://github.com/nmrugg/stockfish.js) (Web Worker) |
| Auth & Email | [better-auth](https://www.better-auth.com), [Brevo](https://www.brevo.com) transactional email |
| Database & ORM | PostgreSQL ([Neon](https://neon.tech)), [Drizzle ORM](https://orm.drizzle.team) |
| Real-time & HTTP | [Pusher](https://pusher.com) presence channels, lightweight `fetch` wrapper (`src/lib/http.ts`) |
| Testing | Vitest + React Testing Library + jsdom |

---

## Run Locally on Your Laptop

Works on **Windows (PowerShell)**, **macOS**, and **Linux**. See [CONTRIBUTING.md](./CONTRIBUTING.md) for team conventions, design rules, and migration workflows.

### Prerequisites

- **Node.js `>= 24`** (see `.nvmrc`; check with `node -v`) and **npm**
- **Git**
- **A PostgreSQL database** (for example a free [Neon](https://neon.tech) branch or local Postgres instance)
- *Optional (only needed for extra features):* [Pusher](https://pusher.com) (Online Friend Duels), [Brevo](https://www.brevo.com) (verification/invite emails), [Groq](https://console.groq.com) (AI Coach explanations)

### 1. Clone & install dependencies

```bash
git clone https://github.com/Princekr267/Next-Chess.git
cd Next-Chess
npm ci
```

> `npm ci` also runs `postinstall` (`npm run copy-engine`), copying Stockfish WASM files from `node_modules/stockfish/bin` into `public/engine/`.

### 2. Create `.env`

**Windows (PowerShell):**

```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**

```bash
cp .env.example .env
```

Generate a random `BETTER_AUTH_SECRET` on any machine with Node:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Minimum `.env` needed to boot and use auth, match history, bots, local play, and post-game Stockfish analysis:

```env
DATABASE_URL=postgresql://user:password@your-neon-host/dbname?sslmode=require
BETTER_AUTH_SECRET=paste-your-generated-secret-here
BETTER_AUTH_URL=http://localhost:3000

NEXT_PUBLIC_BETTER_AUTH_URL=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

- **Want Online Friend Duels?** Also fill in `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER`, `NEXT_PUBLIC_PUSHER_KEY`, and `NEXT_PUBLIC_PUSHER_CLUSTER` in `.env`.
- **Want Emails (verification / reset / room invites)?** Fill in `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, and optionally `BREVO_SENDER_NAME`.
- **Want AI Coach?** Set `AI_COACH_ENABLED=true`, `GROQ_API_KEY`, and `GROQ_MODEL` (without them, Coach gracefully hides the AI button and shows engine-derived summaries).

### 3. Initialize your local/dev database

Use your **own personal dev database / Neon branch**, then apply the reviewed SQL migrations in `drizzle/`:

```bash
npx drizzle-kit migrate
```

### 4. Start the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser (`/api/health` returns `{"ok":true}`).

- **No sign-in required** to test **vs Base Bot**, **Local Pass & Play**, and **Post-game Stockfish Analysis**.
- **Sign up** locally to test **Match History**, **Profile / Elo chart**, **Match Replay (`/history/[id]`)**, **Friend Duels**, and **AI Coach**.

### 5. Run checks locally

```bash
npm run check      # ESLint + TypeScript check + Vitest unit/component suite
```

### Laptop Troubleshooting

- **Stockfish bot fails to load (`/engine/*.wasm` 404):** Run `npm run copy-engine`.
- **Vitest feels slow or times out on high-core Windows laptops:** Run `npx vitest run --maxWorkers=4`.
- **Online Friend Duel won't sync:** Confirm both server `PUSHER_*` and client `NEXT_PUBLIC_PUSHER_*` variables are set in `.env`, then restart `npm run dev`.
- **AI Coach tab only shows engine summary:** Expected unless `AI_COACH_ENABLED=true`, `GROQ_API_KEY`, and `GROQ_MODEL` are all configured on the server.

---

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build optimized production standalone bundle |
| `npm start` | Start production Next.js server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript (`tsc --noEmit`) |
| `npm test` | Run Vitest unit & component tests once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run check` | Run `lint`, `typecheck`, and `test` sequentially |
| `npm run copy-engine` | Copy Stockfish JS/WASM assets from `node_modules/stockfish/bin` into `public/engine` |

---

## Architecture Overview

- **Browser Stockfish Workers (`public/engine/` & `src/lib/engine/StockfishEngine.ts`):** Runs single-threaded Stockfish 19 Lite WASM in a Web Worker for Bot/Hint play and uses a separate cancellable instance for post-game position analysis (`src/lib/analysis/`).
- **App Router & API Routes (`src/app/api/`):** Node runtime routes for auth (`/api/auth/[...all]`), local/bot/history matches (`/api/matches`, `/api/matches/[id]`, `/api/matches/[id]/analysis`), Friends & Challenges (`/api/friends`, `/api/friends/me`, `/api/friends/request`, `/api/friends/[userId]/{respond,challenge}`), online Friend Duel rooms (`/api/rooms/**`), Pusher presence & private-user auth (`/api/pusher/auth`), AI Coach (`/api/coach/status`, `/api/coach`), profile, forgot-password, and container health (`/api/health`).
- **Real-time Sync (`src/lib/pusher-server.ts`, `src/lib/pusher-client.ts`, `src/components/friends/useUserChannel.ts`):** Private room channels (`presence-room-<CODE>`) broadcast moves/takebacks/draws backed by PostgreSQL optimistic concurrency (`version`), while `private-user-<userId>` delivers live friend requests and duel challenges (with 10s polling fallback).
- **Database Tables (`src/db/schema.ts`):** `user` (with `friend_code`), `session`, `account`, `verification`, `friendships` (`user_low_id < user_high_id`), `game_rooms`, `matches` (with `pgn`, `analysis`, `coach_reports`, `opening_*`, `result_reason`, `move_count`), and `ai_usage`.

See [docs/friends-challenges.md](./docs/friends-challenges.md) for the Friends & Challenges architecture note.

---

## Environment Variables

| Variable | Scope | Side | Required | Purpose |
|---|---|---|---|---|
| `DATABASE_URL` | Runtime | Server | Yes | Neon / PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | Runtime | Server | Yes | Session signing key |
| `BETTER_AUTH_URL` | Runtime | Server | Recommended | Canonical server URL for auth email links |
| `PUSHER_APP_ID` / `KEY` / `SECRET` / `CLUSTER` | Runtime | Server | For online duels & live challenges | Server-side Pusher triggers (`presence-room-*`, `private-user-*`) & channel auth |
| `BREVO_API_KEY` / `BREVO_SENDER_EMAIL` | Runtime | Server | For emails | Verification, password reset & invite emails |
| `BREVO_SENDER_NAME` | Runtime | Server | No | Sender display name (defaults to `Next-Chess`) |
| `DEVELOPER_EMAIL` | Runtime | Server | For bug reports | Recipient email for `/api/bug-reports` (never exposed to client or required at build time) |
| `AI_COACH_ENABLED` | Runtime | Server | No | Set `"true"` to enable live Groq AI Coach |
| `GROQ_API_KEY` / `GROQ_MODEL` | Runtime | Server | When Coach enabled | Groq OpenAI-compatible credentials & model ID |
| `AI_COACH_DAILY_CAP` | Runtime | Server | No | Int `1..100` requests/user/UTC day (default `10`) |
| `NEXT_PUBLIC_BETTER_AUTH_URL` | Build-time & Runtime | Client | Recommended | Better Auth client base URL |
| `NEXT_PUBLIC_APP_URL` | Build-time & Runtime | Public | Recommended | Shareable invite URL fallback |
| `NEXT_PUBLIC_PUSHER_KEY` / `CLUSTER` | Build-time & Runtime | Client | For online duels & live challenges | Client Pusher WebSocket connection (polling fallback if unset) |

---

## Docker Usage

`Dockerfile` builds a multi-stage standalone image (`node:24-alpine`, non-root `nextjs` user), regenerates `public/engine/*` inside the builder stage, accepts **only** `NEXT_PUBLIC_*` as build `ARG`s, and configures a `HEALTHCHECK` against `/api/health`. Server secrets must be supplied at **runtime** only.

```powershell
# Build with public build-time vars (never pass server secrets as --build-arg)
docker build `
  --build-arg NEXT_PUBLIC_BETTER_AUTH_URL=http://localhost:3000 `
  --build-arg NEXT_PUBLIC_APP_URL=http://localhost:3000 `
  -t next-chess:local .

# Run with runtime secrets from .env (use --init for clean PID 1 signal forwarding)
docker run --init --rm -p 3000:3000 --env-file .env next-chess:local

# Or use Docker Compose (reads .env and enables init: true; uses external Neon DB)
docker compose up --build
```

---

## Deployment Notes

- Compatible with Vercel, containerized standalone Node hosts, or Kubernetes/Fly/Render using `Dockerfile`.
- Apply reviewed Drizzle SQL migrations from `drizzle/` to your Neon database before deploying new releases.
- `next.config.ts` uses `output: "standalone"` and traces `src/data/openings.json` automatically; ensure `public/engine/` is populated via `npm ci` (`postinstall`).

---

## Licenses & Attributions

- **Stockfish Engine (`node_modules/stockfish`, `public/engine/`):** Licensed under **GNU General Public License v3.0 (GPL-3.0)**.
- **Openings Dataset (`src/data/openings.json`):** Built from `lichess-org/chess-openings`, released under **CC0 1.0 Universal (Public Domain)**.
- **Chess Piece Sprites (`public/pieces/v1/*.webp`):** Custom `.webp` piece assets committed in the repository; no separate third-party license file is present in `public/pieces/` — confirm asset ownership/terms before external commercial redistribution.

---

## Known Limitations

- **Best-effort rate limiting:** In-memory limiters (`src/lib/rate-limit.ts` on `/api/forgot-password`, `/api/friends/**` mutations/challenges, and `src/app/api/rooms/[code]/invite/route.ts`) store counters in a per-process Node `Map`. Limits reset on restart and are not shared across multiple containers or serverless instances.
- **Guest online duels:** Creating or joining online Friend Duel rooms currently requires signing in; guests can play Bot and Local modes.
- **Single-threaded WASM engine:** Stockfish runs in a single-threaded Web Worker in the browser (`stockfish-19-lite-single`) so Cross-Origin Isolation headers (`COOP`/`COEP`) are not required.

---

## Seasons & Theme Picker

Next-Chess includes a seasonal material theme system resolved in the viewer's local time (`src/lib/themes/registry.ts`):

- **Seasonal Auto Windows:**
  - **Frost (Winter, Live):** **December 1 through February 28/29** (`src/lib/festive.ts`, `src/styles/themes/frost.css`)
  - **Summer (Spring/Summer, Live):** **March 1 through June 14** (`src/lib/themes/sun.ts`, `src/styles/themes/summer.css`)
  - **Verdant (Rainy season, Live):** **July 1 through September 30** (internal id `monsoon`, `src/styles/themes/monsoon.css`)
- **Standalone Themes:** **Classic** and **Evergreen** (`window: null`, selectable manually in the picker without auto-activating).
- **Ice Material, Snow Caps & Frost Corners (Frost):** Glacier glass chrome on the navigation bar and dialog headers (`.ice-surface`), procedural tileable snow ridges (`snowRidge` in `src/lib/snow-ridge.ts`, `.snow-cap`), corner rime grain (`public/frost-grain.webp`, `.frost-corners`), pale frost & glacier board squares (`src/components/chess/board-styles.ts`), 6-fold `<Crystal />` SVG glyphs, and sparse lower-screen drift specks on calm screens (`FestiveLayer`).
- **True Directional Clay & Revolving Sun (Summer / SUMMER-3):**
  - **Structure Parity (R1/R2/R3):** Keeps 100% of Classic's components, layout geometry, fonts, and copy verbatim (zero non-theme branching); adds only `<SummerDecor />` (`<= 30` DOM nodes, `aria-hidden="true"`, outside `<main>`) and the 44 px `<SunChip />` popover trigger in `Nav`.
  - **4-Layer Sun-Driven Clay Recipe:** `sunState(phase)` interpolates five OKLCH keyframes (`Sunrise`, `Morning`, `Midday`, `Golden hour`, `Sunset`), updating `--sun-shadow-x/y`, `--shade-hue` (Deep Teal → Dusk Violet), `RAISED` (`k=6`), `PLATEAU` (`k=12`), `FRAME` (`k=18`), inset-only `WELL` (`18px` / raked-sand notation log), `120 ms` press collapse, coral primary actions (`#FF6F59` on `#0B3040` ink), glazed sand/teal board tiles with static `±2%` variation, and the 25-phase Surface × Text Contrast Manifest (`>= 4.5:1` text, `>= 3:1` tiles & pieces).
  - **Revolving Elliptical Sun & Atmosphere:** On calm routes (`/`..`/profile`), the golden clay sun disc (`110 px` mobile / `200 px` desktop) travels an elliptical arc with gentle 10-minute ping-pong Drift (`1 s` sky transform, `30 s` eased shadows), flanked by a soft solar light shaft, procedural `frond()` opposite-corner shadows (`2° / 9 s` sway), three slow clay clouds, bottom dune + caustic water ground band (Sandcastle Rook & bobbing Inflatable Knight float), and cropped corner palm leaves. `/play` hides the sky & sun disc and freezes the ground band and lighting phase.
  - **`<SunControl />` Daylight Popover:** Open from the 44 px nav `<SunChip />`, by clicking the sky sun, via the Theme Picker, or via Focus More → Theme (keyboard slider, **Live** `06:00–18:30` mode, **Drift** switch, **Sun follows the game**, and 20 s **Play the day** timelapse).
- **Unified Picker & No-Flash Init:** One `>= 44 px` footer control (**Theme: \<active\>**) and the in-game Focus **More** menu open the keyboard-accessible **Theme Picker** (`Auto`, live themes, **Reduce effects** switch, and **Reduce motion** switch). A `beforeInteractive` head script (`src/lib/themes/init-script.ts`) applies `[data-theme]`, `--sun-*` variables, and `<meta name="theme-color">` before first paint. Everything restores cleanly outside active windows.

### Visual Review Matrix (Manual Chromium Checklist)

- Capture and compare side-by-side **Classic vs Summer** (`1440×900` & `390×844` plus `240 px` grayscale/squint sheet) at **Sunrise (`06:00`)**, **Midday (`12:15`)**, and **Sunset (`18:30`)** across `/`, `/play` Setup, `/play` Bot game (including Check ripple & Result ring), `/friends`, `/history`, `/profile`, and `/sign-in` (plus verifying `<= ±2 px` box delta with the Console R5 script and `4×` CPU drag FPS).
## Bug & Idea Reports

Users can submit bug reports or feature ideas from the footer (**Report a problem**) or the in-game **More** menu (which pre-fills the active mode and room code).

- **Delivery & Privacy:** No database table is used—reports are emailed directly to `DEVELOPER_EMAIL` via Brevo (`POST /api/bug-reports`) with a generated reference ID (`NC-XXXXXX`). If delivery fails (`502`/`503`), the client preserves all typed text and offers **Retry**, **Copy my report**, and a `mailto:` text fallback.
- **Screenshots (Signed-in Only):** Guests can send text reports; signed-in users can attach or paste (`Ctrl+V`) up to **2** screenshots. Before upload, images are resized on an HTML `<canvas>` (`<= 1600 px` longest side, JPEG `0.8`) to strip EXIF/GPS metadata. The server enforces `<= 3.5 MB` total request size, `<= 1.2 MB` per file, `<= 2.4 MB` total attachments, and verifies JPEG/PNG/WebP magic bytes (rejecting SVG, GIF, and spoofed/truncated files).
- **Abuse Controls & Limits:**
  - Same-origin CSRF check + strict Zod schema (`safeText` Unicode normalization) + hidden honeypot field.
  - Signed 60 s HMAC cooldown cookie (`nc_report_cd`).
  - Best-effort per-instance `RateLimiter` (`src/lib/limits.ts`): **5/hour** per signed-in user & IP hash, **3/hour** per guest IP hash, plus a 10-minute duplicate `title + description` filter.
  - Pair with a **Vercel Firewall** rate-limit rule on `POST /api/bug-reports` for edge enforcement across serverless instances.

---

## Local Focus Mode & Face-to-Face Controls

- **Per-side strips (`>= 44 px`):** In Local pass-and-play Focus mode, **Black (`Player 2`)** sits above the board with its own `Undo | Hint | Moves` bar on the outer edge and **White (`Player 1`)** sits below with `Undo | Hint | Moves | More`. Full labels show at `>= 340 px`, switching cleanly to icon + count badge + full `aria-label` below `340 px` with zero ellipsis.
- **U2 Undo & turn-locked availability:** Shared `getActionAvailability()` enables Hint & Undo strictly on the active player's turn (Undo rolls back 2 plies — opponent reply + your last move — returning to your prior turn while respecting per-side limits). `Moves` stays enabled for both sides via an `OverlayPortal` bottom sheet. Tapping a disabled button via `aria-disabled` announces the reason without mutating the board.
- **Face-to-face mode:** Toggle **Face-to-face** (default Off, persisted in `next_chess_settings_v1`) from the **More** menu to rotate only the top Black strip 180° for tabletop pass-and-play while leaving the board orientation fixed.
