# ♟ Next-Chess

> A polished chess app built for the web — play locally, track your Elo, and build your match history.

![screenshot](./screenshot.png)

---

## Features

| Feature | Status |
|---|---|
| Local pass-and-play (two players, one screen) | ✅ Ready |
| vs Base Bot (client-side Stockfish 19 Lite WASM) | ✅ Ready |
| Online Friend Duel (room codes, Pusher real-time, clocks) | ✅ Ready |
| Pre-game Setup Screen (Learner/Standard/Master & custom presets) | ✅ Ready |
| Online Match Rules (hints, takebacks with approval, Unrated tracking) | ✅ Ready |
| Guest play (no account required for Local/Bot) | ✅ Ready |
| Account creation & email verification via better-auth | ✅ Ready |
| Match history, profile, and Elo progression chart | ✅ Ready |
| Fullscreen arena mode (mobile + desktop layouts) | ✅ Ready |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) (App Router) |
| UI | [React 19](https://react.dev) + TypeScript |
| Styling | [Tailwind CSS 4](https://tailwindcss.com) |
| Chess logic | [chess.js](https://github.com/jhlywa/chess.js) |
| Bot engine | [Stockfish 19 Lite WASM](https://github.com/nmrugg/stockfish.js) (Web Worker) |
| Chess board | [react-chessboard](https://github.com/Clariity/react-chessboard) |
| Auth | [better-auth](https://www.better-auth.com) |
| ORM | [Drizzle ORM](https://orm.drizzle.team) |
| Database | PostgreSQL ([Neon](https://neon.tech)) |
| Real-time | [Pusher](https://pusher.com) |
| Animations | [Framer Motion](https://www.framer.com/motion/) |

---

## Getting Started

### 1. Clone & install

```bash
git clone https://github.com/your-username/next-chess.git
cd next-chess
npm install
```

### 2. Configure environment variables

Create a `.env` file in the project root:

```env
# Postgres connection string (Neon, Supabase, or any Postgres provider)
DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require

# better-auth secrets
BETTER_AUTH_SECRET=your-random-secret-here
BETTER_AUTH_URL=http://localhost:3000
```

### 3. Run database migrations

```bash
npx drizzle-kit push
```

> If you prefer generating SQL migration files first: `npx drizzle-kit generate` then `npx drizzle-kit migrate`.

### 4. Start the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Project Structure

```
src/
├── app/                  # Next.js App Router pages
│   ├── api/              # API routes (auth, matches, rooms, pusher)
│   ├── history/          # Match history page
│   ├── modes/            # Game mode selection
│   ├── play/             # Pre-game setup, bot, local & online boards
│   ├── profile/          # Profile, Elo chart & account settings
│   ├── sign-in/          # Auth pages
│   ├── sign-up/
│   ├── forgot-password/
│   ├── reset-password/
│   └── verify-email/
├── components/
│   ├── chess/            # Board, Bot/Online arenas, setup, rules, pieces
│   ├── ui/               # Toast, error banners, form errors
│   └── nav.tsx           # Site navigation
├── db/                   # Drizzle schema + Neon client
└── lib/                  # Auth, Elo, settings, room clocks/rules, Stockfish UCI
```

---

## Deploy on Vercel

The easiest way to deploy is via the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme).

Set the three environment variables (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`) in your Vercel project settings, then push to deploy.

See the [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
