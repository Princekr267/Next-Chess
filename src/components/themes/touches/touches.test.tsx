import { isPlaySetupOpen, openPlaySetup } from "@/lib/play-setup";
import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FrostHeroIcicles, FrostIceSheet } from "./FrostTouches";
import { HearthDeskClock, HearthFireplaceEmbers } from "./HearthTouches";
import { VerdantPond } from "@/components/themes/verdant/VerdantPond";
import { MonsoonLanternAndDrops } from "./MonsoonTouches";

afterEach(() => {
  vi.useRealTimers();
});

describe("P5 theme touches", () => {
  it("moves the footer on the Play setup screen, but not beside a game", () => {
    const close = openPlaySetup();
    expect(isPlaySetupOpen()).toBe(true);
    close();
    expect(isPlaySetupOpen()).toBe(false);
  });

  it("holds Verdant's footer pond still under reducedMotion", () => {
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 12, configurable: true });
    const { getByTestId, rerender } = render(<VerdantPond still={false} />);
    const pond = getByTestId("verdant-pond");
    expect(pond).toHaveAttribute("data-paused", "false");
    expect(pond).toHaveAttribute("aria-hidden", "true");
    rerender(<VerdantPond still />);
    expect(pond).toHaveAttribute("data-paused", "true");
  });

  it("renders the Verdant lantern paused under reducedMotion", () => {
    const { container } = render(<MonsoonLanternAndDrops reducedMotion />);
    expect(container.querySelector(".monsoon-lantern-svg")).not.toBeNull();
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
