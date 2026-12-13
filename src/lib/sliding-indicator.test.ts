import { describe, expect, it } from "vitest";
import {
  computeIndicatorVars,
  measureItemRelativeToContainer,
} from "./sliding-indicator";

describe("sliding-indicator pure helpers (SLIDE S1)", () => {
  it("converts metrics into CSS custom properties and clamps invalid/negative dimensions", () => {
    expect(
      computeIndicatorVars({ x: 12.3456, y: 40, width: 110.5, height: 36 }),
    ).toEqual({
      "--ind-x": "12.35px",
      "--ind-y": "40px",
      "--ind-w": "110.5px",
      "--ind-h": "36px",
    });

    expect(
      computeIndicatorVars({ x: Number.NaN, y: -4, width: -10, height: 24 }),
    ).toEqual({
      "--ind-x": "0px",
      "--ind-y": "-4px",
      "--ind-w": "0px",
      "--ind-h": "24px",
    });
  });

  it("measures element offsets relative to container and accounts for intermediate scroll", () => {
    const container = document.createElement("div");
    const scroller = document.createElement("div");
    const item = document.createElement("button");
    container.appendChild(scroller);
    scroller.appendChild(item);

    Object.defineProperty(scroller, "scrollLeft", { value: 24, configurable: true });
    Object.defineProperty(scroller, "scrollTop", { value: 8, configurable: true });
    Object.defineProperty(item, "offsetParent", { value: container, configurable: true });
    Object.defineProperty(item, "offsetLeft", { value: 140, configurable: true });
    Object.defineProperty(item, "offsetTop", { value: 52, configurable: true });
    Object.defineProperty(item, "offsetWidth", { value: 96, configurable: true });
    Object.defineProperty(item, "offsetHeight", { value: 38, configurable: true });

    expect(measureItemRelativeToContainer(container, item)).toEqual({
      x: 116,
      y: 44,
      width: 96,
      height: 38,
    });
  });
});
