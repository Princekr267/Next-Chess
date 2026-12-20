# Hearth (`classic`) — Design Specification

## One-sentence metaphor
A private study late in the evening, lit solely by one warm brass desk lamp while the room deepens around the board as you scroll.

## Three signature moments
1. **The settling lamp pool (`P < 0.3`):** An oversized amber radial light layer positioned via `transform` and `opacity` (never animating gradient size) drifts gently toward fine pointers inside the hero while pieces settle onto the carved walnut board once with an ease-out motion.
2. **The brass clock dial (`0.3 ≤ P < 0.7`):** A wooden chess clock dial whose needle sweeps smoothly across five notches labelled from the real `DIFFICULTY_CONFIGS` presets (`Beginner` through `Expert`).
3. **Pass-and-play rotation, letterpress tiles & scorebook (`P ≥ 0.7` → post-stage):** The board rotates `180°` to demonstrate face-to-face play, six letterpress room-code tiles flip in (`rotateX`, staggered by `P`, labelled explicitly as an example code), and below the stage a ruled scorebook inks in Paul Morphy's 1858 Opera Game synced to a small board using precomputed FENs.

## Palette (6 named colours)
- **Walnut Night (`#23180f`):** Primary room canvas and deep evening background.
- **Carved Walnut (`#342416`):** Secondary desk surface, clock body, and elevated cards.
- **Oxblood Leather (`#4e221e`):** Primary tactile buttons, auth card binding, and sealed-letter accent.
- **Aged Brass (`#c89b48`):** Nav rim, clock dial ticks/needle, focus indicator, and engraved footer plate rules.
- **Lamp Amber (`#efd18e`):** Primary warm glow, active numerals, and readable dark-surface highlights.
- **Ruled Paper (`#ece0c8`):** Scorebook sheet and paper-slip toast surfaces (paired with `#23180f` ink for AA+ contrast).

## Typography pairing & justification
- **Display:** `Rubik` (600/700/800, `--font-display-base`, already loaded in `layout.tsx`) — grounded geometric warmth that echoes carved wood and brass plaques without sterile tech styling.
- **Body / Scorebook:** `Plus Jakarta Sans` (400/500/600/700, `--font-body`, already loaded in `layout.tsx`) — crisp legibility for prose, clock ticks, and game UI. *(No `Inter`, `Roboto`, `Arial`, or `system-ui` as display/body; font loading stays inside existing `layout.tsx` until unlocked.)*

## What Hearth refuses to do
- No cream/beige daylight default background — the study is dark walnut, lit by amber lamp light.
- No gradient-text headlines, purple/indigo/cyan glows, or glassmorphism backdrop blur.
- No equal 3-column icon-card grids or `hover:scale-*` bounces; `/modes` shapes each mode as its own physical object (clock face, wooden board, sealed letter).
- No invented ratings, testimonials, or unlabelled example codes.
- No motion over or near the active game board while playing — only a static edge lamp vignette and calm single-shot `.theme-moment-*` flares (`<= 700ms`, zero flashing).
