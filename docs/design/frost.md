# Frost (`frost`) — Design Specification

## One-sentence metaphor
A quiet winter window seen from inside a warm slate room: scroll clears the frost from the glass to reveal the board, the engine scale, and the night beyond.

## Three signature moments
1. **The clearing pane (`P < 0.30`):** A translucent frosted veil lifts smoothly (`opacity` only, zero blur animation) as you scroll and clears gently around fine pointers inside the hero, framing the playable `LandingBoard` on a solid slate window sill.
2. **The etched frost gauge (`0.30 ≤ P < 0.70`):** A crisp horizontal ice thermometer fills smoothly with `P` across the five real `DIFFICULTY_CONFIGS` bot tiers (`Beginner` through `Expert`), reading straight from `LANDING_BOT_TIERS`.
3. **Frost-etched formats & example room code (`P ≥ 0.70` → post-stage):** Private room invitation tiles settle cleanly into view (labelled explicitly as an example code), followed by an asymmetric modes spread and real feature ledger powered by `LANDING_FEATURES` (including the disabled `"Coming soon"` tactical puzzles entry).

## Palette (5 named colours)
- **Window Night (`#0f1820`):** Deep slate room backdrop behind the glass pane.
- **Cold Slate (`#1e2b36`):** Elevated window frames, sill, and panel surfaces.
- **Steel Ice (`#4c829e`):** Structural accent, gauge fill, and primary focus hue.
- **Rime Mist (`#dce8f0`):** Crisp primary button fill, etched numerals, and borders.
- **Sill Amber (`#f5e4b0`):** One restrained warm highlight echoing an indoor lamp reflected on the window sash.

## Typography pairing & justification
- **Display:** `Space Grotesk` (600/700, `--font-frost-display`, already loaded in `layout.tsx`) — crisp geometric corners echo cut ice and architectural window mullions without cold sterility.
- **Body:** `Plus Jakarta Sans` (400/500/600/700, `--font-body`, already loaded in `layout.tsx`) — clean readability on dark slate backgrounds. *(No `Inter`, `Roboto`, `Arial`, or `system-ui` as display/body; `layout.tsx` remains untouched.)*

## What Frost refuses to do
- No neon cyan-on-dark glow, purple/indigo washes, or animated `filter: blur()`.
- No heavy `backdrop-blur` glassmorphism over text.
- No identical 3-column feature card grids or `hover:scale-*` transitions.
- No invented user counts, Elo values for `Beginner`/`Easy`, or unlabelled example room codes.
- No motion over or near the chessboard while playing.
