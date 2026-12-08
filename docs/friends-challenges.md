# Friends & Challenges — Design Doc

## Overview

Signed-in Next-Chess players can connect using private 8-character friend codes and challenge any accepted friend to an online duel in one tap, receiving live challenge toasts across the app via Pusher (with HTTP polling fallback).

---

## Key Architectural Decisions

1. **8-Char Unambiguous Friend Codes (`user.friend_code`) instead of Email/Name Search**
   - Prevents **account enumeration** (strangers cannot probe email addresses) and avoids spam against non-unique display names.
   - Generated lazily on first `GET /api/friends/me` using `crypto.getRandomValues` (`A–Z, 2–9`, excluding `0/O/1/I/L`), guarded by conditional `UPDATE ... WHERE friend_code IS NULL` with `23505` collision retry.

2. **Canonical Ordered Pairs in `friendships`**
   - `user_low_id < user_high_id` enforced in PostgreSQL via `CHECK ("user_low_id" < "user_high_id")` and `UNIQUE ("user_low_id", "user_high_id")`.
   - Guarantees `A -> B` and `B -> A` map to a **single row**, eliminating race conditions or duplicate inverse rows.
   - Caps: **50 accepted friends** (`MAX_FRIENDS`), **20 pending outgoing requests** (`MAX_PENDING_OUTGOING`), **5-minute challenge TTL**, and **1 challenge per 5s per pair**.

3. **Request State Machine (`classifyFriendRequest`)**
   - No row → creates `pending` (`201`).
   - Same caller pending → idempotent `200`.
   - Reverse pending from target → **auto-accepts** atomically inside a Drizzle transaction (`200`).
   - Already accepted → `409 Conflict`.

4. **Security, Privacy & Isolation**
   - All `/api/friends/**` routes run on the Node runtime, verify `auth.api.getSession`, never return `email`, return `404` (never `403`) for missing/non-member relationships, and apply per-user `checkFixedWindowRateLimit` on mutations.
   - `POST /api/pusher/auth` authorizes `private-user-<id>` strictly when `id === session.user.id` (`403` otherwise).
   - Root layout mounts `<UserChallengeListener />`, which lazily imports `pusher-js` **only when signed in** (`0` extra JS bytes for guests).

5. **Reuse Existing Online Room Flow**
   - Challenging a friend creates a normal waiting room (`POST /api/rooms`) via shared `OnlineMatchConfigFields`, triggers `POST /api/friends/[userId]/challenge`, and opens the existing waiting room.
   - Accepting a challenge toast navigates to `/play?mode=friend&room=CODE`, showing `MatchRulesPreview` before joining (`POST /api/rooms/[code]/join`).

---

## Future Follow-Up: Immutable `@username` (Planned Separate PR)

Planned enhancement after this branch:
- Add immutable `NOT NULL UNIQUE` `user.username` (Better Auth `username` plugin for email/username + password sign-in, exact `@username` lookup, and showing `@username` alongside `name` in-game).
- Before adding the `NOT NULL` constraint on existing databases, inspect existing rows with:
  ```sql
  SELECT id, name, email FROM "user" ORDER BY created_at;
  ```
