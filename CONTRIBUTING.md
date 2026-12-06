# Contributing to Next-Chess

> **AI coding agents: read this file first.**
> Also read the relevant Next.js 16 documentation inside `node_modules/next/dist/docs/` before writing code (`AGENTS.md` is git-ignored locally; this file is the team source of truth).

---

## 1. Local Setup (Windows / PowerShell)

1. Install **Node 24+** (matches `.nvmrc` and `Dockerfile`).
2. Install dependencies cleanly (also runs `postinstall` -> `npm run copy-engine` to populate git-ignored Stockfish WASM files in `public/engine/`):
   ```powershell
   npm ci
   ```
3. Create your local environment file (never commit `.env`):
   ```powershell
   Copy-Item .env.example .env
   ```
   Fill in your **own personal dev Neon branch** `DATABASE_URL`, `BETTER_AUTH_SECRET`, and optional Pusher/Brevo/Groq keys.
4. Start the development server:
   ```powershell
   npm run dev
   ```

---

## 2. Check Commands

Run the full check suite before opening a PR:

```powershell
npm run check      # runs: npm run lint, npm run typecheck, npm test
npm run build      # production Next.js standalone build
npx drizzle-kit check  # verifies Drizzle migration snapshot chain without hitting a DB
```

On Windows machines with many CPU cores, `npx vitest run --maxWorkers=4` can reduce jsdom worker contention if needed.

---

## 3. Branching & PR Workflow

- Always branch from up-to-date `main` (for example `feat/puzzles` or `fix/guest-join`).
- Keep PRs small, focused, and easy to revert.
- **Rebase on `main`** before opening a PR or generating DB migrations.
- CI (`.github/workflows/ci.yml`) must pass all 4 jobs (`quality`, `build`, `migrations`, `docker`) before merging.
- Use `.github/pull_request_template.md` and attach **mobile + desktop screenshots** for any UI change.

---

## 4. Code Ownership & Shared Files

### Folder Ownership
- `src/components/chess/`, `src/lib/engine/`, `src/lib/analysis/` — Game modes, board, Stockfish worker & post-game analysis.
- `src/lib/coach/`, `src/lib/llm.ts`, `src/app/api/coach/` — AI Coach facts, validation, quota & Groq adapter.
- `src/app/api/rooms/`, `src/lib/room-*` — Online Friend Duel rooms, clocks, rules, takeback/abandon validation.
- `src/app/history/`, `src/lib/match-*` — Match persistence, replay & history views.

### Shared Files Requiring a Team Heads-Up Before Editing
- `src/db/schema.ts` (coordinate schema changes + migration ordering!)
- `src/components/nav.tsx`
- `src/app/modes/page.tsx`
- `src/app/globals.css`
- `package.json` & `package-lock.json`
- `README.md`

---

## 5. Design Rules (Claymorphism System)

- Use existing CSS clay tokens and primitives in `src/app/globals.css` (`camp-btn*`, `camp-card-*`, `camp-badge*`, `clay-raised`, `clay-inset`, `clay-chip`, `clay-switch`).
- **Hue-tinted clay shadows only** — no hard black offset shadows or neutral black drop-shadows.
- **No heavy `backdrop-filter` blurs** and **never animate `box-shadow`** (animate compositor-only `transform` / `opacity` / `filter`).
- **Minimum `44px` tap targets** (`min-h-[44px]`) on all interactive controls; design mobile-first.
- Honour `prefers-reduced-motion` (`motion-reduce:animate-none` / CSS media query).
- **No new npm dependencies** without discussing with the team first (keep bundle size lean).

---

## 6. Database Migration Rules (Two-Developer Workflow)

- **Separate dev databases:** Each developer uses their own isolated Neon branch or database in `.env` — never share a mutable dev database.
- **Rebase before generating:** Run `npx drizzle-kit generate --name <clear_name>` **only after rebasing onto the latest `main`**.
- **If someone else's migration merges first:** Delete your unmerged migration folder under `drizzle/`, rebase onto `main`, and regenerate your migration cleanly so `snapshot.json` `prevIds` form a single linear chain.
- **Never edit a merged migration** in `drizzle/`.
- **Never run `drizzle-kit push`** against shared staging or production databases; apply reviewed SQL migrations instead.
- Never commit secrets or paste `.env` values into chat, issues, or PR descriptions.

---

## 7. Safe AI Agent Usage

When asking an AI coding agent to work in this repository, require it to follow these rules:
- Never run `git push`, `git reset --hard`, `git clean`, or discard uncommitted changes.
- Never touch live databases or run `drizzle-kit push`/`migrate` against a DB.
- Never read/print real `.env` secrets or add unapproved npm packages.
- Never weaken or delete existing tests to make checks pass.
