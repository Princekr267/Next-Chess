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

---

## 2026-12-21 — P2 Compact Nav (`integration/themes`)

### Changes
- `src/app/globals.css`: added `.nav-icon-btn` (`44×44px` hit box), `.nav-icon-visual` (`36×36px` visual circle), non-blocking `[data-tooltip]::after` hover/focus tooltips, and `prefers-reduced-motion` override (zero hex literals).
- `src/components/audio/AudioControl.tsx`: updated desktop trigger button to `.nav-icon-btn` / `.nav-icon-visual` with `data-tooltip="Sound"` and `data-active`.
- `src/components/nav.tsx`: rebuilt compact navbar pill (`h-[52px]` desktop, `h-[48px]` mobile, outer header `py-1.5 sm:py-2`), Lucide icons only (zero emoji), right-hand icon cluster (`Theme` swatch button via `useThemeOptional()?.openThemePicker()` → `Sound` `AudioControl` → signed in: `Profile` `/profile` + `Sign out` with pending `Loader2` spinner and error toast on failure; signed out: single `Sign in` icon button `/sign-in`), minimal real-route links (`Play`, plus `Friends` / `History` when signed in), mobile `< md` menu collapse with `inert={!isOpen || undefined}`, `OVERLAY_Z_CLASSES.nav`. Footer theme trigger in `src/components/footer.tsx` left intact.
- `src/components/nav.test.tsx`: added 3 Vitest tests covering signed-out single Sign in button, signed-in button order (`Choose theme` → `Profile` → `Sign out`) + opening theme picker, and sign-out failure toast.

### Nav height (CSS box math; not yet live-measured in Chrome)
- `360px` (`< md`): pill `64px` → `48px` (`-16px`), header footprint `84px` → `60px` (`-24px`).
- `768px` / `1280px` (`md+`): pill `56–64px` → `52px`, header footprint `80–88px` → `68px`.

### Check results (`node scripts/check-landing-budgets.mjs; npm run check` via `task-934`, exit code `0`)
- **Landing CSS gzip (limit `6.0 KB` each):** `hearth` `0.40 KB` · `frost` `0.17 KB` · `monsoon` `0.16 KB` · `solstice` `3.68 KB` · `spatial-hero` `2.23 KB` · `scroll-primitives` `1.64 KB`.
- **Theme budgets (untouched):** `frost` CSS `4.39/6.0 KB`, assets `33.54/40.0 KB`, JS `4.29/5.0 KB` · `monsoon` CSS `2.11/6.0 KB`, assets `0.00/40.0 KB`, JS `1.47/5.0 KB` · `summer` CSS `6.13/8.0 KB`, assets `0.00/40.0 KB`, JS `7.91/8.0 KB`.
- **`eslint`:** 0 errors (4 pre-existing warnings in `BotChessGame.tsx` and `api-guard.test.ts`).
- **`tsc --noEmit`:** passed.
- **`vitest run`:** 101/101 test files, 490/490 tests passed.

---

## 2026-12-21 — P2 Follow-up: Restore Full Navbar Size, Keep Compact Icon Buttons

### Changes
- `src/components/nav.tsx`: restored the original navbar pill proportions and brand scale (`px-4 py-2` / `gap-3` desktop pill, `w-8 h-8 sm:w-9 sm:h-9` mark + `text-base sm:text-lg` wordmark, `px-3.5 py-2.5` mobile header with `rounded-[28px]` / `rounded-[22px]`, outer header `px-3 py-2.5 sm:py-3`, `w-px h-5` dividers, `ml-2` on desktop `SunChip`) while keeping the compact right-hand icon buttons (`Theme`, `Sound`, `Profile`, `Sign out` / `Sign in` with `36×36px` visual circle inside `44×44px` hit box).
- Check results (`node scripts/check-landing-budgets.mjs; npm run check` via `task-967`, exit code `0`): all landing & theme budgets OK, `eslint` 0 errors (4 pre-existing warnings), `tsc --noEmit` passed, `vitest run` 101/101 test files, 490/490 tests passed.

---

## 2026-12-21 — P2 Follow-up: Carved Chess Nav Icons & Real Piece Avatar Medallion

### Changes
- `src/components/nav/NavIcons.tsx`: added bespoke carved SVG silhouettes (zero hex literals, zero emojis): `ChessPieceGlyph` (`king`, `queen`, `rook`, `bishop`, `knight`, `pawn`), `NavPlayIcon` (knight), `NavFriendsIcon` (twin pawns), `NavClockIcon` (analog chess clock), `NavBoardSwatchIcon` (2×2 live-theme chessboard swatch), `NavSoundIcon` (solid acoustic horn + mute slash), `NavSignInIcon` / `NavSignOutIcon` (doorway arrows), `NavMenuIcon`, and `NavAvatarMedallion` (parses saved piece/emoji/label via `src/lib/avatar.ts`, falls back to initial).
- `src/app/globals.css`: upgraded `.nav-icon-visual` to raised clay medallions using `--surface-panel-dark-elevated`, `--surface-well`, `--cs-light-sm`, and `--cs-mid`, with compositor-only hover/press transforms disabled under `prefers-reduced-motion`.
- `src/components/nav.tsx` & `src/components/audio/AudioControl.tsx`: wired the new carved icon set and live user avatar (`parseAvatar(session.user.image, session.user.name)`) into desktop and mobile navbars.
- `src/components/nav.test.tsx`: added 2 tests verifying saved chess piece avatars (`knight`, `queen`, `rook` including emoji mapping) and initial fallback.
- Check results (`node scripts/check-landing-budgets.mjs; npm run check` via `task-1003`, exit code `0`): all landing & theme budgets OK, `eslint` 0 errors (4 pre-existing warnings), `tsc --noEmit` passed, `vitest run` 101/101 test files, 492/492 tests passed.

---

## 2026-12-21 — P3 Solstice Sun Cycle (`integration/themes`)

### Diagnosis
- The Solstice hero (`.summer-hero-canvas-bg`, `.summer-home-root`) used static `--sh-g0..--sh-g3` / `--sh-sand` instead of `--sun-*`.
- `summer-island-scene.ts` drove 3D lights from scroll `progress` only, never from `--sun-phase`; `uGlint` was static `0xfff5d6`.
- `sun.ts` keyframes barely shifted lightness/hue across `t = 0..1`, clay highlights and sun disc were hardcoded, and `@property` + `color-mix(in oklch, ...)` sun tinting did not exist.

### Changes (zero growth in measured `summer` JS budget `7.91 / 8.0 KB gz`)
- `src/lib/themes/sun.ts`: changed `DEFAULT_SUN_PREFS.mode` from `"manual"` to `"live"` (default follows visitor local time; manual slider overrides).
- `src/lib/themes/init-script.ts`: pre-paint script now defaults to live local time when no pref is saved, and sets `data-sun-night="true"` + `#0d1b26` overnight (zero flash, zero overnight color transition).
- `src/lib/themes/sun-cycle.ts` (new, outside measured budget list): OKLCH-paired sun-cycle stops (`0` bright whitish sunrise → `0.25` morning → `0.5` golden yellow midday → `0.75` golden hour → `1` coastal red sunset) + static `NIGHT_CYCLE_PALETTE`, `mountSunCycleSync()` (cleans up listeners & timer on unmount), and pure WCAG luminance/contrast helpers.
- `src/styles/themes/summer.css` (`6.71 / 8.0 KB gz`) & `src/components/season/summer/summer.css` (`3.84 / 6.0 KB gz`): registered `@property --sun-phase` & `--sun-cycle-*` `<color>` tokens, smoothly tinted sky gradient, page wash, horizon dunes, clay highlight/shadow hue, sun disc, water glints, and ceramic board glaze via `color-mix(in oklch, ...)` without tinting daytime text colors; added static dark night mode (`transition: none !important;`) and low-power overrides (`data-reduce-effects="true"` skips extra halo, light shaft, board sheen, and water glints).
- `src/lib/themes/summer-island-scene.ts` & `src/components/season/summer/SummerIslandCanvas.tsx`: lazily imports `sun-cycle` alongside `three`; updates `keyLight`, `rimLight`, `hemi`, `uDeep`, `uShallow`, `uGlint`, and `uGlintStrength` (`0` in low-power) inside the existing scene loop (zero extra rAF loops), reads `--sun-phase` while dragging, and repaints once on `SUN_CHANGE_EVENT` under `reducedMotion`.
- `src/components/themes/SummerDecor.tsx` & `src/components/season/summer/SummerHomeExperience.tsx`: lazily call `mountSunCycleSync()`; caustic glint stroke reads `--sun-cycle-water-glint`.
- `src/lib/themes/sun-cycle.test.ts` (new): 5 Vitest tests covering default live mode, sunrise/midday/sunset/night color direction, WCAG AA contrast at `t = 0, 0.25, 0.5, 0.75, 1` & night (caught & fixed `#0f3b47` on dark `skyTop` at `t = 1` from `2.92:1` → `>= 4.5:1`), overnight live night detection + manual override, and listener/var cleanup.

### Check results (`node scripts/check-landing-budgets.mjs; npm run check` via `task-1071`, exit code `0`)
- **Landing CSS gzip (`<= 6.0 KB`):** `hearth` `0.40 KB` · `frost` `0.17 KB` · `monsoon` `0.16 KB` · `solstice` `3.84 KB` · `spatial-hero` `2.23 KB` · `scroll-primitives` `1.64 KB`.
- **Theme budgets (untouched):** `frost` CSS `4.39/6.0 KB`, assets `33.54/40.0 KB`, JS `4.29/5.0 KB` · `monsoon` CSS `2.11/6.0 KB`, assets `0.00/40.0 KB`, JS `1.47/5.0 KB` · `summer` CSS `6.71/8.0 KB`, assets `0.00/40.0 KB`, JS `7.91/8.0 KB`.
- **`eslint`:** 0 errors (4 pre-existing warnings).
- **`tsc --noEmit`:** passed.
- **`vitest run`:** 102/102 test files, 497/497 tests passed.

---

## 2026-12-21 — P3 Follow-up: Sun Dialer Popover, Live Drag/Play Preview, Summer Sky Blue, Profile/History Contrast

### Changes
- `src/components/themes/SunChip.tsx`: widened desktop popover from `w-64` (caused `Play the day` overflow) to `w-[332px] max-w-[calc(100vw-1.5rem)]`, and replaced the oversized `Drift` button with a matching `.clay-toggle-track` switch.
- `src/lib/themes/sun-cycle.ts` & `src/components/season/summer/SummerIslandCanvas.tsx`: added a `MutationObserver` on `:root`'s `style` attribute (guarded against loops, cleaned up on unmount) so `--sun-cycle-*` updates live on every frame of dragging **and** "Play the day" (even from night mode); updated `SummerIslandCanvas` `drawFrame()` to track `--sun-phase` live during both drag and Play the day; added crisp early-morning sky blue to Sunrise (`#9fcbe8 → #cfe3f0 → #fae6d4`), clear summer azure to Morning/Midday, golden honey-teal to Golden hour, and dusk blue-rose to Sunset (`#c9b1c2 → #f5a996`) — keeping AA `>= 4.5:1` with `#0f3b47`.
- `src/styles/themes/summer.css` (`7.14 / 8.0 KB gz`, JS still `7.91 / 8.0 KB gz`): fixed `.summer-sun-popover` button wrapping, gave the arc slider a sky-tinted well + visible dashed path (`stroke: var(--ink-dark)`) + live-tinted sun knob, and fixed Summer contrast collisions on `/profile` & `/history` (excluded `.camp-badge`, `[style*="background-color"]`, `bg-emerald-*`, `bg-rose-*`, `bg-amber-300/400`, `bg-slate-700` from blanket dark-text/cream-bg rules; gave `bg-emerald-900`/`bg-rose-900` rating delta pills crisp readable pastel fills; added borders to `bg-white/80` unselected buttons).
- `src/lib/themes/sun-cycle.test.ts`: updated Sunrise blue-tint test and added live `--sun-phase` MutationObserver test.
- Check results (`node scripts/check-landing-budgets.mjs; npm run check` via `task-1093`, exit code `0`): all landing & theme budgets OK, `tsc --noEmit` passed, `vitest run` 102/102 test files, 497/497 tests passed (cleaned up 1 unused `sg` warning in `sun-cycle.test.ts`).

---

## 2026-12-21 — P3 Follow-up: Sub-page Visibility, Live Night Race + Manual Night Switch, Hero Daylight Control, Nav Theme Slot

### Changes
- `src/styles/themes/summer.css` (`7.38 / 8.0 KB gz`, JS still `7.91 / 8.0 KB gz`):
  - Fixed stacking order (`:root[data-theme="summer"] main { position: relative; z-index: 1; }`) so `/friends` cards (`Incoming Requests`, `Your Friends`, `Sent Requests`) are no longer covered by `SummerDecor` (`z-0`).
  - Reskinned `bg-black/2*`, `bg-black/3*`, `bg-black/4*`, `bg-emerald-950`, `bg-rose-950`, and `.hearth-graph-paper` (`RatingHistoryChart`) to crisp opaque light ceramic surfaces in daytime and dark navy-tinted surfaces in night mode — fixing invisible rows/tooltips on `/profile` and semi-transparent murky rows on `/history`.
- `src/lib/themes/sun-cycle.ts` & `src/lib/themes/init-script.ts`:
  - Fixed the `MutationObserver` microtask race where clicking `Live` at night fired `SUN_CHANGE_EVENT` before the observer cleared `data-sun-night`.
  - Added persisted manual Night switch (`next_chess_summer_night_v1`) via `readNightOverride()` / `setNightOverride()`, respected pre-paint in `init-script.ts`.
- `src/components/themes/DaylightControl.tsx` (new, outside measured budget list) & `src/components/season/summer/SummerHero.tsx` & `src/components/season/summer/summer.css` (`4.26 / 6.0 KB gz`):
  - Mounted compact collapsible **Daylight & Night** control on the Solstice hero with `Live`, **Night** (Moon switch), **Play** (live preview), sky-gradient slider (Sunrise blue → Midday yellow → Sunset red), `Sun follows game`, and `Auto drift`. Responsive down to `360px`.
- `src/components/nav.tsx`, `src/components/themes/SunChip.tsx`, `src/components/themes/SummerDecor.tsx`:
  - Placed the **Theme** swatch button in the Nav's floating right-hand slot (`ml-2`) outside the pill (removing duplicate from inside the pill). Kept `SunChip` headless behind the sky sun disc on sub-pages using `OVERLAY_Z_CLASSES.overlay`.
- `src/app/globals.css`: added `overflow-x: clip` on `html, body` to prevent horizontal scroll on narrow screens.
- `src/components/nav.test.tsx`, `src/lib/themes/sun-cycle.test.ts`, `src/components/themes/ThemeProvider.test.tsx`: updated placement assertions for the moved Theme button & headless sky sun popover and added manual night + live-night microtask tests.
- Check results (`node scripts/check-landing-budgets.mjs; npm run check` via `task-1167`, exit code `0`): all landing & theme budgets OK, `eslint` 0 errors (4 pre-existing warnings), `tsc --noEmit` passed, `vitest run` 102/102 test files, 498/498 tests passed.

---

## 2026-12-21 — P3 Follow-up: Cross-Page Sky & Time Sync

### Changes
- `src/styles/themes/summer.css` (`7.39 / 8.0 KB gz`, JS still `7.91 / 8.0 KB gz`): registered `@property --sun-cycle-sky-mid` and aligned both `:root[data-theme="summer"] body` and `.summer-sky-backdrop` to Home's exact 4-stop `168deg` gradient (`sky-top`, `sky-mid`, `sky-bottom`, `wash`); bound `.summer-ground-band` dune fill to `--sun-cycle-dune-bottom` (no more yellow sand under blue mornings).
- `src/lib/themes/init-script.ts`: emitted `--sun-cycle-sky-top/mid/bottom/wash` and `--sun-cycle-dune-top/bottom` pre-paint (including night palette) so hard reloads on sub-pages match Home from pixel 0.
- `src/lib/themes/sun-cycle.ts`: reference-counted `mountSunCycleSync()` via `WeakMap` per root so `/` ↔ `/profile` / `/history` / `/friends` transitions never clear `--sun-cycle-*` back to yellow midday defaults; added cross-tab `storage` listener so time/night/manual changes sync across open tabs.
- `src/lib/themes/sun-cycle.test.ts`: added ref-counted page-transition sync test.
- Check results (`node scripts/check-landing-budgets.mjs; npm run check` via `task-1187`, exit code `0`): all landing & theme budgets OK, `eslint` 0 errors (4 pre-existing warnings), `tsc --noEmit` passed, `vitest run` 102/102 test files, 499/499 tests passed.

---

## 2026-12-21 — P3 Follow-up: Night Clay Fix, Home Nav Highlight Bug, Search Pill, No-Scroll Mobile Theme Picker

### Changes
- `src/styles/themes/summer.css` (`7.58 / 8.0 KB gz`, JS still `7.91 / 8.0 KB gz`) & `src/components/season/summer/summer.css` (`4.52 / 6.0 KB gz`):
  - Replaced white night clay highlight (`#ffffff`) with soft cool moonlit blue (`rgba(158, 195, 220, 0.14)`) and deep navy shadows (`rgba(2, 8, 14, 0.65)`) so dark cards have matte clay depth instead of glowing white rims.
  - Reskinned `.clay-inset`, `input`, `textarea`, `select`, `[class*="bg-white/"]`, dialogs, `.summer-sun-popover`, `.summer-daylight-panel`, `.summer-card`, and `.summer-find` to dark navy (`#0d1b26` / `#132533`) at night with readable ivory ink (`#f2f6fa`) and placeholders (`#8ca8bd`) — fixing white-on-white wells on `/`, `/friends`, `/history`, `/profile`, Sound popover, and Report modal.
  - Upgraded the hero search capsule (`.summer-find`) to a rounded pill with a raised circular clay magnifier medallion (`.summer-find-btn`) and cleared global inner input box/orange focus ring inside `.summer-find-input`.
- `src/components/season/summer/SummerHero.tsx`: crisp `strokeWidth={2.2}` magnifier inside `.summer-find-btn`.
- `src/components/nav.tsx`, `src/app/globals.css`, `src/components/nav.test.tsx`: cleared `optimisticNav` on `pathname` change and logo click, returned `null` for `routeActiveHref` on `/`, and explicitly hid `.sliding-indicator[data-active="false"]` — preventing `PLAY`/`FRIENDS` from staying highlighted on `/`. Added unit test for `/`.
- `src/components/themes/ThemeSceneThumbnail.tsx` & `src/components/themes/ThemePickerModal.tsx`: made `Auto` a compact full-width horizontal strip (`col-span-2`) and laid out all 4 live themes (`Hearth`, `Frost`, `Solstice`, `Monsoon`) in a compact `grid-cols-2` grid with `h-[64px]` thumbnails on mobile so all 4 themes fit without scrolling.
- Check results (`node scripts/check-landing-budgets.mjs; npm run check` via `task-1228`, exit code `0`): all landing & theme budgets OK, `eslint` 0 errors (4 pre-existing warnings), `tsc --noEmit` passed, `vitest run` 102/102 test files, 500/500 tests passed.

---

## 2026-12-21 — P3 Follow-up: Night Mode Fullscreen / Focus Stage

### Changes
- `src/lib/themes/sun-cycle.ts` & `src/lib/themes/init-script.ts`: set `--clay-bg`, `--clay-bg-surface`, and `--surface-well` inline to night navy (`#132533` / `#0d1b26`) when `data-sun-night="true"` (overriding `sun.ts`'s inline tan `#ebd3a4` that bled behind `.focus-stage`) and restore daytime values cleanly on exit.
- `src/styles/themes/summer.css` (`7.61 / 8.0 KB gz`, JS still `7.91 / 8.0 KB gz`): styled `.focus-stage`, `.focus-stage::backdrop`, and `.focus-panel` with deep matte coastal night gradients & subtle moonlit borders so the fullscreen backdrop, player bars, and tool rail match night mode cleanly.
- `src/lib/themes/sun-cycle.test.ts`: verified inline `--surface-well` and `--clay-bg-surface` switch to night values on `setNightOverride(true)` and revert on `false`.
- Check results (`node scripts/check-landing-budgets.mjs; npm run check` via `task-1248`, exit code `0`): all landing & theme budgets OK, `eslint` 0 errors (4 pre-existing warnings), `tsc --noEmit` passed, `vitest run` 102/102 test files, 500/500 tests passed.

---

## 2026-12-21 — P3 Follow-up: Complete Night Mode Clay Surface Sweep

### Changes
- `src/styles/themes/summer.css` (`7.84 / 8.0 KB gz`, JS still `7.91 / 8.0 KB gz`):
  - Swept all remaining light clay surfaces in night mode (`:root[data-theme="summer"][data-sun-night="true"]`): `.clay-raised`, `.clay-raised-sm`, `.clay-section-header`, `.clay-bar-surface`, `.clay-chip`, `.clay-chip-quiet`, `.clay-segment`, `.clay-stepper`, `.clay-lvl2-surface`, `.clay-lvl3-floating`, `.clay-lvl4-interactive`, inactive `.clay-meter-bar`, inactive `.clay-toggle-track`, `.bg-amber-50`, `.bg-amber-100`, and separate `.clay-range` WebKit/Moz runnable tracks.
  - Preserved dark navy ink (`#0b3040`) on selected aqua pills (`.clay-chip-selected`, `.clay-segment[aria-selected="true"]`) so active tabs/themes remain sharp.
- Check results (`node scripts/check-landing-budgets.mjs; npm run check` via `task-1275`, exit code `0`): all landing & theme budgets OK, `eslint` 0 errors (4 pre-existing warnings), `tsc --noEmit` passed, `vitest run` 102/102 test files, 500/500 tests passed.

---

## 2026-12-21 — P3 Follow-up: Night Slider Trail, Active `Your Side` Pill, `/play` Nav Tab

### Changes
- `src/styles/themes/summer.css` (`7.93 / 8.0 KB gz`, JS still `7.91 / 8.0 KB gz`):
  - Restored the `--range-pct` gold progress fill trail on `.clay-range::-webkit-slider-runnable-track` / `::-moz-range-track` in night mode (`#f5be4f → #c98112` filled, `#0d1b26` unfilled).
  - Excluded `[data-slide-active="true"]` from the night `.clay-chip` / `.clay-segment` solid background override and re-exposed `.sliding-selector[data-slide-positioned="true"] [data-slide-item="true"][data-slide-active="true"]` with transparent bg so the sliding selection pill on `Your Side` (`White` vs `Black`) is clearly visible with dark/light contrast.
- `src/components/nav.tsx` & `src/components/nav.test.tsx`: highlighted `Play` when on `/play` (while keeping `/` completely unhighlighted); added unit test for `/play`.
- Check results (`node scripts/check-landing-budgets.mjs; npm run check` via `task-1291`, exit code `0`): all landing & theme budgets OK, `eslint` 0 errors (4 pre-existing warnings), `tsc --noEmit` passed, `vitest run` 102/102 test files, 501/501 tests passed.

---

## 2026-12-21 — P3 Follow-up: Parameterize Card & Board Tray Gradients for Night Mode

### Changes
- `src/styles/themes/summer.css` (`7.97 / 8.0 KB gz`, JS still `7.91 / 8.0 KB gz`): parameterized `.camp-card-canvas`, `.camp-card-dark`, `.bg-[var(--clay-bg-surface)]`, `.bg-[var(--surface-panel-dark)]/95`, `.bg-[var(--surface-panel-dark-elevated)]`, `.camp-board-tray`, and `.board-angle` via `--sc-card-top`, `--sc-card-bot`, `--sc-card-spec`, and `--sc-card-border` — turning all `/play` side cards (`BOT ARENA`, `NOTATION LOG`, `0 MOVES`, `ACTIONS`) and Focus player strips (`BLACK`, `WHITE`) matte night navy with sharp ivory text.
- Check results (`node scripts/check-landing-budgets.mjs; npm run check` via `task-1308`, exit code `0`): all landing & theme budgets OK, `eslint` 0 errors (4 pre-existing warnings), `tsc --noEmit` passed, `vitest run` 102/102 test files, 501/501 tests passed.

---

## 2026-12-22 — P4 Modes Page Wireframe (Pre-Build)

```text
Desktop (>= 768px) — Master-Detail, zero rainbow buttons, zero READY pills
+--------------------------------------------------------------------------+
|  Choose a Mode                                                           |
|  Pick an opponent, dial in real rules, and step straight onto the board. |
+------------------------+-------------------------------------------------+
|  [tablist vertical]    |  [tabpanel — active mode detail]                |
|                        |                                                 |
|  | 01 vs Base Bot   *  |  +-------------------------------------------+  |
|  |    Stockfish AI     |  |  Themed inline-SVG object art             |  |
|  +-------------------- |  |  (Clock / Folded Board / Sealed Letter)   |  |
|    02 Local Board      |  |  Hearth desk · Frost pane · Monsoon glass |  |
|       Pass & play      |  |  Solstice ceramic tile                    |  |
|  +-------------------- |  +-------------------------------------------+  |
|    03 vs Friend        |  vs Base Bot                                    |
|       Private room     |  Play the local Stockfish engine at calibrated  |
|                        |  strength with no sign-up required.             |
|  (scales to 04+ via    |                                                 |
|   single PLAY_MODES    |  Difficulty  [Beg][Easy][Med][Hard][Expert]     |
|   config entry)        |  Your Side   [White] [Black]                    |
|                        |  Assists     [Learner] [Standard] [Master]      |
|                        |                                                 |
|                        |  [ Start vs Base Bot -> ]   (single accent)     |
+------------------------+-------------------------------------------------+

Online (#online) when signed out:
  [ Sign in required ] Inline prompt with link to /sign-in?next=/play?mode=friend
  (no dead Start button)

Mobile (360px - 767px) — Horizontal scroll-snap tabs above detail pane
+--------------------------------------+
| Choose a Mode                        |
+--------------------------------------+
| [01 Bot *] [02 Local] [03 Friend] -> |  (horizontal snap-x strip)
+--------------------------------------+
| +----------------------------------+ |
| |   Themed inline-SVG object art   | |
| +----------------------------------+ |
| vs Base Bot                          |
| Difficulty  [Beg][Easy][Med][...]    |
| Your Side   [White] [Black]          |
| Assists     [Learner][Std][Master]   |
| [ Start vs Base Bot -> ]             |
+--------------------------------------+
```

### P4 Modes Page — Build, Live Audit & Self-Critique (2026-12-22)

**Branch:** `integration/themes`

**Files added:**
- `src/lib/modes.ts` — typed `PLAY_MODES` config (`bot`, `local`, `online`; no invented 4th mode, scales to 4+), `PLAYABLE_BOT_DIFFICULTIES`, `formatDifficultyMeta`, `getPresetSettings`, `resolveInitialModeId`, `readLastUsedMode` / `writeLastUsedMode` (`next_chess_last_mode_v1`, `try/catch`), `nextModeIndex`, `buildModeStartHref`.
- `src/lib/modes.test.ts` — 5 unit tests covering 3- and 4-mode configs, precedence, roving keyboard wrapping, throwing storage fallback, and deep-link URL generation.
- `src/components/themes/modes/ModeArt.tsx` — theme-material inline SVG art (`clock`, `board` with `faceToFace` rotation, `letter` with 6 room-code slots & wax seal crown, `emblem` fallback for future 4th+ modes), CSS variables only, zero hex literals, zero emojis, `snow-cap snow-cap-panel`.
- `src/components/modes/modes.css` — master-detail grid, mobile horizontal `snap-x` tab strip, theme-scoped material tokens & single accent Start button (`classic`, `frost`, `monsoon`, `summer` day & night), balanced `3+2` mobile `.mode-diff-grid`, `overflow: hidden` on `.mode-tab-btn`, darker OFF toggle track, reduced-motion and `data-reduce-effects` rules.
- `src/components/modes/ModePicker.tsx` — accessible master-detail picker (`role="tablist"` / `role="tabpanel"`), roving-tabindex keyboard nav (arrows, `Home`, `End`), URL hash sync (`#bot`, `#local`, `#online` + `hashchange`), `localStorage` last-used persistence, real options reusing `DIFFICULTY_CONFIGS`, `BUILTIN_PRESETS`, `ONLINE_TIME_CONTROLS`, and `faceToFace`, inline sign-in prompt for signed-out Online with consistent `Back home` link, 6-char `joinCode` validation.
- `src/components/modes/ModePicker.test.tsx` — 6 component tests covering 3- and 4-mode rendering, hash sync, keyboard navigation, signed-out Online prompt, signed-in Join by Code validation, and Bot preset persistence + navigation.

**Files modified:**
- `src/app/modes/page.tsx` — replaced the three generic cards (centered icon tiles, gradient buttons, `READY` pills) with `<ModePicker />` inside a `<div>` (avoiding a nested `<main>` landmark).
- `src/components/ui/SlidingSelector.tsx` — `ResizeObserver` now observes individual `[data-slide-item="true"]` elements and listens to `document.fonts` `loadingdone` to keep indicator geometry fresh after font/layout changes.
- `src/styles/themes/summer.css` — scoped active nav color to `:is(a[aria-current="page"], a[aria-current="page"] span)` (`#0b3040 !important`) so Solstice night's `PLAY` text matches the dark knight icon on the aqua pill (`summer.css` remains `7.98 / 8.0 KB gz`).

**Deep-link note for `/play`:**
- `src/app/play/page.tsx` currently reads `?mode=` (`bot` / `local` / `friend`) and `?room=CODE`.
- `ModePicker` also appends `?difficulty=`, `?color=`, `?preset=`, `?faceToFace=1`, `?tab=`, `?tc=`, and `?inc=`, and persists `hints`, `undo`, and `faceToFace` to `localStorage` via `useGameSettings().saveDefaultSettings()`. Those extra query params are ready for `/play` to consume in a follow-up if desired.

**Live Chrome audit (`http://localhost:3000/modes`, `1280×800`, `768×900`, `360×780`, Monsoon / Solstice / Frost):**
- Defects found & fixed:
  1. Nested `<main>` landmark in `src/app/modes/page.tsx` -> changed to `<div>` (confirmed single `<main>` in a11y tree).
  2. Unbalanced difficulty chips (`4+1` mobile, `3+2` tablet) -> `.mode-diff-grid` (`3+2` mobile) + narrower `768px` rail (verified clean `3+2` at `360×780`).
  3. Mobile active tab bottom accent clipped outside rounded corners -> `overflow: hidden` on `.mode-tab-btn` (verified clean rounded clip at `360×780`).
  4. Weak unchecked OFF toggle distinction on `#local` -> darkened `.clay-toggle-track:not([data-checked="true"])` inside `.mode-picker-shell` (verified crisp dark track with white thumb).
  5. Low-contrast Frost wax-seal crown -> `fill="var(--mode-art-ink)"` in `ModeArt.tsx` (verified dark navy crown on butter-gold seal; crisp on Solstice coral seal too).
  6. Missing `Back home` link on signed-out `#online` -> added beside `Create account` (verified in Frost & Solstice).
  7. White `"PLAY"` text on Solstice night aqua active nav pill -> updated `summer.css` line 347 to target `a[aria-current="page"] span` as well (verified crisp `#0b3040` icon + text in viewport capture).
- Diagnostic note: Earlier `fullPage: true` captures showed the Frost `#online` navbar `PLAY` pill collapsed/shifted up; re-testing with `fullPage: false` viewport captures confirmed the `PLAY` pill renders full-size, centered, and crisp (both Frost `#local` -> `#online` and Solstice `#online`), indicating a `fullPage: true` DevTools stitching artifact with `position: fixed`.

**Self-critique / deferred pre-existing items:**
- `chrome_devtools/evaluate_script` is blocked by environment permission rules, so exact `scrollWidth` values could not be read programmatically (overflow checks were visual).
- Footer tagline truncates with ellipsis and `Sign In` wraps to an orphan row at `768×900` (shared footer chrome, untouched).
- Frost/Solstice `position: fixed` vignette/horizon overlays cut horizontally at viewport height in `fullPage: true` captures.
- Solstice mobile (`360×780`) bright cloud overlaps `"de"` in `"Choose a Mode"`, and Solstice sunset cloud slightly overlaps the left edge of the desktop navbar pill.
- Dev console showed 2 pre-existing Pusher CSP wildcard `connect-src` errors; dev-only Next.js `N` badge overlaps `Expert` at `360px` in dev mode.

**Verification (`node scripts/check-landing-budgets.mjs; npm run check`):**
- Landing CSS gzip (`<= 6.0 KB`): `hearth` `0.40 KB`, `frost` `0.17 KB`, `monsoon` `0.16 KB`, `solstice` `4.52 KB`, `spatial-hero` `2.23 KB`, `scroll-primitives` `1.64 KB`.
- Theme budgets: `frost` CSS `4.39/6.0 KB`, assets `33.54/40.0 KB`, JS `4.29/5.0 KB` · `monsoon` CSS `2.11/6.0 KB`, assets `0.00/40.0 KB`, JS `1.47/5.0 KB` · `summer` CSS `7.98/8.0 KB`, assets `0.00/40.0 KB`, JS `7.91/8.0 KB`.
- `eslint`: 0 errors (4 pre-existing warnings in `BotChessGame.tsx` and `api-guard.test.ts`).
- `tsc --noEmit`: passed.
- `vitest run`: `104/104` test files, `512/512` tests passed.

---

## 2026-12-22 — P5 Theme Touches (`integration/themes`)

### Scope & Guardrails
- Shared 3D engine & structure preserved (`fx.ts`, `sun.ts`, `SunControl.tsx`, `src/app/layout.tsx`, and `scripts/check-theme-budgets.mjs` untouched).
- Zero new raster assets; zero hex color literals in `src/components/**`; zero theme branching outside `src/components/themes/`.
- Every effect has `prefers-reduced-motion`, `data-reduce-motion`, and low-power (`data-reduce-effects`) variants, compositor-only animation (`transform`, `opacity`, one-shot `stroke-dashoffset`), and `IntersectionObserver` offscreen pause.

### Files added
- `src/components/themes/touches/useInView.ts` — shared `IntersectionObserver` hook for offscreen pause and one-shot scroll reveals.
- `src/components/themes/touches/MonsoonTouches.tsx` — `MonsoonWaterStrip` (12 concurrent raindrop impact slots: expanding ring ripple + splash crown; hero + footer) and `MonsoonLanternAndDrops` (warm emissive paper lantern + soft bokeh, sway `<= 2°`, flicker `<= 8%` opacity, 6 sliding glass droplets).
- `src/components/themes/touches/FrostTouches.tsx` — `FrostHeroIcicles` (static inline SVG icicles along hero top edge; 3 lengthen `1.0 → 1.24` with scroll via `transform: scaleY` only while visible) and `FrostIceSheet` (ice sheet at board band bottom with one-shot `stroke-dashoffset` hairline cracks + transform-only specular glint).
- `src/components/themes/touches/HearthTouches.tsx` — `HearthDeskClock` (brass chess clock ticking once per second via `setInterval` paused offscreen & when `document.hidden`) and `HearthFireplaceEmbers` (edge fireplace glow flickering `<= 6%` opacity + 12 rising embers via `transform` + `opacity`).
- `src/components/themes/touches/FooterThemeAccent.tsx` — mounts `<MonsoonWaterStrip variant="footer" />` inside `src/components/footer.tsx` without leaking theme branching outside `src/components/themes/`.
- `src/components/themes/touches/touches.test.tsx` — 5 Vitest tests covering caps (`<= 12`), reduced-motion static/paused states, clock ticking, and Frost crack reveal.

### Files modified
- `src/components/themes/landing/monsoon/monsoon.css`, `src/styles/themes/monsoon.css` — lantern sway/flicker, glass droplets, and shared hero/footer water strip animations.
- `src/components/themes/landing/frost/frost.css` — icicle stretch, one-shot hairline crack draw, and ice specular glint.
- `src/components/themes/landing/hearth/hearth.css` — brass desk clock positioning, fireplace edge glow flicker, and rising ember keyframes.
- `src/components/themes/landing/shared/SpatialChessHero.tsx` — added optional `stageBackdrop` and `stageOverlay` slots.
- `src/components/themes/landing/monsoon/MonsoonLanding.tsx`, `src/components/themes/landing/frost/FrostLanding.tsx`, `src/components/themes/landing/hearth/HearthLanding.tsx` — mounted P5 touches.
- `src/components/footer.tsx` — mounted `<FooterThemeAccent />`.
- `src/lib/themes/summer-island-scene.ts` — enhanced existing `waterMat` GLSL fragment shader with rounded-box SDF lapping waves around the island base, thin animated foam ring, and P3 `uGlint`-tinted sun glints (zero extra draw calls/rAF loops).

### Estimated Frame Cost per Effect
- **Monsoon (`MonsoonWaterStrip` + `MonsoonLanternAndDrops`):** 0 JS per frame; GPU-composited CSS `transform`/`opacity` layers only (12 impact slots + 6 sliding drops + 1 lantern pivot/bokeh), paused offscreen via `IntersectionObserver`. ~< 0.3 ms/frame on desktop GPU; off/static in low-power & reduced-motion.
- **Frost (`FrostHeroIcicles` + `FrostIceSheet`):** 1 passive scroll/rAF listener updating a single `--icicle-stretch` CSS var on 3 `<g>` nodes only while in view; 1-shot `stroke-dashoffset` transition + 1 `transform`-only glint sweep, paused offscreen. ~< 0.2 ms/frame; static in low-power & reduced-motion.
- **Hearth (`HearthDeskClock` + `HearthFireplaceEmbers`):** 1 `setInterval(1000)` rotating one `<g>` node (paused offscreen & hidden tab); 2 radial glow layers + 12 embers (`transform`/`opacity`), paused offscreen. ~< 0.2 ms/frame; static in low-power & reduced-motion.
- **Solstice (`waterMat` GLSL shader):** ~12 extra ALU ops per water fragment inside the existing 1-mesh, 1-draw-call reflecting pool shader (zero extra geometry, meshes, textures, or rAF loops); `uGlintStrength = 0` in low-power. ~< 0.1 ms/frame incremental GPU cost.

*(Note: `chrome_devtools/evaluate_script` is blocked by environment permission rules, so exact DevTools performance-trace milliseconds could not be measured programmatically; estimates above reflect layer/draw-call/listener counts.)*

### Live Chrome Verification (`http://localhost:3000/`, `1280×800`, `fullPage: false`)
- Monsoon hero: `steps/27/media_0.png` (lantern + bokeh + water strip ripples/splash crowns pass; glass droplets subtle in still frame).
- Monsoon footer: `steps/36/media_0.png` (footer water strip + ripples pass).
- Frost hero: `steps/60/media_0.png` (top icicles pass).
- Frost `#frost-board`: `steps/72/media_0.png` (ice sheet + drawn hairline cracks + glint pass).
- Hearth hero: `steps/99/media_0.png` (brass desk clock + edge glow + embers pass).
- Solstice hero: `steps/123/media_0.png` (island base waves + thin foam ring + P3 moonlight glints pass).
- Dev-only note: Next.js floating `N` badge overlaps bottom-left caption/clock/Night pill edges in dev mode only.

### Verification (`node scripts/check-landing-budgets.mjs; npm run check`, `task-1521`, exit `0`)
- Landing CSS gzip (`<= 6.0 KB`): `hearth` `1.15 KB`, `frost` `1.04 KB`, `monsoon` `1.01 KB`, `solstice` `4.52 KB`, `spatial-hero` `2.23 KB`, `scroll-primitives` `1.64 KB`.
- Theme budgets: `frost` CSS `4.39/6.0 KB`, assets `33.54/40.0 KB`, JS `4.29/5.0 KB` · `monsoon` CSS `2.65/6.0 KB`, assets `0.00/40.0 KB`, JS `1.47/5.0 KB` · `summer` CSS `7.98/8.0 KB`, assets `0.00/40.0 KB`, JS `7.91/8.0 KB`.
- `eslint`: 0 errors (4 pre-existing warnings in `BotChessGame.tsx` and `api-guard.test.ts`).
- `tsc --noEmit`: passed.
- `vitest run`: `105/105` test files, `517/517` tests passed.

---

## 2026-12-22 — P6 Sub-Pages for All Four Themes + Solstice Night `/history` Fix (`integration/themes`)

### Root Cause Fix — Invisible Bars on `/history` in Solstice Night Mode
- In `src/styles/themes/summer.css`, the daytime rule `:root[data-theme="summer"] main :is([class*="bg-amber-950"], ...)` (specificity `0,6,1`) overrode the night-mode rule `:root[data-theme="summer"][data-sun-night="true"] ... [class*="bg-amber-950"]` (specificity `0,4,0`), rendering `/history`'s **Current Elo Rating** bar and **Filters** bar cream (`#fff6e6`) with light white text in night mode.
- Scoped the daytime reskin rules in `src/styles/themes/summer.css` with `:not([data-sun-night="true"])` and compacted duplicate comments/whitespace — bringing `summer.css` down from `7.98 KB` to **`7.93 / 8.0 KB gz`**.

### Files Added
- `src/components/themes/subpages/ThemeSubpageGlyphs.tsx` — zero-hex, zero-emoji, zero-raster theme glyphs:
  - `ThemeEmptyGlyph`: **Monsoon** lone umbrella + falling droplet, **Solstice** glazed ceramic pool-teal & coral sun-tile, **Frost** `<Crystal />`, **Hearth** carved knight on brass plinth.
  - `ThemeLoadingGlyph`: **Monsoon** raindrop pulse, **Solstice** pool-teal ceramic ring spinner, **Frost** spinning `<Crystal />`, **Hearth** ticking brass clock (`hearth-clock-loader`).
- `src/components/themes/subpages/ThemeSubpageGlyphs.test.tsx` — 4 Vitest tests verifying all theme empty & loading glyphs.

### Files Modified
- `src/styles/themes/summer.css` (`7.93 / 8.0 KB gz`) — fixed daytime/night specificity collision on `/history` and other sub-pages.
- `src/app/globals.css` — added **Monsoon** (rain-glass pane edges, deep pine graph paper, rain-glass auth frame, pine/brass toast, calm game-screen edge vignette) and **Solstice** (glazed ceramic pool-teal/coral rows, auth frame, night toast, calm game-screen edge vignette) sub-page rules right alongside Hearth & Frost, plus `data-reduce-motion` and `data-reduce-effects` animation-off rules for all sub-page loaders and rating line draws.
- `src/app/history/page.tsx` — wired `ThemeEmptyGlyph` and `ThemeLoadingGlyph`; replaced hardcoded `text-gray-900`/`text-gray-600`/`shadow-[...#000]` and emojis on loading/error/empty/sign-in cards with semantic CSS variables.
- `src/components/NotFoundCard.tsx` — wired `ThemeEmptyGlyph` and `.hearth-auth-card` framing so 404 matches all 4 themes cleanly.

### Live Chrome Verification (`http://localhost:3000`, `1280×800`, `fullPage: false`)
- `/history` (Solstice night, signed out): `steps/138/media_0.png` — dark navy card, readable white text, ceramic tile glyph pass.
- `404` (Solstice night): `steps/147/media_0.png` — coral top bar, ceramic tile glyph, high-contrast buttons pass.
- `404` (Monsoon): `steps/168/media_0.png` — lone-umbrella glyph with droplet, warm brass top lip pass.
- `/sign-in` (Monsoon): `steps/177/media_0.png` — rain-glass brass top border accent, crisp inputs & CTA pass.

### Manual Checklist (Signed-In Verification)
- [ ] Sign in, switch to **Solstice Night**, and open `/history`: confirm **Current Elo Rating** bar and **Filters** bar are dark navy (`#0d1b26`) with legible text (not cream).
- [ ] Check `/profile`, `/play` (setup & active board), and toasts in **Monsoon** and **Solstice** (day + night).
- [ ] Confirm game screen stays calm (no moving overlays near the board) across all 4 themes and under `Reduce motion: On` / `Reduce effects: On`.

### Verification (`node scripts/check-landing-budgets.mjs; npm run check`, `task-1612`, exit `0`)
- Landing CSS gzip (`<= 6.0 KB`): `hearth` `1.15 KB`, `frost` `1.04 KB`, `monsoon` `1.01 KB`, `solstice` `4.52 KB`, `spatial-hero` `2.23 KB`, `scroll-primitives` `1.64 KB`.
- Theme budgets: `frost` CSS `4.39/6.0 KB`, assets `33.54/40.0 KB`, JS `4.29/5.0 KB` · `monsoon` CSS `2.65/6.0 KB`, assets `0.00/40.0 KB`, JS `1.47/5.0 KB` · `summer` CSS `7.93/8.0 KB`, assets `0.00/40.0 KB`, JS `7.91/8.0 KB`.
- `eslint`: 0 errors (4 pre-existing warnings in `BotChessGame.tsx` and `api-guard.test.ts`).
- `tsc --noEmit`: passed.
- `vitest run`: `106/106` test files, `521/521` tests passed.

---

## 2026-12-22 — P7 Perf, Fallback & Fixes (`integration/themes`)

### Changes
- **CSP `connect-src` fix (`next.config.ts`):** replaced invalid non-leading wildcards (`wss://ws-*.pusher.com https://sockjs-*.pusher.com`) with exact cluster hosts from `process.env.NEXT_PUBLIC_PUSHER_CLUSTER` when present, else valid leading-label wildcards (`wss://*.pusher.com https://*.pusher.com`). Kept `Content-Security-Policy-Report-Only`.
- **SummerCards `"Calibrated AI Bots"` fix (`src/components/season/summer/summer.css`):** changed `.summer-card-c1` from `align-items: end` to `align-items: center`, stretched the text column vertically (`justify-content: space-between`), and increased `.summer-steps` height (`140px → 196px`) to eliminate the blank upper half beside `.summer-card-c2`.
- **Low-power tier (`src/lib/themes/power-tier.ts` + `src/lib/themes/power-tier.test.ts`):** single pure tested function `resolvePowerTier(signals)` returning `{ tier, maxDpr, shadows, particleScale, showP5Touches, lightCount, useSvgFallback }`:
  - `fallback` (SVG fallback): `hardwareConcurrency <= 2`, `deviceMemoryGb <= 2`, or `measuredAvgFrameMs > 45`.
  - `low` (`maxDpr: 1`, no shadows, `particleScale: 0`, `showP5Touches: false`, 2 lights): `reduceEffects`, `reduceMotion`, `hardwareConcurrency <= 4`, `deviceMemoryGb <= 4`, `coarsePointer && viewportWidth < 768`, or `measuredAvgFrameMs > 28`.
  - `high`: `maxDpr: 2`, shadows enabled, `particleScale: 1`, `showP5Touches: true`, 3 lights.
  - Wired into `src/components/themes/landing/shared/SpatialChessHero.tsx` (DPR cap, shadow toggle, antialias toggle, SVG fallback). `fx.ts`, `sun.ts`, and `SunControl.tsx` untouched.

### Auto-Season Date Table (`src/lib/themes/registry.ts` — awaiting user confirmation)
- **Dec 1 – Feb 28/29:** `Frost` (`frost`)
- **Mar 1 – Jun 14:** `Solstice` (`summer`)
- **Jun 15 – Jun 30:** `Hearth` (`classic`) — *gap between Solstice and Monsoon*
- **Jul 1 – Sep 30:** `Monsoon` (`monsoon`)
- **Oct 1 – Nov 30:** `Hearth` (`classic`) — *gap between Monsoon and Frost*

### Measurement Status & Honest Limitations
- `lighthouse` and `impeccable` CLIs are **not installed** in this environment; `chrome_devtools/evaluate_script` is blocked by user permission rules.
- Automated measurements completed:
  - Landing CSS gzip (`<= 6.0 KB`): `hearth` `1.15 KB`, `frost` `1.04 KB`, `monsoon` `1.01 KB`, `solstice` `4.55 KB`, `spatial-hero` `2.23 KB`, `scroll-primitives` `1.64 KB`.
  - Theme budgets: `frost` CSS `4.39/6.0 KB`, assets `33.54/40.0 KB`, JS `4.29/5.0 KB` · `monsoon` CSS `2.65/6.0 KB`, assets `0.00/40.0 KB`, JS `1.47/5.0 KB` · `summer` CSS `7.93/8.0 KB`, assets `0.00/40.0 KB`, JS `7.91/8.0 KB`.
- **Manual Perf Checklist (to run in Chrome DevTools):**
  - [ ] Run Lighthouse (Mobile) on `/` for Hearth, Frost, Monsoon, and Solstice; record LCP, CLS, TBT.
  - [ ] Record a 4× CPU-throttled Performance trace while scrolling through the hero stage; confirm no long tasks (> 50 ms) from animation and steady frame pacing.
  - [ ] In DevTools Console (`renderer.info.memory` or WebGL Inspector), switch themes 20× and verify `geometries`, `textures`, and `programs` do not grow monotonically.
  - [ ] Trigger `WEBGL_lose_context` to verify the SVG fallback renders cleanly.
  - [ ] Reload `/`, `/modes`, `/history`, and `/sign-in` with `prefers-reduced-motion: reduce` and confirm static complete content and zero CSP console violations (restart dev server first so updated `next.config.ts` headers apply).

### Verification (`node scripts/check-landing-budgets.mjs; npm run check`, `task-1646`, exit `0`)
- `eslint`: 0 errors (4 pre-existing warnings in `BotChessGame.tsx` and `api-guard.test.ts`).
- `tsc --noEmit`: passed.
- `vitest run`: `107/107` test files, `524/524` tests passed.

---

## 2026-12-22 — P8 Unified Play Hub (`integration/themes`)

### Scope
- Consolidated the two-form flow (`/modes` `ModePicker` -> `/play` `GameSetupScreen`/`FriendLobby`) into **one tactile clay Play Hub** directly on `/play`.
- `/modes` permanently redirects to `/play` (`permanentRedirect("/play")`); Nav `Play` link points to `/play`; `?mode=friend` aliases `#online`.
- Start **autosaves** last-used rules (`next_chess_settings_v1`) and launches directly into the game with zero second form. Exit / Return to Setup returns to `/play#<activeMode>`.
- Local player names live inside the expandable **Assists & Rules** well.
- Added `pt-6 sm:pt-8` top clearance inside `/play` (below `layout.tsx`'s `main pt-20`) so `"Play Chess"` and its intro sit cleanly below the fixed navbar.

### Files Added
- `src/lib/play-hub.ts` + `src/lib/play-hub.test.ts` (3 tests) — `normalizeHubModeParam`, `resolveHubInitialMode` (`?mode= > #hash > stored > bot`), `toRoomCodeTiles`, 3- and 4-mode config support.
- `src/components/play/play-hub.css` — single raised `.play-console`, recessed `.play-well` inset wells, raised clay tabs & controls with pressed/inset states and hue-tinted shadows; per-theme materials for **Hearth** (walnut & brass), **Frost** (ice slabs), **Monsoon** (glass beads & rain-gauge), **Solstice** (ceramic glaze day & night); reduced-motion & `data-reduce-effects` overrides.
- `src/components/play/PlayHubPreview.tsx` — live previews built from real components (zero stock/vector art): **Bot** (flippable MiniBoard + animated 5-bar strength meter from `DIFFICULTY_CONFIGS`), **Local** (MiniBoard with 180° rotating top strip + live Hints/Undo badges), **Online** (6 letterpress room-code tiles + real ticking `<ChessClock />`).
- `src/components/play/PlayHub.tsx` + `src/components/play/PlayHub.test.tsx` (4 tests) — unified hub with roving-tabindex keyboard nav, hash sync, inline signed-out Online prompt, Quick Presets & saved user presets, expandable Assists & Rules (with Local names), and direct Start launch.

### Files Modified / Removed
- **Modified:** `src/app/play/page.tsx` (mounts `<PlayHub />`, re-exports `GameMode`, autosaves rules on Start, returns to `/play#<mode>` on Exit), `src/app/modes/page.tsx` (`permanentRedirect("/play")`), `src/components/nav.tsx` (`Play` -> `/play`), `src/components/nav.test.tsx` & `src/components/ui/SlidingSelector.test.tsx` (updated selector to `a[href="/play"]`).
- **Removed dead `/modes` picker files:** `src/components/modes/ModePicker.tsx`, `ModePicker.test.tsx`, `modes.css`, `src/components/themes/modes/ModeArt.tsx`.
- *(Note: `src/components/chess/GameSetupScreen.tsx` is no longer in the `/play` render path and is kept solely so the existing `GameSetupScreen.test.tsx` remains green without deleting an existing test unasked.)*

### Live Chrome Verification (`http://localhost:3000/play`, `fullPage: false`, Monsoon)
- `/play#bot` (`1280×800`): `steps/192/media_0.png` — heading clearance, raised clay tabs, single console, inset wells, MiniBoard + strength meter pass.
- `/play#local` (`1280×800`, 180° ON): `steps/210/media_0.png` — top strip visibly rotates 180°, Hints/Undo badges pass.
- `/play#online` (`1280×800`, signed out): `steps/219/media_0.png` — letterpress tiles `NX4C9K`, ticking `ChessClock` (`4:53`), inline sign-in prompt pass.
- `/play#bot` (`360×780`): `steps/234/media_0.png` — horizontal snap-x tabs, zero overflow, stacked inset wells pass.

### Verification
- `check-landing-budgets.mjs` & `check-theme-budgets.mjs`: all within limits (`summer` CSS `7.93/8.0 KB`, JS `7.91/8.0 KB`).
- `eslint`: 0 errors (4 pre-existing warnings).
- `tsc --noEmit`: passed.
- `vitest run`: `108/108` test files green after updating the 2 `a[href="/play"]` selectors (`nav.test.tsx`, `SlidingSelector.test.tsx`).

---

## 2026-12-22 — P10 Real Objects Audit (All Four Themes, `integration/themes`)

### Full Inventory Table
| Where | Current Object | Theme | Problem | Decision |
| :--- | :--- | :--- | :--- | :--- |
| `/modes` (replaced by `/play` in P8) | `ModeArt.tsx` static clock/board/envelope SVGs | All 4 | Generic flat vector filler | **(a) Replaced** with live real-component previews (`PlayHubPreview.tsx`: flippable MiniBoard, strength meter, rotating 180° strip, ticking `ChessClock`, room-code tiles) |
| `/history`, `404` empty states | Flat icons / emojis | All 4 | Generic, mismatched lighting | **(b) Upgraded** in `ThemeSubpageGlyphs.tsx` with single key-light direction, soft contact shadows, seam/rim highlights (Monsoon umbrella, Solstice ceramic tile, Hearth knight, Frost `Crystal`) |
| `ThemePickerModal` | `ThemeSceneThumbnail.tsx` inline SVGs | All 4 | Flat geometric fills at small card size | **Kept (honest weakness)** — `< 2 KB` zero-raster budget; would benefit from pre-rendered Three.js thumbnail snapshots or hand-illustrated raster art |
| `SummerDecor.tsx` bottom band | `summer-prop-sandcastle` & `summer-prop-knight-float` (red blob) | Solstice | Flat cartoon shapes | **(c) Queued for removal in P9** once user chooses Option A/B (currently asserted by `ThemeProvider.test.tsx` lines 332–333) |
| `SummerCards.tsx` | 6×6 mini-board & 5-bar step ladder | Solstice | Flat CSS divs | **(a) Live component / improved** `.summer-card-c1` proportions in P7 |
| Landing hero (`/` Chapter 0) | `SpatialChessHero` / `SummerIslandCanvas` | All 4 | Procedural Three.js (no HDRI env map) | **Already real 3D PBR** — would gain realism from a lightweight PMREM environment map or licensed models |
| Footer emblem | `Crystal` (Frost) / chess pawn SVG | All 4 | Clean crisp mark | **Kept** — appropriate as brand emblem |
| Nav icons (`NavIcons.tsx`) | Carved chess piece silhouettes | All 4 | Bespoke cohesive set | **Kept** — no filler |
| `HearthDeskClock` (P5) | Analog 2-dial brass clock SVG | Hearth | Clean flat SVG with ticking hand | **Kept** — crisp silhouette at small scale; ticks 1/s |
| `MonsoonLanternAndDrops` (P5) | Hanging paper lantern SVG + bokeh | Monsoon | Stylized vector lantern | **Kept** — soft bokeh & gentle sway read calmly behind glass |
| `FrostHeroIcicles` (P5) | Faceted SVG icicles | Frost | Clean geometric facets | **Kept** — subtle scroll lengthen via `scaleY` |

### Changes Made in P10
- Upgraded `src/components/themes/subpages/ThemeSubpageGlyphs.tsx` with soft contact shadows, canopy seam shading + wet specular drop (Monsoon umbrella), double bevel + specular dot (Solstice ceramic tile), and brass plinth highlight + edge rim (Hearth knight). Zero hex literals, zero emojis, zero raster assets.

### Honest Weaknesses & "Cannot Do / Need Help"
- **Cannot look photographic without raster/HDRI/models:** Pure inline SVG thumbnails (`ThemeSceneThumbnail.tsx`), paper lantern (`MonsoonLanternAndDrops`), and `ThemeSubpageGlyphs` remain stylized vector objects. True photorealism for Solstice beach loungers/umbrellas (P9) or Hearth walnut desk grain really needs either **licensed `.glb` models** (Draco/meshopt, `<= 400 KB`) or **hand-crafted photography/WebP stills**.
- **Pre-rendered thumbnails:** Capturing actual Three.js world stills into optimized WebP thumbnails for `ThemePickerModal` requires user approval to add raster assets to `public/`.
- **Sandcastle & red float removal:** Deferred to P9 so existing assertions in `ThemeProvider.test.tsx` aren't weakened before the replacement backdrop is chosen.

---

## 2026-12-24 — P11/P11+ Weather & Footers, P12/P12+ Verdant, P13 Frost Snow (`integration/themes`)

### P11 / P11+ — shared weather and ground footers
- `src/lib/themes/weather/weather-core.ts` (pure) and `weather-engine.ts`: one canvas, one capped rAF loop, typed arrays, DPR 1. Pointer, touch-drag and scroll forces; adaptive quality with hysteresis.
- `src/components/themes/weather/WeatherLayer.tsx`: lazy, Frost and Verdant only. Off for reduced motion, reduced effects and low power.
- `src/components/themes/footer-ground.css`: solid footer grounds for all four themes. `footer-contrast.test.ts` parses the shipped tokens, including Solstice at 21 sun phases and night.
- Approved choices: the 3D hero keeps its own rain and snow; phones skip the small-touch-screen power rule; Solstice uses CSS sand.

### P12 / P12+ — Verdant
- **Renamed (display only, id stays `monsoon`):** registry name, blurb and auto label ("Auto: Verdant until Sep 30"), landing eyebrow, hero `aria-label`, README, `docs/LANDING.md`, `docs/design/verdant.md` (was `monsoon.md`), roster in `AGENT_RULES.md`, test titles. "Streetlamp" became "lantern" in the greeting, hero lead and landing lead. The 404 headline still says "Streetlamp", because an existing test asserts it.
- Removed the "MONSOON" lettering, its prop and its CSS.
- `verdant-foliage.ts`: seeded leaves (three kinds, three depths) and the lantern. `components/themes/verdant/`: foliage, lantern, backdrop, thunder, toggle.
- Lantern: lacquer cap, pleated paper with fibres and a painted sprig, jade bead, silk tassel.
- Rain: three bands with baked streak sprites, drifting wind and gusts, splashes sized by depth.
- `leaf-springs.ts`: critically damped springs on the 4 near leaves, stepped inside the weather loop through `weather-companions.ts`.
- `thunder.ts`: scheduler, guards and light curve. `weather:thunder` is published with the light; `AudioProvider` plays the existing synthesized thunder 0.3–2 s later if theme music is playing. The ambience's own 16–29 s thunder timer was removed, because it ignored the toggle and guards.
- Checks, mates and results publish `next-chess:game-moment` (also from `GameResultCard`, so silent endings count). It blocks thunder for 8 s and cancels a pending rumble. A check that comes just *after* a rumble has begun cannot be foreseen.
- Wet-glass panels were built, then removed: glass belongs to P16. Primary buttons keep the lantern accent.

### P13 — Frost snow
- Snow: three size, speed and softness bands, a slow two-wave drift, and about 1 flake in 15 as a six-armed crystal. All sprites are drawn once on offscreen canvases; no raster files were added.
- `snow-drift.ts`: seeded, wind-skewed drift profiles shared by the footer art and the engine, so flakes settle and puff on the visible ridge.
- `components/themes/frost/FrostSnowdrift.tsx`: three drifts, a blue hollow, a lit ridge and 7 glints. Text sits on packed snow below the drift. Reduced motion, reduced effects and `/play` keep the drift with still glints.

### Checked in the browser
- Step plus draw cost, Verdant at 1280: mean 0.39 ms, p95 0.8 ms (budget 2 ms). The Frost cost was not measured: the preview pane stopped delivering animation frames during all three attempts.
- Frost in a live bot game: 0 lit pixels inside the board column over 12 frames.
- 20 live theme switches: no canvas, drift, backdrop or sky layer left behind.
- All four footers at 360, 768 and 1280: no overflow, no control under 44 px. Heights at 360: 190–240 px.
- Viewed: Verdant home, `/play`, `/history`, `/profile` and `/sign-in` at 360 and 1280; Frost home at 360, 768 and 1280, plus `/history` and a game at 1280.

### Honest self-critique
- Leaves are still vector art. The near ones are little more than dark soft shapes, and the serrated leaf looks cut out where the light is strongest.
- The lantern's paper glows evenly. Real paper would show the flame's position and uneven thickness.
- On phones the lantern sits behind the nav or card on `/play` and `/sign-in`, so only part of it shows.
- Frost's drifts read as clean paper layers more than powder. They have no grain, and glints on the brightest snow barely show.
- Splash crowns along Verdant's footer look slightly drawn when many land at once.
- Not tested: real phones, 4x CPU throttling, or thunder by ear.

---

## 2026-12-25 — P13+ Frost interactive snow and flowing fog (`integration/themes`)

### What changed
- **Snow:** pointer radius 140 px. `snowSwirl` turns flakes opposite ways on each side of the pointer's path, scaled by its speed; a resting pointer only pushes. `glintAlpha` adds a faint four-point sparkle near the pointer. Drag returns flakes to the wind, as before.
- **Fog:** `fog-field.ts` is a pure solver on a grid of at most 96x54: semi-Lagrangian advection, pressure projection for the curls, diffusion and dissipation. `fog-runner.ts` is woken by the weather engine's shared `ForceField`, runs its own 30 fps loop, and cancels it once the field is idle.
- **CPU rather than WebGL:** about 5,000 cells fit the budget easily, the maths can be tested without a GPU, and no extra WebGL context competes with the 3D hero.
- `FrostFog.tsx`: one wrapper caps breath and moving fog together at 0.35. Coarse pointers use scroll wind only. Reduced motion keeps a still gradient; low power and reduced effects render nothing. `/play` has no resting breath, 60% strength, and a mask over the board column.
- `useLowPower` is now shared by Verdant and Frost.

### Legibility
- The tint was darkened twice until page text passed. `fog-field.test.ts` checks every text colour found directly on Frost pages, including the 70%-opacity "coming soon" row, at the densest fog: all at least 4.5:1.

### Measured
- Solver plus paint in Node at the full 96x54 grid: mean 0.92 ms, p95 1.18 ms, max 2.4 ms (budget 3 ms).
- In the page, snow and fog callbacks together: mean 1.27 ms, p95 2.9 ms. The preview window was not in view, so a timer drove the loops; GPU compositing is not included.
- Fog fades out and its loop stops about 8 s after the pointer rests. 20 theme switches left no layer and no pending loop.

### Honest self-critique
- Fast sweeps leave a broad ribbon. Real curls only show with small, slow movements.
- On phones the fog is very faint, even after a hard scroll.
- The legibility limit keeps the fog dark, so it reads as mist in shadow rather than bright freezing fog.
- The 3D hero covers the page, so the landing's first screen has no fog.
- Not tested: real phones, or frame rate on a visible 60 Hz window.

---

## 2026-12-25 — P14 Solstice sky: cumulus clouds and gulls (`integration/themes`)

P9's `SolsticeBackdrop` was reverted in `1662cc3`, so this works in the current sky layer.

### Clouds
- `src/lib/themes/sky/cloud-field.ts` (pure): six seeded shapes. Heaps of puffs with a flat base, bent by layered noise, then packed domes at three sizes for the cauliflower lobes. Lit from surface slope plus short shadow steps.
- Each shape is stored as four alpha masks: body, light from the left, light from the right, underside. `cloud-sprites.ts` tints them for the sun phase, so nothing is regenerated when the sun moves. Whitish at sunrise, warm underlight at sunset, dim blue at night.
- Generated once per visit in idle slots of 12 ms. Clouds appear one by one; soft gradients stand in until then, or if canvas is missing. No raster files.
- Three parallax layers cross in 190, 290 and 420 s, by transform only.

### Hero
- The hero scene had no 3D clouds, and its WebGL canvas is transparent over a CSS sky. The same `SolsticeSky` layer now sits behind that canvas, so hero and inner pages match without billboards passing through the hero's tone mapping.

### Gulls
- `gull-flight.ts` (pure, tested): direction, altitude, speed, one to three birds, a 20–45 s gap counted from landing. Only one flight at a time.
- Wings are separate layers turning about the shoulder in 3D: up, edge-on, down, then a glide. The body bobs on each downstroke. The tint follows the sun cycle, and farther birds are paler, smaller and slower.
- A hidden tab pauses a flight and drops the waiting gap.

### Other
- Reduced motion, reduced effects and low power: still clouds, no birds.
- Old `.summer-cloud` pills removed from `summer.css`. `fx.ts`, `sun.ts`, `SunControl.tsx` and `layout.tsx` untouched.
- Two texts over open sky used the muted ink, which was already under 4.5:1 on blue sky: the hero lead and the `/play` lead. Both now use the main ink.
- `cloud-field.test.ts` checks the main ink against every sky and cloud colour at five sun times, and both night inks at night: all at least 4.5:1. The teal "Play." in the 56 px headline is large text and needs only 3:1.

### Checked in the browser
- `/history` at sunrise, midday, golden hour, sunset and night; the hero at morning and sunset; a bot game at sunset; hero and `/history` at 360 px. No long tasks (over 50 ms) while clouds were generated on `/history`.
- 20 theme switches: no sky or flight left behind; clouds return at once from the cache.

### Honest self-critique
- Clouds read as real cumulus at a glance. Up close they are a lit surface, not a volume: no light glows through the thin edges.
- All six share one family look, with a flat base and one to three towers. There is no cirrus and no torn, wind-blown cloud.
- They do not change shape as they drift.
- Near clouds are drawn up to 540 px wide from 420 px sprites, so they are slightly soft on high-density screens.
- Gulls are flat silhouettes with no wing-tip or belly shading, and all beat the same way.
- Not tested: real phones, or frame rate on a visible 60 Hz window.

---

## 2026-12-25 — P15 assist preset slider (`integration/themes`)

### Slider
- `ThemedRange.tsx` + `themed-range.css`: a real range input with a clear native thumb. A drawn knob follows it, because a native thumb cannot ease into place. Hit area 44 px, 220 ms ease-out, transforms only. Forced-colors mode falls back to the native parts.
- Materials: Hearth brass knob in walnut; Frost ice slab in a frosted groove; Verdant glass bead in a gauge tube filled with water; Solstice ceramic knob in a glazed teal track, plus a night version.
- Notch labels are pointer shortcuts, hidden from assistive technology and the tab order, since the slider already offers every notch.

### Presets
- `AssistPresetSlider.tsx` replaces the chips for Bot and Local on `/play`. Notches: Learner, Standard, Expert. Custom joins as a fourth when the rules match no preset, or when saved presets exist, and stays until Reset or a reload.
- Custom shows a stepper each for hints and undos: Off, 1 to 20, Unlimited. The knob stays on Custom while editing, even if the numbers happen to equal a preset.
- Saved presets are chips below the slider. Save preset and Reset work as before. vs Friend has no presets and is unchanged.
- Captions and `aria-valuetext` come from one function, `describeAssists`, which also says when board helpers are off.

### "Master" is now "Expert"
- Storage holds setting values, never the preset name, so nothing real needed converting. `normalizeBuiltinPresetId` still maps a stored "master" safely. A preset the player named "Master" keeps its name.
- One old assertion in `GameSetupScreen.test.tsx` said no button is called "Master". Renamed, it would clash with the bot strength "Expert", so it now expects exactly that one button.

### Checked in the browser
- Arrow keys, Home and End, a pointer drag, label clicks, a saved preset; all four themes plus Solstice night; Frost and Hearth at 360 px.

### Honest self-critique
- "Expert" now names both a preset and a bot strength on the same screen. The "Assists" title is what separates them.
- The fill grows towards Expert, which means less help, and is fullest on Custom, where it means nothing.
- Custom hints and undos can also be set in "Assists & Rules" below, so there are two controls for the same numbers.
- `GameSetupScreen` keeps its older slider with Custom first. No page uses it.
- Not tested: Firefox, Safari, a real phone or a screen reader.

---

## 2026-12-25 — P15 follow-up: one look for every slider (`integration/themes`)

- The four slider materials moved to `src/styles/range.css`, shared by `.themed-range` and `.clay-range`. The old amber `.clay-range` style and its Solstice-night override are gone.
- Now matching: hints and undos counts, online minutes and increment, the old setup screen, sound and music volume, and the replay scrubber. The volume sliders and the scrubber were unstyled browser sliders.
- The Solstice sun slider keeps its own look: its track shows the sky's colours and its knob is the sun.
- Only the notched Assists slider eases into place. Native thumbs cannot.
- Viewed: hints and undos in all four themes plus Solstice night, and the volume sliders on Hearth. Not viewed: online minutes and increment, and the replay scrubber, which need a sign-in or a saved match.

---

## 2026-12-25 — Theme forms, connected hero, Frost fixes (`integration/themes`)

### Hero, all themes
- The scene behind the hero is now one fixed layer for the whole landing. As the story ends, the camera rises over the board and squares it up while the playable board slides in over the same scene.
- New ice, wet-stone and walnut-study backgrounds. Board slabs have rounded edges, and knights are thicker.
- Lighter: shadows update every second frame, resolution drops when frames run slow, and drawing stops once the hero has gone.

### Frost
- New icicles: thin, uneven and tapering, hanging from a snow ledge. Ice cracks are straight fractures instead of loops.
- Snow falls across the full screen and flakes are smaller below the hero.
- Fog stays on screen, parts where the cursor moves and slowly closes again. This replaces the fog that only appeared from movement and faded.

### Solstice
- New sun and moon: corona, limb shading, craters. The old halo rings are gone. The footer has a shoreline.

### Forms, buttons, cards, footers
- `src/styles/materials.css` holds one set of button, field, card and ink colours per theme. `form-kit.tsx` and `ThemeCard` build every form from it: snow and icicles, wet leaves, palm and surf, brass and lamplight.
- Rebuilt: sign in, sign up, forgot and reset password, verify email, 404, error, guest join, Play console, profile, and the signed-out gates. Restyled: friends, rating chart, report form.
- Hearth inner pages now sit in the walnut study.

### Fixed on the way
- The landing board section was wider than a phone in Hearth, Frost and Verdant: twelve grid columns with 40 px gaps need 440 px.
- The Solstice sun button covered the search bar on phones.
- Black and white pieces were swapped on the landing board at Solstice night.

### Checked
- 677 tests, types, lint, theme and landing budgets. New button, field and card colour pairs are at least 4.5:1.
- In the browser: landing, `/play`, sign-in and 404 across the themes; several pages at 360 px; reduce effects on Frost. Profile and friends were viewed with made-up API data.

### Honest self-critique
- In-game panels, the analysis view and the saved-match list still use older hard-coded colours and some emoji.
- The palm behind Solstice cards is partly hidden by the nav on short screens.
- `materials.css` wins by specificity over older theme rules, so there are still two places that describe a button.
- Not tested: Firefox, Safari, a real phone, a real low-end device, a real signed-in account, or a production build.

## 2026-12-25 — Feedback round: sun path, smoother hero, real leaves, readable text (`integration/themes`)

### Changed
- Solstice: the sun and its light travel left to right, and board shadows fall away from it. At night the moon sits on the right and lights from there.
- Hero: one eased driver (`src/lib/scroll/smooth-story.ts`) moves the backdrop, the exit and the camera in all four themes. The bottom strip is gone from every hero.
- Verdant: rain falls to the footer and only lands there. Leaves are painted on a canvas (`src/lib/themes/verdant/`) and bend with gusts, rain and the cursor. Landing text has a soft shade behind it. On phones the lantern hangs below the copy.
- Frost: ice cracks are grown from a random seed on each visit (`src/lib/themes/frost/ice-cracks.ts`). Fog clears in an uneven band along the cursor's path. A resting cursor clears nothing.
- Hearth: panelled walls removed, plain lamplight instead (`HearthRoom.tsx`).
- Sliders: soft clay version for Hearth, Frost, Solstice and Solstice night. Verdant's is unchanged.

### Readable text
- Scanned text contrast on history, a saved match, profile, friends, Play, a bot game, sign-up and the landing page in all themes, plus Solstice night and sunset.
- Fixed: the puzzles note, night avatars, clocks, turn pills and selected filters, rating changes, badges, clock and graph labels, and small muted text at sunset. Pieces on the small boards have outlines.
- Result emoji on history are replaced by labels and icons.

### Tests changed on purpose
- `weather-core.test.ts`: a resting cursor no longer pushes snow.
- `summer-island-scene.test.ts`: the opening camera hold ends at 0.08 instead of 0.16, because the move is longer and gentler.
- `touches.test.tsx`, `verdant.test.tsx`, `verdant-foliage.test.ts`: follow the removed strip and the canvas leaves.

### Checked
- 694 tests, types, lint, theme and landing budgets.

### Honest self-critique
- The contrast scan cannot see canvas or WebGL backgrounds. Verdant's links over the lantern were found by eye, so similar spots may remain.
- Emoji remain in the local game, the draw offer and the mode badges.
- Not tested: Firefox, Safari, a real phone, a low-end device, a real signed-in account, or a production build. Smoothness was judged in a hidden browser pane, not measured on a display.

## 2026-12-25 — Clay everywhere, scroll melody, thunder, puzzles joined in (`integration/themes`)

### Changed
- Merged `main` (puzzles) and redesigned the puzzle pages. Puzzles are in the nav and on every landing page.
- One matte clay recipe in `src/styles/materials.css` for buttons, chips, badges, fields, cards and the Play, landing and nav controls. Streaks, rims and Frost's scratched card texture are gone.
- Full screen: the board has its own centred row, and "Check!" sits beside it. Before, the check row pushed the board down, and each turn moved it 1.6 px.
- Verdant: thunder every 16 to 44 s, the first after 8 to 15 s, with a faint far-off bolt and a rumble. Low-power devices get only the sound; reduced motion or effects turns it off.
- All music and the `tone` dependency are removed. Scrolling the hero plays a melody per theme, and controls have soft sounds from the same scale.
- CI jobs have time limits. The migration check once hung for six hours.

### Fixed in the merged puzzle code
- The solve time counted from 1970 on the first try.
- Looking at the solution was reviewed as a "clean solve".
- The saved difficulty made the server and browser draw different pages.
- The puzzle tables had no migration: added `drizzle/20261225144140_add_puzzles`.

### Removed as unused
- `GameSetupScreen`, `SunTile`, `Reveal`, `useRevealFallback`, `usePointerVars`, their tests, and old CSS rules.

### Tests changed on purpose
- `thunder.test.ts`: new gaps, a separate first gap, and a 0.28 light cap instead of 0.22.
- `prefs.test.ts`, `landing-content.test.ts`, `landing.test.tsx`: music settings, "coming soon" and the removed helpers are gone.

### Honest self-critique
- The sounds were checked by counting notes, not by ear.
- "Sun follows the game" in Solstice's sun menu does nothing: no board calls `useGameSunSync`.
- In-game panels still have some hard-coded amber and stone colours.
- The migration was not run against any database.
- Not tested: Firefox, Safari, a real phone or a real signed-in account.

## 2026-12-25 — Real lightning, puzzles inside Play, centred buttons (`integration/themes`)

### Changed
- Verdant lightning is a branching bolt on a full-screen canvas: a faint leader runs down, the strike flashes, then it glows out. Clouds light up above it. Near strikes are heard sooner, with a sharp crack.
- Bolts now show on every page without a board, the landing page and the Play menu included. Before, the text scrim hid them.
- Puzzles are the fourth tab of Play. `/puzzles` redirects there, `/puzzles/[id]` stays, and the nav link is gone.
- Puzzle settings: a sliding capsule in each theme's slider material (`ThemedSwitch`) and a notched difficulty slider (`ThemedRange`). The history filters use the same capsule.
- Scrolling the hero is silent. The melody code, its setting and its switches are removed.
- `.camp-btn` uses the body face. The display face sat 1.1 to 1.3 px too high. Play tab names are centred.
- Tailwind's amber follows the theme (`materials.css`). Move lists, the rules button, promotion tiles and the mobile sign-in use the clay kit.

### Fixed
- Picking a Play tab left the old `?mode=` in the address, so a reload jumped back.
- The puzzle filter offered labels such as "Short" and "Master" as themes to practise.

### Tests changed on purpose
- `modes.test.ts`, `play-hub.test.ts`, `PlayHub.test.tsx`: four real modes; the extra test mode is now "sandbox".
- `lightning.test.ts`: rewritten for the new bolt shape. `thunder.test.ts`: bolt light added.
- `prefs.test.ts`, `sfx.test.ts`: scroll sound cases removed with the feature. `scroll-melody.test.ts` and `SlidingTabGroup.test.tsx` went with their code.

### Honest self-critique
- The new thunder was not judged by ear.
- Signed-in pages (friends list, history, profile), promotion and online games were not opened.
- Not tested: Firefox, Safari or a real phone.

## 2026-12-25 — Rain slider, garden pond, theme tabs, coach fix (`integration/themes`)

### Changed
- Verdant has one rain slider (Drizzle, Light, Steady, Heavy, Storm) in the hero and the theme picker. It sets the rain, the wind in the leaves, the pond's current and how often it thunders. Drizzle and Light bring no thunder. Levels are in `src/lib/themes/weather/storm.ts`.
- Verdant's footer is a garden pond (`VerdantPond`, one WebGL shader in `src/lib/themes/verdant/pond-shader.ts`): dark drifting water that mirrors the lantern, rain rings, wet mossy stones, and the garden's own painted leaves on the banks. The cursor leaves rings. It holds one still picture with reduced motion or effects, on low-power devices, offscreen and on `/play`; without WebGL a CSS version shows. A first version drawn with flat SVG stones was rejected for not matching the painted garden.
- Lightning is distant again, behind the leaves, as before the full-screen bolt. The thunder sound went back with it.
- The active tab has its own look per theme (`src/styles/tabs.css`): honey clay, lake ice, a raindrop, a lagoon bubble.
- Hero text starts lower, clear of the floating nav. The lantern is about a fifth smaller.

### Fixed
- The coach asked signed-in players to sign in after a game, because the boards never gave the analysis their saved match. Bot, local and online games now do. An analysis that finishes before the match is saved is stored once both exist.
- The coach called every finished game a draw. It now gets the real result.

### Tests changed on purpose
- `thunder.test.ts`, `lightning.test.ts`: back to the earlier distant bolt, plus cases for the slider.
- `touches.test.tsx`: the old footer ripples are gone, so their case now covers the pond.

### Honest self-critique
- The coach fix is covered by tests, not by a real signed-in game.
- The sounds were not judged by ear. Not tested: Firefox, Safari or a real phone.

## 2026-12-25 — Frozen lake, motion pass, security pass (`integration/themes`)

### Changed
- Frost's footer is a frozen lake (`FrostLake`), replacing the snowdrift. It shares its runner with Verdant's pond (`src/lib/themes/ground/`).
- Both footers now also move on the `/play` setup screen. They hold still once a game is on the board.
- Motion (`src/styles/motion.css`): changing a Play tab glides the marker, fades the old panel out and eases the height; a new theme spreads from the card you picked; dialogs, toasts and the phone menu enter and leave; lists and the rating chart arrive in order. All of it stops with reduced motion.

### Security
- The content security policy is enforced in production; it only reported before. Added `Cross-Origin-Opener-Policy`; removed `X-Powered-By`.
- A password reset ends every existing session. Sign-in, sign-up and reset have their own rate limits. Names are cleaned and limited at sign-up; better-auth's own `/update-user` is closed, because it skipped the profile checks.
- The password-reset and email-check limits read the address Vercel sets, not one a visitor can fake. Away from Vercel all visitors share one limit there.
- Request bodies are cut off while being read (`readBodyCapped`), also for saved analysis, reports and Pusher sign-in.
- Rate limits added to room actions, invites per sender, puzzle progress and saved analysis. The puzzle coach has a daily limit and only accepts chess text.
- Ratings are locked while a finished game updates them, so two games ending together cannot lose a change.
- Redirects after sign-in and email verification use one check (`sanitizeNextPath`), which now also catches `/<tab>/host` and `/.//host`.

### Fixed
- The theme picker scrolled sideways in Verdant.
- "Sound" could not be read in the phone menu: light text on a light row.

### Tests changed on purpose
- `snow-drift.test.ts` went with the snowdrift; its wind case is now `snow-wind.test.ts`. `frost.test.tsx` covers the lake.

### Honest self-critique
- Sign-up was tested with an in-memory store, not the real database. The rating lock has no test.
- Limits live in memory, per server instance. The policy still allows inline scripts, which Next.js needs without nonces.
- Whether an email is registered can still be seen from the reset and sign-up forms.
- Not tested: Firefox, Safari, a real phone or a real signed-in account.

## 2026-12-25 — A snowfield on Frost's footer that you can play with (`integration/themes`)

### Changed
- Frost's footer is snow again, by request: a field of fresh powder with firs in mist behind it and a half-buried pawn and rook (`snowfield-shader.ts`). It replaces the frozen lake and the older flat drifts.
- Clicking the snow scatters it (`snow-spray.ts`) and leaves a dent that slowly fills in. Clicking a piece knocks its snow off.
- Falling flakes settle on the crests again. The shader and the weather engine read the same shapes (`snow-drift.ts`).
- `useFooterGround` can pass clicks on (`press`), never those meant for a link or button. Verdant's pond does not use it.
- `FrostLake`, its shader and the frosted leaf option are removed.
- Frost's hero board is a little larger and stands on a block of ice (`ice-block.ts`). The cracked ice ground around it is gone, by request, and so are `ice-cracks.ts` and its test.

### Fixed
- The friends migration ended with a stray `/`, so migrations failed on a new database.

### Tests changed on purpose
- `snow-drift.test.ts` is back. Its SVG path case now checks that the painted crests match where flakes land.
- `frost.test.tsx` covers the snow instead of the lake; `snow-wind.test.ts` moved back into `snow-drift.test.ts`.

## 2026-12-26 — Faster friend games (`integration/themes`)

### Found
- The deployed server ran in Washington while the database is in Singapore, so every query crossed the world.
- The deployed `NEXT_PUBLIC_PUSHER_KEY` is not a Pusher key. Pusher rejects it, so the live site polled for moves and never received friend invites. This is a Vercel setting, not code.

### Changed
- `vercel.json` runs the server in Singapore.
- Resigning, accepting a draw, checkmate and drawn positions show their result at once and save behind it. A timeout still waits for the server's clock. If saving fails, the result is taken back.
- `broadcast.ts`: replies no longer wait for Pusher.
- A poll can no longer undo a draw offer or answer that is still being sent.
- A friend invite says when the friend is not online, instead of always claiming it was sent.

### Also changed
- Coach: `openai/gpt-oss` models get room to think and must answer in an exact JSON shape. The prompt now lists the allowed moves and speaks to the player. A failed try offers "Explain my game" again, not "Regenerate".
- Problem reports go to every address in `DEVELOPER_EMAIL` (comma separated), one email each.

## 2026-12-26 — Smoother hero scroll, same picture (`integration/themes`)

The page's own code was nearly idle; built-in graphics (Intel UHD, 1080p at 125%) could not keep up with the hero.

- **Frame gate** (`src/lib/themes/frame-gate.ts`): a new 3D frame starts only once the last one is finished. Unfinished frames used to pile up and stall the whole page for 50 to 90 ms.
- **Chess set** (`piece-batches.ts`): pieces of one kind are drawn together (about 210 draws per frame, now 50), without triangles too small to see. Both 3D scenes share it.
- **Shadows**: updated every frame instead of every second one, which made frames alternate between fast and slow. The map is cropped to the board at the same detail, and the lowest slab, whose shadow nothing shows, casts none.
- **Shaders** are built before the first frame. The landing ring's used to be built mid-scroll, and the slow-device fallback rebuilt them all by dropping shadows; it now only lowers sharpness.
- **Frost**: the three growing icicles are separate pictures. Before, each scroll step redrew the whole 2,560 px eave and its shadow. The corner frost fades in 24 eased steps, and its masked layer is 200 px tall instead of full screen.
- **Hearth**: the flickering glow layer covers only the glow. **Solstice**: the dunes move in 2 px eased steps. The hero gradient repaints in 16 steps instead of 60.
- Tried and dropped: a second backdrop layer that crossfades (blending it every frame cost more than it saved), and letting two unfinished frames wait (the stalls came back).
- Tests: `piece-batches.test.ts` covers merging, moving one piece, outline simplification and the gate.
- Not tested: a real phone, Firefox, Safari. Frame rates vary with how warm the graphics chip is, so compare old and new side by side.

## 2026-12-29 — Security review fixes, lantern you can swing (`integration/themes`)

**Outside the code:** commit `92414b3` published a database password, `BETTER_AUTH_SECRET` and a Pusher secret on the public repository. They must be replaced; removing the commit is not enough.

### Games
- A timed game can no longer be declared abandoned; the clock decides. Before, a losing player could call it off while the opponent was thinking.
- A win on time needs the clock at zero (it was accepted 2.5 s early). If a browser claims too soon, the server says how long is left and the browser asks again.
- Time running out against a lone king is a draw. A stalemate or mate already on the board stands.
- A finish request is refused if a move changed the position meanwhile (not for resigning).
- The shortest clock is 1 minute on the server too.
- Reloading a timed game on Black's turn ran White's clock on screen. Fixed.

### Ratings and saved games
- **Changed rule:** friend duels without a clock are unrated, because a losing player could stop moving forever. Rated games also need a verified email on both sides and a move from each. The result card says why a game did not count.
- Replaying a solved puzzle no longer raises the rating or streak, for guests too. Two answers at once cannot overwrite each other.
- 200 bot and local games a day; past 2,000, new ones are saved without their moves.

### Accounts and email
- A password reset now works for unverified addresses and verifies them, so an owner can take back an address someone else signed up with. Confirming an address needs a sign-in to that account.
- "Forgot password" always gives the same reply. Sign-up still says when an address is taken, at most 15 checks an hour.
- Names in emails cannot become links. Room invites need a verified sender.

### Limits
- `shared-rate-limit.ts` counts in the new `rate_limits` table (migration `add_shared_rate_limits`), for the actions that guard accounts, send email or cost money. If the table is missing it falls back to counting in memory.
- The coach also limits tries, not only successful answers.

### Verdant lantern
- `lantern-swing.ts`: the cursor drags the lantern along and a click or tap makes it swing and flare. It stops running once it hangs still, and is off with reduced motion or effects and on low-power devices. It also answers on `/play`.

### Not done
- Inline scripts stay allowed in the CSP. Blocking them needs a nonce, which means no more prebuilt pages.

### Tests changed on purpose
- `forgot-password/route.test.ts` asserted the replies that revealed whether an account exists. It now asserts that they do not.

## 2026-12-30 — Bug reports, unreadable autofill, puzzle page (`integration/themes`)

- **Reports failing on the live site:** `main` read `DEVELOPER_EMAIL` as one address, so two separated by a comma counted as none. This branch already sends to several; it now also accepts semicolons, spaces, new lines and quotes, and logs when no address is valid.
- **Brevo IP blocking:** the account answers `401` to addresses it does not know, which stops every email, not only reports. `sendEmail` now logs which setting to change. The setting itself is in the Brevo account.
- **Report form:** an autofilled email was white on grey with a dark browser. Autofilled fields in cards and dialogs now keep the theme's text colour.
- **Puzzle page (after merging `main`):** Save works after a solve, a replay no longer claims a rating gain, no hint while the opponent replies, and the small buttons in focus mode are 44px.
- **Puzzle progress (issue 48):** a result that cannot be saved, or progress that cannot be loaded, now shows a message instead of failing silently. Guest results no longer depend on when React runs an update. A replay in the other mode no longer moves the solve between modes.
- **Focus mode on phones:** the info card sat on the board for five seconds after each move. While solving it now opens above the board, with only the feedback and hint. A hint asked for in focus mode showed no text; it does now, for ten seconds.
- **Dependencies:** pull requests 49, 50, 51 and 53 are merged into `main` (setup-node 7, better-auth 1.7.32, lucide-react, vite, jsdom 31, Node types 26). `minimatch` is 11.0.31, which closes the security alert. Left open: 52 (ESLint 10: three plugins used by `eslint-config-next` support only ESLint 9) and 54 (TypeScript 7: lint, build and Docker fail).

## 2026-12-30 — Theme dates (`integration/themes`)

- Hearth now has all of March, and Solstice runs from 1 April to 30 June (it was 1 March to 14 June, with Hearth from 15 June). Frost, Verdant, and Hearth in October and November stay as they were.
- **Tests changed on purpose:** `registry.test.ts` and `Festive.test.tsx` asserted the old dates.
