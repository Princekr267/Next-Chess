import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";
import { THEME_REGISTRY } from "./registry";
import { NIGHT_CYCLE_PALETTE, sampleSunCycle } from "./sun-cycle";

const css = fs.readFileSync(
  path.join(process.cwd(), "src/components/themes/footer-ground.css"),
  "utf8",
);

/** Reads the `--ft-*` tokens from one rule, so the test checks shipped values. */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) throw new Error(`Missing rule: ${selector}`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/--ft-([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
  );
}

const hearth = tokens(":root");
const summer = { ...hearth, ...tokens(':root[data-theme="summer"]') };
const night = { ...summer, ...tokens(':root[data-theme="summer"][data-sun-night="true"]') };

const surfaces: Array<[string, Record<string, string>]> = [
  ["Hearth", hearth],
  ["Frost", { ...hearth, ...tokens(':root[data-theme="frost"]'), page: THEME_REGISTRY.frost.palette.bg }],
  ["Verdant", { ...hearth, ...tokens(':root[data-theme="monsoon"]') }],
  ...Array.from({ length: 21 }, (_, i): [string, Record<string, string>] => {
    const p = sampleSunCycle(i / 20);
    return [
      `Solstice t=${i / 20}`,
      { ...summer, "ground-top": p.duneTop, "ground-bottom": p.duneBottom },
    ];
  }),
  [
    "Solstice night",
    {
      ...night,
      "ground-top": NIGHT_CYCLE_PALETTE.duneTop,
      "ground-bottom": NIGHT_CYCLE_PALETTE.duneBottom,
    },
  ],
];

describe("footer ground contrast", () => {
  it.each(surfaces)("%s keeps text >= 4.5 and UI edges >= 3 on its ground", (_name, t) => {
    for (const ground of [t["ground-top"], t["ground-bottom"]]) {
      expect(contrastRatio(t.ink, ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.muted, ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.line, ground)).toBeGreaterThanOrEqual(3);
      // The top edge has to separate the ground from one of its two neighbours.
      const edge = Math.max(
        contrastRatio(t.edge, ground),
        t.page ? contrastRatio(t.edge, t.page) : 0,
      );
      expect(edge).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(t.focus, ground)).toBeGreaterThanOrEqual(3);
    }
    expect(contrastRatio(t.ink, t.control)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(t.icon, t.control)).toBeGreaterThanOrEqual(3);
  });

  it("keeps the engraved Hearth plate legible across its brass gradient", () => {
    for (const brass of [hearth["plate-top"], hearth["plate-bottom"]]) {
      expect(contrastRatio(hearth["plate-ink"], brass)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(hearth["plate-muted"], brass)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
