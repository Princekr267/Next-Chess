import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FrostHeroIcicles, FrostIceSheet } from "./FrostTouches";
import { HearthDeskClock, HearthFireplaceEmbers } from "./HearthTouches";
import { MonsoonLanternAndDrops, MonsoonWaterStrip } from "./MonsoonTouches";

afterEach(() => {
  vi.useRealTimers();
});

describe("P5 theme touches", () => {
  it("caps Monsoon raindrop impacts at 12 and pauses when reducedMotion is set", () => {
    const { container, rerender } = render(
      <MonsoonWaterStrip variant="hero" reducedMotion={false} />,
    );
    expect(container.querySelectorAll(".monsoon-impact").length).toBeLessThanOrEqual(12);
    expect(container.querySelector(".monsoon-water-strip")?.getAttribute("data-paused")).toBe("false");

    rerender(<MonsoonWaterStrip variant="footer" reducedMotion />);
    const strip = container.querySelector(".monsoon-water-strip");
    expect(strip?.getAttribute("data-monsoon-water")).toBe("footer");
    expect(strip?.getAttribute("data-paused")).toBe("true");
  });

  it("renders Monsoon lantern and glass droplets paused under reducedMotion", () => {
    const { container } = render(<MonsoonLanternAndDrops reducedMotion />);
    expect(container.querySelector(".monsoon-lantern-svg")).not.toBeNull();
    expect(container.querySelectorAll(".monsoon-glass-drop").length).toBeLessThanOrEqual(8);
    expect(container.querySelector(".monsoon-atmosphere")?.getAttribute("data-paused")).toBe("true");
  });

  it("renders 3 scroll-lengthening Frost icicles and pre-cracked ice sheet under reducedMotion", () => {
    const { container: icicleBox } = render(<FrostHeroIcicles reducedMotion />);
    expect(icicleBox.querySelectorAll(".frost-icicle-grow").length).toBe(3);

    const { container: sheetBox } = render(<FrostIceSheet reducedMotion />);
    const sheet = sheetBox.querySelector(".frost-ice-sheet");
    expect(sheet?.getAttribute("data-cracked")).toBe("true");
    expect(sheet?.getAttribute("data-paused")).toBe("true");
  });

  it("ticks Hearth desk clock once per second and stays static under reducedMotion", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<HearthDeskClock reducedMotion={false} />);
    const getHandTransform = () =>
      container.querySelector("svg g")?.getAttribute("style") ?? "";

    expect(getHandTransform()).toContain("rotate(0deg)");
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(getHandTransform()).toContain("rotate(6deg)");

    rerender(<HearthDeskClock reducedMotion />);
    expect(getHandTransform()).toContain("rotate(0deg)");
  });

  it("caps Hearth rising embers at 12 and pauses under reducedMotion", () => {
    const { container } = render(<HearthFireplaceEmbers reducedMotion />);
    expect(container.querySelectorAll(".hearth-ember").length).toBeLessThanOrEqual(12);
    expect(container.querySelector(".hearth-fireplace")?.getAttribute("data-paused")).toBe("true");
  });
});
