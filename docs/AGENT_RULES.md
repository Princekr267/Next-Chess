# Agent Rules (`next-chess`)

Permanent working rules for every AI agent editing this repository.

## Stack & Shell
- **Stack:** Next.js `16.5` (App Router), React `19`, strict TypeScript (no `any`), Tailwind CSS `4`, Vitest.
- **Shell:** Windows PowerShell 5.1 — use `;`, never `&&` or `||`. Check `$LASTEXITCODE` when chaining commands.

## Mandatory Verification Before Every Commit
- `node scripts/check-landing-budgets.mjs; npm run check` must pass before every commit.

## Project Guardrails
- Never edit `scripts/check-theme-budgets.mjs` or weaken existing tests.
- No hex color literals in `src/components/**` (use CSS variables).
- No theme branching outside `src/components/themes/` and `src/lib/themes/` (enforced by `structure-parity.test.ts`).
- Always use `OVERLAY_Z_CLASSES` for overlays (`OverlayPortal.test.tsx`).
- Do not edit `src/app/layout.tsx` without explicitly asking the user first.
- **Solstice (`summer`) JS budget is `7.91 / 8.0 KB gzip`:** `sun.ts`, `SunControl.tsx`, and `fx.ts` are in the measured list — change them only when the task explicitly allows.

## Theme Roster (display name → internal id)
- **Hearth** → `classic`, **Frost** → `frost`, **Solstice** → `summer`, **Verdant** → `monsoon`.
- Use display names in UI, copy and docs. Never rename the ids: saved preferences depend on them.

## Accessibility & Motion
- Honor `prefers-reduced-motion`, `MotionProvider` (`data-reduce-motion`), and `data-reduce-effects`.
- Every new visual effect needs a reduced-motion variant **AND** a low-power variant (off or simplified).

## Anti-Slop Rules
- No gradient text, no purple palettes, no identical card rows, no cards-in-cards, no bounce easing, no emoji icons, and no invented stats.
- Claymorphism applies to **controls and objects**: tabs, segmented selectors, toggles, sliders, buttons, dials, tokens, and tiles are tactile raised clay with pressed/inset states and hue-tinted soft shadows. Form areas are inset wells. One raised "console" surface per screen is allowed; no card grids, no cards inside cards, no flat hairline-list forms.
- Keep one primary accent colour per theme.

## Working Style
- Ask **ONE** precise question when truly ambiguous; otherwise state the assumption in one line and continue.
