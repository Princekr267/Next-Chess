import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { gustAt } from "@/lib/themes/frost/lake-runner";
import { FrostLake } from "./FrostLake";

describe("FrostLake", () => {
  it("is decorative, and tells the weather that snow ends on it", () => {
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 12, configurable: true });
    const { container } = render(<FrostLake still={false} />);
    const lake = screen.getByTestId("frost-lake");
    expect(lake).toHaveAttribute("aria-hidden", "true");
    expect(lake).toHaveAttribute("data-paused", "false");
    expect(container.querySelectorAll("[data-ground-scene]")).toHaveLength(1);
    expect(container.querySelector("image, img")).toBeNull();
  });

  it("holds still when asked, and leaves nothing behind after 20 theme switches", () => {
    const { unmount } = render(<FrostLake still />);
    expect(screen.getByTestId("frost-lake")).toHaveAttribute("data-paused", "true");
    unmount();
    for (let i = 0; i < 20; i += 1) render(<FrostLake still={false} />).unmount();
    expect(document.querySelector(".frost-lake")).toBeNull();
  });

  it("breathes: the wind has lulls and gusts, and never jumps", () => {
    const wind = Array.from({ length: 4000 }, (_, i) => gustAt(i / 20));
    expect(Math.min(...wind)).toBeLessThan(0.1);
    expect(Math.max(...wind)).toBeGreaterThan(0.8);
    wind.slice(1).forEach((w, i) => expect(Math.abs(w - wind[i])).toBeLessThan(0.05));
  });
});
