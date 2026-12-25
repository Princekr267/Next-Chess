import { describe, expect, it } from "vitest";
import { createIcicleFringe } from "./icicles";

const OPTIONS = { width: 1200, seed: 7, ledge: 16, maxLength: 100 } as const;

describe("createIcicleFringe", () => {
  it("is repeatable, finite and varied", () => {
    const a = createIcicleFringe(OPTIONS);
    expect(createIcicleFringe(OPTIONS)).toEqual(a);
    expect(a.icicles.length).toBeGreaterThan(20);
    const lengths = a.icicles.map((i) => i.length);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(100);
    expect(Math.max(...lengths) / Math.min(...lengths)).toBeGreaterThan(3);
    for (const { body, shine } of a.icicles) expect(body + shine).not.toMatch(/NaN|Infinity/);
    expect(a.ledge).not.toMatch(/NaN|Infinity/);
  });

  it("keeps ice short in the calm stretch", () => {
    const { icicles } = createIcicleFringe({ ...OPTIONS, calm: [600, 200] });
    const inside = icicles.filter((i) => Math.abs(i.x - 600) < 200);
    expect(inside.length).toBeGreaterThan(0);
    for (const i of inside) expect(i.length).toBeLessThan(48);
  });
});
