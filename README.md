# ♟ Next-Chess

> Playful, tactical web chess with calibrated Stockfish bots, local pass-and-play, real-time online friend duels, post-game analysis, and an AI coach.

![screenshot](./screenshot.png)

---

## Features

| Feature | Status |
|---|---|
| Local pass-and-play (two players, one screen) | ✅ Ready |
| vs Base Bot (client-side Stockfish 19 Lite WASM) | ✅ Ready |
| Online Friend Duel (room codes, Pusher real-time, server clocks) | ✅ Ready |
| Pre-game Setup Screen (Learner / Standard / Master & custom presets) | ✅ Ready |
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

## Getting Started (Windows / PowerShell)

See [CONTRIBUTING.md](./CONTRIBUTING.md) for team conventions, design rules, and migration workflows.

```powershell
# 1. Install dependencies (Node >= 24 per .nvmrc) and copy Stockfish WASM into public/engine/
npm ci

# 2. Configure local environment variables
Copy-Item .env.example .env

# 3. Start local dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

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
- **App Router & API Routes (`src/app/api/`):** Node runtime routes for auth (`/api/auth/[...all]`), local/bot/history matches (`/api/matches`, `/api/matches/[id]`, `/api/matches/[id]/analysis`), online Friend Duel rooms (`/api/rooms/**`), Pusher presence auth (`/api/pusher/auth`), AI Coach (`/api/coach/status`, `/api/coach`), profile, forgot-password, and container health (`/api/health`).
- **Real-time Sync (`src/lib/pusher-server.ts`, `src/lib/pusher-client.ts`):** Private room codes (`presence-room-<CODE>`) broadcast moves, takebacks, draw offers, and completion events backed by PostgreSQL optimistic concurrency (`version`).
- **Database Tables (`src/db/schema.ts`):** `user`, `session`, `account`, `verification`, `game_rooms`, `matches` (with `pgn`, `analysis`, `coach_reports`, `opening_*`, `result_reason`, `move_count`), and `ai_usage`.

---

## Environment Variables

| Variable | Scope | Side | Required | Purpose |
|---|---|---|---|---|
| `DATABASE_URL` | Runtime | Server | Yes | Neon / PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | Runtime | Server | Yes | Session signing key |
| `BETTER_AUTH_URL` | Runtime | Server | Recommended | Canonical server URL for auth email links |
| `PUSHER_APP_ID` / `KEY` / `SECRET` / `CLUSTER` | Runtime | Server | For online duels | Server-side Pusher triggers & channel auth |
| `BREVO_API_KEY` / `BREVO_SENDER_EMAIL` | Runtime | Server | For emails | Verification, password reset & invite emails |
| `BREVO_SENDER_NAME` | Runtime | Server | No | Sender display name (defaults to `Next-Chess`) |
| `AI_COACH_ENABLED` | Runtime | Server | No | Set `"true"` to enable live Groq AI Coach |
| `GROQ_API_KEY` / `GROQ_MODEL` | Runtime | Server | When Coach enabled | Groq OpenAI-compatible credentials & model ID |
| `AI_COACH_DAILY_CAP` | Runtime | Server | No | Int `1..100` requests/user/UTC day (default `10`) |
| `NEXT_PUBLIC_BETTER_AUTH_URL` | Build-time & Runtime | Client | Recommended | Better Auth client base URL |
| `NEXT_PUBLIC_APP_URL` | Build-time & Runtime | Public | Recommended | Shareable invite URL fallback |
| `NEXT_PUBLIC_PUSHER_KEY` / `CLUSTER` | Build-time & Runtime | Client | For online duels | Client Pusher WebSocket connection |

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

- **Best-effort rate limiting:** In-memory limiters (`src/lib/rate-limit.ts` on `/api/forgot-password` and `src/app/api/rooms/[code]/invite/route.ts`) store counters in a per-process Node `Map`. Limits reset on restart and are not shared across multiple containers or serverless instances.
- **Guest online duels:** Creating or joining online Friend Duel rooms currently requires signing in; guests can play Bot and Local modes.
- **Single-threaded WASM engine:** Stockfish runs in a single-threaded Web Worker in the browser (`stockfish-19-lite-single`) so Cross-Origin Isolation headers (`COOP`/`COEP`) are not required.
