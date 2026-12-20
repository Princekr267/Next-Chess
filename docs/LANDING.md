# Landing Architecture (`next-chess`)

Per-theme scroll-driven landing experiences backed by a shared, framework-light foundation. All 4 live themes (`classic` Hearth, `frost` Frost, `summer` Solstice, `monsoon` Monsoon) lazy-load their own JS and CSS chunk through `src/components/themes/landing/registry.ts`.

## Architecture

- **`src/components/themes/landing/registry.ts`** — Typed map (`Record<ThemeId, LandingRegistryEntry>`) using `next/dynamic` so inactive themes ship zero landing CSS/JS and Three.js loads only on Solstice.
- **`src/components/themes/HomeSeasonView.tsx`** — Before hydration, renders all 4 short SSR headlines from `src/lib/landing-content.ts` with CSS `[data-theme]` visibility switching (`src/lib/scroll/primitives.css`) to prevent reload FOUC.
- **`src/lib/landing-content.ts`** — Single typed feature catalogue derived from real app routes and `DIFFICULTY_CONFIGS` (no invented Elo or metrics; unbuilt features render disabled with `"Coming soon"`).
- **`src/lib/landing-board.ts` & `src/components/themes/landing/shared/LandingBoard.tsx`** — Pure HTML/CSS 8×8 SSR snapshot at fixed `aspect-square` (zero CLS), upgrading lazily to `chess.js` + `StockfishEngine` on first intent (hover, focus, touch, click). Fully keyboard-playable with Reset generation guard.

## Scroll Primitives (`src/lib/scroll/` & `shared/`)

- **`math.ts`** — Pure `clamp01`, `lerp`, `segmentProgress`, `chapterIndex(P)` (`<0.3` → 0, `<0.7` → 1, else 2), and `interpolateKeyframes`.
- **`StoryStage.tsx`** — Sticky scroll track (`<= 400vh` desktop, auto/shorter on mobile) with one passive `scroll`/`resize` listener coalesced in `requestAnimationFrame` writing `--story-p` (0..1) and `data-chapter` to the DOM, plus a visible skip button. Static under reduced motion / `reduceEffects`.
- **`Chapter.tsx`, `Reveal.tsx`, `ParallaxLayer.tsx`, `DrawLine.tsx`, `FanCards.tsx`, `ChapterRail.tsx`** — Native CSS scroll-driven animations gated behind `@supports ((animation-timeline: view()) and (animation-range: entry))` and `@supports ((animation-timeline: scroll()) and (animation-range: 0% 100%))`, with `IntersectionObserver` one-shot `data-revealed` fallback (`useRevealFallback.ts`). Zero `scroll-timeline-polyfill`.
- **`usePointerVars.ts`** — One passive rAF-coalesced `pointermove` listener attached only while visible (`IntersectionObserver`), disabled for `pointer: coarse`, `prefers-reduced-motion`, `data-reduce-motion`, and `data-reduce-effects`.

## Budgets & Verification

Run `node scripts/check-landing-budgets.mjs` (separate from untouched `scripts/check-theme-budgets.mjs`):
- Cap: `<= 6.0 KB gz` per theme landing CSS file.
- Every theme honors `prefers-reduced-motion: reduce`, `:root[data-reduce-motion="true"]`, and `:root[data-reduce-effects="true"]`.

## Adding a Theme Landing (<10 min)

1. Create `src/components/themes/landing/<id>/<id>.css` (`<= 6 KB gz`) and `<Id>Landing.tsx`.
2. Add the lazy `next/dynamic` entry to `src/components/themes/landing/registry.ts`.
3. Add SSR headline copy to `LANDING_THEME_HEADLINES` in `src/lib/landing-content.ts`.
4. Add the CSS path to `scripts/check-landing-budgets.mjs` and run `node scripts/check-landing-budgets.mjs; npm run check`.

## Manual QA Checklist

- Check `360px`, `768px`, `1280px`, `1920px` for horizontal overflow.
- Confirm hero `LandingBoard` accepts keyboard moves (Tab + Enter/Space) and Reset cancels pending bot moves.
- Enable **Reduce motion** in the footer and confirm complete static content with no parallax or pointer drift.
- Reload with each saved theme and verify zero theme headline flash.
