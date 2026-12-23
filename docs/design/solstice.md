# Solstice (`summer`) — Design Specification

## One-sentence metaphor
A sunlit coastal terrace where a sculpted Staunton board orbits over a reflecting pool from morning into golden hour, handing off directly onto a playable ceramic ledge below.

## Three signature moments
1. **3D Sunlit Board Orbit (Chapter 0, `330vh`):** Lazy-loaded Three.js island (`SummerIslandCanvas.tsx` + `summer-island-scene.ts`) orbiting smoothly via `useScrollStory` (one passive scroll `rAF` loop writing `--sh-g0..3` and `--sh-p`), tied to `sun.ts`'s `--sun-glaze-*` variables with zero `filter: blur()` transitions.
2. **Playable Ceramic Handoff (Chapter 1, `#summer-board`):** Directly beneath the island (never overlaid on WebGL), a cream ceramic ledge holds `LandingBoard` with directional sun shadow driven by `--sun-shadow-*`.
3. **Asymmetric Coastal Cards (Chapter 2, `#summer-features`):** `7 / 5 / 12` layout filtered by the hero search pill showcasing real routes (`Calibrated AI Bots`, `Online Friend Duels`, `Pass & Play`) plus an honest note for upcoming tactical puzzles.

## Palette (5 named colours)
- **Pool Teal (`#0f4c5c`):** Primary ink, action buttons, and footer surface.
- **Lagoon Sea (`#14bcc8`):** Sky accent and dark ceramic board squares.
- **Warm Sand (`#f8e8c9`):** Page canvas and sunlit ledge backdrop.
- **Glaze Cream (`#fffcf5`):** Card surfaces, search pill, and high-contrast highlights.
- **Coral Action (`#ff6f5e`):** Restrained focal accent for primary CTAs and target rings.

## Typography pairing & justification
- **Display:** `Outfit` (300/400/600/700, `--font-summer-display`, loaded in `layout.tsx`).
- **Body:** `Plus Jakarta Sans` (400/500/600/700, `--font-body`, loaded in `layout.tsx`).

## What Solstice refuses to do
- No Three.js bundle loaded on non-Solstice themes.
- No interactive HTML overlaid on top of the WebGL canvas.
- No `filter: blur()` transitions or unbudgeted edits to `src/styles/themes/summer.css`, `fx.ts`, `sun.ts`, or `SunControl.tsx` (`summer` JS budget sits at `7.91 / 8.0 KB gz`).
- No invented player counts, testimonials, or motion over the active `/play` board.
