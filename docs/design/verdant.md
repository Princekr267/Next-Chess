# Verdant (id `monsoon`) — Design Specification

The display name is **Verdant**. The internal id stays `monsoon`, because saved preferences depend on it.

## One-sentence metaphor
A chessboard in a garden at dusk, framed by wet leaves and lit by one paper lantern while rain falls on dark stone.

## Signature moments
1. **Rain garden hero:** the 3D board stands between three depths of leaves, with the lantern hanging top right. No decorative lettering.
2. **Lantern light:** warm radial glows, three light shafts, lit leaf rims, and raindrops that brighten as they pass.
3. **Living weather:** rain falls in three depths on every page and lands on the pond in the footer. Near leaves bend from the pointer and dip when a drop lands. Thunder is rare, soft and optional.

## Palette (6 named colours)
| Name | Value | Role |
| :--- | :--- | :--- |
| **Dusk Slate** | `#1d363c` | Top of the backdrop: the last blue in the sky |
| **Deep Canopy** | `#0a1711` | Bottom of the backdrop, deepest shade |
| **Wet Leaf** | `#2f6b45` | Leaf bodies (lit side `#6a9f57`) |
| **Rain Mist** | `#c2d4c7` | Secondary text, rain, thin lines |
| **Lantern Brass** | `#c59b38` | Hairlines, focus, brand accent |
| **Lantern Glow** | `#efb058` | Primary actions only (ink `#2a1604`) |

## Typography
- **Display:** `Rubik` (600/700/800). **Body:** `Plus Jakarta Sans` (400–700).

## Motion limits
- Leaf sway ±1.5°, lantern sway ±1.6°, flicker at most 8%. Only transform and opacity animate.
- Near leaves: critically damped springs, at most 9° and 14 px.
- Thunder: 16 to 44 s apart (first after 8 to 15 s), at most 2 pulses, sky light up to 0.28 (0.08 on `/play`). A faint, far-off bolt glows behind the leaves, never in front of the page. These are the values for Steady rain; Heavy and Storm shorten the gap, Drizzle and Light have no thunder.

| Setting | Leaves and lantern | Rain | Thunder |
| :--- | :--- | :--- | :--- |
| Reduced motion | Still | Off | Off |
| Reduced effects | Still, no near leaves or shafts | Off | Off |
| Low-power device | Still, no near leaves or shafts | Off | Sound only |
| `/play` | Still | Calm, clear of the board | 0.08 peak |

## What Verdant refuses to do
- No text used as decoration, drawn lightning bolts, or animated blur.
- No glass surfaces here: those belong to P16.
- No card grids, neon glows, gradient text or bounce easing.
