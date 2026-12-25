# Frost (`frost`) — Design Specification

## One-sentence metaphor
Looking through a crisp winter window onto a sculpted slate-and-alabaster chessboard on a block of ice as snow falls into warm indoor amber light.

## Three signature moments
1. **3D Winter Window (`310vh` sticky stage):** Sculpted 32-piece Staunton board on a snow-dusted block of ice (`src/lib/themes/frost/ice-block.ts`), with no ground around it, with falling snow particles and the Ruy Lopez opening (`1. e4 e5 2. Nf3 Nc6 3. Bb5 a6`).
2. **Playable Ice Board Handoff (`#frost-board`):** Open band directly beneath the 3D stage (never overlaid on WebGL) hosting `LandingBoard` with lazy `chess.js` + `StockfishEngine`.
3. **Sample Evaluation Crack (`#frost-analysis`):** Borderless SVG evaluation trace of a precomputed sample game with diamond swing markers (`>= 1.5` pawns) and an open hairline feature index.

## Palette (5 named colours)
- **Window Night (`#0f1820`):** Deep slate backdrop.
- **Cold Slate (`#1e2b36`):** Pedestal, frames, and nav/panel surfaces.
- **Steel Ice (`#4c829e`):** Structural accent and focus hue.
- **Rime Mist (`#dce8f0`):** Crisp highlights, evaluation crack line, and etched borders.
- **Warm Lamp (`#f5e4b0`):** Indoor amber rim highlight, diamond swing markers, and hover warmth.

## Typography pairing & justification
- **Display:** `Space Grotesk` (600/700, `--font-frost-display`, loaded in `layout.tsx`).
- **Body:** `Plus Jakarta Sans` (400/500/600/700, `--font-body`, loaded in `layout.tsx`).

## What Frost refuses to do
- No `backdrop-filter` blur panels, neon-cyan glows, or purple washes.
- No new raster files or inline SVG data URIs (asset budget stays at `33.54 / 40.0 KB`).
- No SaaS card grids, card tilt, invented Elo for `Beginner`/`Easy`, or motion over the active `/play` board.

## Footer
A snowfield at the edge of a wood (`FrostSnowdrift`, shader in `src/lib/themes/frost/snowfield-shader.ts`): fresh lumpy powder under a low moon, snow-laden firs fading into mist, dry grass, and a pawn and a rook left out in it with snow on their heads.

- **Click:** snow scatters (`snow-spray.ts`) and leaves a dent that fills in after about 20 seconds. Clicking a piece knocks the snow off its head; it gathers again. A quick sweep of the cursor kicks up a little powder. Links and buttons keep their own clicks.
- **Still:** none of this runs with reduced motion or effects, on low-power devices, or during a game.
- The crest lines live in `src/lib/themes/weather/snow-drift.ts`, which the shader and the falling snow both read, so flakes settle on the snow you see.
- Tried and dropped: a frozen lake; stacked smooth drifts (they looked like paper waves); warm window light on the snow (it looked like yellow snow).
