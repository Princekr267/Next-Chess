import fs from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FOLIAGE } from "@/lib/themes/verdant/foliage-layout";
import { getWeatherCompanions } from "@/lib/themes/weather/weather-companions";
import VerdantBackdrop from "./VerdantBackdrop";
import { VerdantFoliage } from "./VerdantFoliage";

let mockPathname = "/history";
Object.defineProperty(navigator, "hardwareConcurrency", { value: 12, configurable: true });
vi.mock("next/navigation", () => ({ usePathname: () => mockPathname }));

describe("Verdant scene", () => {
  beforeEach(() => {
    // Enough of a 2D context to run the scene without painting it.
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {}, setTransform() {}, clearRect() {}, drawImage() {},
    } as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it("frames the page at three depths and leaves the middle clear for text", () => {
    for (const depth of ["far", "mid", "near"]) {
      expect(FOLIAGE.filter((leaf) => leaf.depth === depth).length).toBeGreaterThan(2);
    }
    for (const leaf of FOLIAGE) {
      const atEdge = leaf.x < 6 || leaf.x > 94 || leaf.y < 0;
      expect(atEdge).toBe(true);
    }
    // The springs that answer the cursor are capped.
    expect(FOLIAGE.filter((leaf) => leaf.depth !== "far").length).toBeLessThanOrEqual(12);
  });

  it("joins the weather loop only when interactive, and leaves on unmount", () => {
    const still = render(<VerdantFoliage />);
    expect(getWeatherCompanions().size).toBe(0);
    still.unmount();
    const { unmount } = render(<VerdantFoliage interactive />);
    expect(getWeatherCompanions().size).toBe(1);
    unmount();
    expect(getWeatherCompanions().size).toBe(0);
  });

  it("is decorative, and holds still on the game screen", () => {
    mockPathname = "/play";
    render(<VerdantBackdrop reduceEffects={false} />);
    const scene = screen.getByTestId("verdant-backdrop");
    expect(scene).toHaveAttribute("aria-hidden", "true");
    expect(scene).toHaveAttribute("data-paused", "true");
    expect(scene.textContent).toBe("");
  });

  it("uses the simplified static scene when effects are reduced", () => {
    mockPathname = "/history";
    render(<VerdantBackdrop reduceEffects />);
    const scene = screen.getByTestId("verdant-backdrop");
    expect(scene).toHaveAttribute("data-lite", "true");
    expect(scene).toHaveAttribute("data-paused", "true");
  });

  it("keeps lantern flicker within 8%", () => {
    const css = fs.readFileSync(
      path.join(process.cwd(), "src/components/themes/verdant/verdant.css"),
      "utf8",
    );
    const frames = (name: string) =>
      css.slice(css.indexOf(`@keyframes ${name}`)).split("\n}")[0];
    const flicker = [...frames("verdantFlicker").matchAll(/opacity: ([\d.]+)/g)].map((m) => +m[1]);
    expect(Math.max(...flicker) - Math.min(...flicker)).toBeLessThanOrEqual(0.0801);
  });
});
