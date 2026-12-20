# Frost (`frost`) — Design Specification

## One-sentence metaphor
Standing inside a warm room looking out through a frosted winter window: cold slate outside, one warm amber light where the board sits, and frost texture (never blurred glass) clearing with scroll.

## Three signature moments
1. **Staggered pane clearing (`P < 0.30`):** Four pre-masked frost corner and edge layers fade and drift out of the way in staggered order as `P` advances, backed by three sparse snow-speck depth layers moving at distinct `transform` speeds to reveal the playable `LandingBoard` sitting in the one warm clear spot.
2. **Ice-thickness ladder & hairline crack (`0.30 ≤ P < 0.70`):** Five stacked ice layers—one per real `DIFFICULTY_CONFIGS` preset, growing thicker from `Beginner` to `Expert`—with a hairline SVG crack (`stroke-dashoffset`) propagating downward and stopping at the active tier.
3. **Joined window panes & sample evaluation crack (`P ≥ 0.70` → post-stage):** Two panes (**Host** and **Guest**) connect via a drawing frost vein that flips on a warm amber lamp inside the second pane (`"Joined"`), followed by a precomputed sample-game Stockfish evaluation line drawn like a growing frost crack with diamond marks on large swings.

## Palette (5 named colours)
- **Window Night (`#0f1820`):** Cold exterior slate backdrop.
- **Cold Slate (`#1e2b36`):** Window frames, sill, and ice-pane surfaces.
- **Steel Ice (`#4c829e`):** Structural accent, ice layers, and focus hue.
- **Rime Mist (`#dce8f0`):** Etched hairline cracks, numerals, and crisp borders.
- **Warm Lamp (`#f5e4b0`):** Indoor amber glow behind the board, joined guest pane, and button label warmth.

## Typography pairing & justification
- **Display:** `Space Grotesk` (600/700, `--font-frost-display`, already loaded in `layout.tsx`) — crisp geometric facets match etched ice cracks and architectural mullions.
- **Body:** `Plus Jakarta Sans` (400/500/600/700, `--font-body`, already loaded in `layout.tsx`) — high-legibility dark-slate prose. *(No `Inter`, `Roboto`, `Arial`, or `system-ui` as display/body; `layout.tsx` remains untouched.)*

## What Frost refuses to do
- No `backdrop-filter` blur panels, neon-cyan glow, or purple/indigo washes.
- No new raster files or inline SVG data URIs (asset budget stays at `33.54 / 40.0 KB`).
- No identical 3-column feature grids, card tilt, or `hover:scale-*` transitions.
- No invented user metrics, Elo values for `Beginner`/`Easy`, or runtime engine in the sample evaluation chart.
- No motion over or near the chessboard while playing.
