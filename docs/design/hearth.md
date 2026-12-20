# Hearth (`classic`) — Design Specification

## One-sentence metaphor
A private evening study lit by one warm brass lamp over a sculpted walnut chessboard, handing off directly onto an open desk board and a ruled scorebook.

## Three signature moments
1. **3D Walnut Study (`310vh` sticky stage):** Sculpted 32-piece Staunton board in walnut and brass over a custom GLSL `desk` shader (wood grain + amber lamp pool) with drifting dust motes and Morphy's Opera Game opening moves (`1. e4 e5 2. Nf3 d6 3. d4 Bg4`).
2. **Playable Desk Handoff (`#hearth-board`):** Directly beneath the 3D stage (never overlaid on WebGL), the instant HTML/CSS `LandingBoard` upgrades lazily to `chess.js` + `StockfishEngine` on first intent.
3. **Open Opera Game Scorebook (`#hearth-scorebook`):** Borderless ruled paper sheet (`#ece0c8` / `#23180f` ink) synced with a compact board showing Morphy's 1858 Opera Game using verified precomputed FENs (no engine).

## Palette (6 named colours)
- **Walnut Night (`#23180f`):** Primary study canvas.
- **Carved Walnut (`#342416`):** Board plinth and desk tones.
- **Oxblood Leather (`#4e221e`):** Secondary buttons and auth card binding.
- **Aged Brass (`#c89b48`):** Nav rim, board inlay, focus ring, and engraved footer plate rules.
- **Lamp Amber (`#efd18e`):** Hero headline accent, key light highlight, and warm rims.
- **Ruled Paper (`#ece0c8`):** Scorebook sheet and paper-slip toast surfaces.

## Typography pairing & justification
- **Display:** `Rubik` (600/700/800, `--font-display-base`, loaded in `layout.tsx`).
- **Body:** `Plus Jakarta Sans` (400/500/600/700, `--font-body`, loaded in `layout.tsx`).

## What Hearth refuses to do
- No cream/beige daylight default background, gradient text, purple/cyan glows, or `backdrop-blur` glassmorphism.
- No SaaS card grids or boxes wrapping the hero or feature index.
- No invented stats, unlabelled example data, or motion over the active `/play` board.
