# Worklog (`next-chess`)

Append-only engineering log. Never rewrite or remove prior entries.

---

## 2026-12-21 — P1 Merge, Dead-Code Cleanup & Memory (`integration/themes`)

### Branches consolidated
- Created `integration/themes` from `theme/spatial-3d-worlds` (`f527fd5`), which already contained the linear stack:
  - `theme/summer-hero` (`ef0b068`)
  - `feat/landing-foundation` (`4bda841`)
  - `theme/hearth-experience` (`42d09cb`, `b8bbcd8`)
  - `theme/frost-experience` (`6b85efb`, `8245ca2`)
  - `theme/spatial-3d-worlds` (`f527fd5`)
- Selectively pulled `docs/design/monsoon.md` and `docs/design/solstice.md` from `theme/monsoon-solstice-polish` (`91d2433`) and updated all four design specs plus `docs/LANDING.md` to match the current full-bleed 3D spatial worlds.
- Skipped `monsoon-story.ts`, `monsoon-story.test.ts`, and `MonsoonLanding.tsx` from `91d2433` (dead 2D math / superseded by current 3D `MonsoonLanding.tsx`).
- Created `docs/AGENT_RULES.md` and this `docs/WORKLOG.md`.

### Dead code deleted (zero visual changes)
- **Files deleted (7):**
  - `src/components/themes/landing/types.ts`
  - `src/components/themes/landing/shared/Chapter.tsx`
  - `src/components/themes/landing/shared/ChapterRail.tsx`
  - `src/components/themes/landing/shared/DrawLine.tsx`
  - `src/components/themes/landing/shared/FanCards.tsx`
  - `src/components/themes/landing/shared/ParallaxLayer.tsx`
  - `src/components/themes/landing/shared/StoryStage.tsx`
- **Unused exports trimmed:**
  - `src/lib/themes/hearth-story.ts` (and corresponding tests in `hearth-story.test.ts`): removed `CLOCK_NOTCH_ANGLES`, `CLOCK_DIAL_NOTCHES`, `needleAngleFromProgress`, `activeClockNotchIndex`, `boardFlipDegrees`, `EXAMPLE_ROOM_CODE`, `tileFlipProgress`, `scorebookRevealIndex` (kept verified Opera Game `OPERA_GAME_META`, `OPERA_GAME_PGN`, `OPERA_GAME_FRAMES`).
  - `src/lib/themes/frost-story.ts` (and corresponding tests in `frost-story.test.tsx`): removed `frostLayerOpacity`, `frostLayerDriftPx`, `frostLadderLevel`, `crackDrawProgress`, `veinJoinProgress`, `isJoinedLightOn`, `sampleEvalDrawProgress` (kept `SampleEvalPoint`, `EVAL_SWING_THRESHOLD`, `SAMPLE_EVAL_POINTS`, `isMajorEvalSwing` + reduced-motion render test).
- **Unused CSS trimmed:**
  - `src/components/themes/landing/hearth/hearth.css`: `2.71 KB` → `0.40 KB gz` (kept `.hearth-scorebook`).
  - `src/components/themes/landing/frost/frost.css`: `2.42 KB` → `0.17 KB gz`.
  - `src/components/themes/landing/monsoon/monsoon.css`: `3.53 KB` → `0.16 KB gz`.
- **Kept intentionally:** `TacticianHero.tsx`, `how-it-works.tsx`, `HowItWorksCta.tsx` (used by `src/app/page.tsx` + 3 existing tests); `Reveal.tsx`, `useRevealFallback.ts`, `usePointerVars.ts` (used by `landing.test.tsx`).

### Check results (`node scripts/check-landing-budgets.mjs; npm run check`)
- **Landing CSS gzip (limit `6.0 KB` each):** `hearth` `0.40 KB` · `frost` `0.17 KB` · `monsoon` `0.16 KB` · `solstice` `3.68 KB` · `spatial-hero` `2.23 KB` · `scroll-primitives` `1.64 KB`.
- **Theme budgets (untouched):** `frost` CSS `4.39/6.0 KB`, assets `33.54/40.0 KB`, JS `4.29/5.0 KB` · `monsoon` CSS `2.11/6.0 KB`, assets `0.00/40.0 KB`, JS `1.47/5.0 KB` · `summer` CSS `6.13/8.0 KB`, assets `0.00/40.0 KB`, JS `7.91/8.0 KB`.
- **`eslint`:** 0 errors (4 pre-existing warnings in `BotChessGame.tsx` and `api-guard.test.ts`).
- **`tsc --noEmit`:** passed.
- **`vitest run`:** 100/100 test files, 487/487 tests passed.
