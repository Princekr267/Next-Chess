## Summary
<!-- What does this PR change and why? Link any related issue. -->

## Checklist
- [ ] `npm run check` (`lint`, `typecheck`, `test`) and `npm run build` pass locally
- [ ] UI changes include before/after screenshots on **mobile** and **desktop** viewports
- [ ] Migration rules followed (rebased on latest `main`, migration generated after rebase, no edits to previously merged migrations, never ran `drizzle-kit push` against shared/prod DB)
- [ ] No secrets or private env vars committed or exposed via `NEXT_PUBLIC_*`
- [ ] Claymorphism UI rules followed (clay CSS tokens, hue-tinted shadows only, `>= 44px` tap targets, mobile-first responsiveness, `prefers-reduced-motion` honoured, no unapproved npm dependencies)
