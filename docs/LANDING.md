# Landing Architecture (`next-chess`)

All 4 live themes (`classic` Hearth, `frost` Frost, `summer` Solstice, `monsoon` Verdant) render full-bleed, box-free **3D spatial Staunton chessboard worlds** backed by lazy `next/dynamic` imports and zero-FOUC SSR headline switching.

## Architecture

- **`src/components/themes/landing/registry.tsx`** — Typed map (`Record<ThemeId, LandingRegistryEntry>`) using `next/dynamic` so inactive themes ship zero landing JS/CSS.
- **`src/components/themes/HomeSeasonView.tsx`** — Before hydration, renders all 4 short SSR headlines from `src/lib/landing-content.ts` with CSS `[data-theme]` visibility (`src/lib/scroll/primitives.css`) to prevent reload FOUC.
- **`src/lib/landing-content.ts`** — Single typed feature catalogue derived from real app routes and `DIFFICULTY_CONFIGS` (`Beginner` / `Easy` show honest `Skill / depth`, never `~undefined`).
- **`src/components/themes/landing/shared/LandingBoard.tsx` & `src/lib/landing-board.ts`** — Pure HTML/CSS 8×8 SSR snapshot (`aspect-square`, zero CLS), solid ivory white pieces + warm-rimmed dark pieces, upgrading lazily to `chess.js` + `StockfishEngine` on first intent. Keyboard-playable with Reset timer/generation guard.

## 3D Spatial Chess Worlds

- **Solstice (`summer`):** Dedicated `src/components/season/summer/{SummerHomeExperience,SummerHero,SummerIslandCanvas,SummerCards,useScrollStory,config}.ts/tsx` + `src/lib/themes/summer-island-scene.ts`. Keeps its untouched core 3D orbit (`330vh`), handing off directly onto `#summer-board` (`LandingBoard`).
- **Hearth, Frost, Verdant:** Share the parameterized Three.js engine so geometry is never duplicated:
  - `src/lib/themes/spatial-chess-presets.ts` — colors, camera choreography, GLSL surface mode (`desk` / `ice` / `puddle`), particle mode (`dust` / `snow` / `rain`), legal scripted opening moves (`chess.js`-verified), and chapter copy.
  - `src/lib/themes/spatial-chess-scene.ts` — sculpted 32-piece Lathe/Extrude Staunton set, custom GLSL shaders, atmosphere particles, landing ripple rings, `PCFShadowMap`, and full `dispose()`.
  - `src/lib/scroll/smooth-story.ts` — one eased driver for the backdrop, hero exit and camera, shared with Solstice.
  - `src/components/themes/landing/shared/SpatialChessHero.tsx` + `spatial-hero.css` — `310vh` sticky WebGL stage, `requestIdleCallback` defer, `IntersectionObserver` + `document.hidden` pause, WebGL context-loss SVG fallback, `inert` on inactive chapter controls, `scroll-margin-top: 5.5rem` on `.spatial-board-band`, and reduced-motion static support.

## Budgets & Verification

Run `node scripts/check-landing-budgets.mjs; npm run check` before every commit:
- Landing CSS cap: `<= 6.0 KB gz` per file (`scripts/check-landing-budgets.mjs`).
- Existing theme budgets (`scripts/check-theme-budgets.mjs`, untouched) remain strictly enforced.
- All 3D worlds and sub-pages honor `prefers-reduced-motion: reduce`, `:root[data-reduce-motion="true"]`, and `:root[data-reduce-effects="true"]`.

## Adding a Theme Landing

1. Add a preset to `src/lib/themes/spatial-chess-presets.ts` (colors, camera, surface shader, weather, legal opening, chapters).
2. Create `src/components/themes/landing/<id>/<Id>Landing.tsx` and `<id>.css` using `SpatialChessHero` + `LandingBoard`.
3. Register it in `src/components/themes/landing/registry.tsx` and add headline copy in `src/lib/landing-content.ts`.
4. Track its CSS file in `scripts/check-landing-budgets.mjs` and write `docs/design/<id>.md`.
