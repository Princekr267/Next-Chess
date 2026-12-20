# Monsoon (`monsoon`) — Design Specification

## One-sentence metaphor
A calm deep-pine courtyard chessboard resting above a dark rain puddle lit by one warm brass streetlamp while diagonal rain falls through a subtle full-bleed `MONSOON` watermark.

## Three signature moments
1. **3D Rain Courtyard (`310vh` sticky stage):** Sculpted 32-piece Staunton board above a custom GLSL `puddle` shader (expanding concentric raindrop ripples) with falling diagonal rain streaks, Sicilian Defense opening (`1. e4 c5 2. Nf3 d6 3. d4 cxd4`), and an unboxed full-bleed `MONSOON` watermark behind the board.
2. **Playable Pine Board Handoff (`#monsoon-board`):** Open band directly beneath the 3D stage (never overlaid on WebGL) hosting `LandingBoard` with lazy `chess.js` + `StockfishEngine`.
3. **Open Weather & Feature Index:** Clean hairline index (`From drizzle to clearing`) linking live routes (`Stockfish bots`, `Private duels`, `Replay & analysis`) plus disabled `Tactical puzzles · Coming soon`.

## Palette (5 named colours)
- **Rain Night (`#0b1610`):** Deep wet-forest backdrop.
- **Wet Pine (`#182b20`):** Board squares and calm dark slate tones.
- **Sage Mist (`#c2d4c7`):** Secondary prose and metadata.
- **Streetlamp Brass (`#c59b38`):** Structural hairlines, board inlay, and warm lamp accent.
- **Puddle Gold (`#e0b95e`):** Primary CTA fill and warm puddle ripple reflections.

## Typography pairing & justification
- **Display:** `Rubik` (600/700/800, `--font-display-base`, loaded in `layout.tsx`).
- **Body:** `Plus Jakarta Sans` (400/500/600/700, `--font-body`, loaded in `layout.tsx`).

## What Monsoon refuses to do
- No boxed wordmarks, animated SVG displacement filters, or heavy `backdrop-blur` slabs.
- No SaaS card grids, neon cyan/purple glows, gradient text, or `hover:scale-*` bounces.
- No invented stats or motion over the active `/play` board.
