import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { gustAt } from "@/lib/themes/frost/snowfield-runner";
import { FrostSnowdrift } from "./FrostSnowdrift";

describe("FrostSnowdrift", () => {
  it("is decorative and exposes one surface for flakes to land on", () => {
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 12, configurable: true });
    const { container } = render(<FrostSnowdrift still={false} />);
    const drift = screen.getByTestId("frost-snowdrift");
    expect(drift).toHaveAttribute("aria-hidden", "true");
    expect(drift).toHaveAttribute("data-paused", "false");
    expect(container.querySelectorAll("[data-snow-surface]")).toHaveLength(1);
    expect(container.querySelector("image, img")).toBeNull();
  });

  it("keeps the snow but holds it still when asked", () => {
    const { container } = render(<FrostSnowdrift still />);
    expect(screen.getByTestId("frost-snowdrift")).toHaveAttribute("data-paused", "true");
    expect(container.querySelectorAll("canvas")).toHaveLength(1);
  });

  it("leaves nothing behind after 20 theme switches", () => {
    for (let i = 0; i < 20; i += 1) render(<FrostSnowdrift still={false} />).unmount();
    expect(document.querySelector(".frost-drift")).toBeNull();
  });

  it("breathes: the wind has lulls and gusts, and never jumps", () => {
    const wind = Array.from({ length: 4000 }, (_, i) => gustAt(i / 20));
    expect(Math.min(...wind)).toBeLessThan(0.1);
    expect(Math.max(...wind)).toBeGreaterThan(0.8);
    wind.slice(1).forEach((w, i) => expect(Math.abs(w - wind[i])).toBeLessThan(0.05));
  });
});
