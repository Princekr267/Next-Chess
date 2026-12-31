import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  attachLanternSwing,
  brushLantern,
  createLanternState,
  MAX_SWING_DEG,
  stepLantern,
  tapLantern,
} from "./lantern-swing";

describe("lantern swing", () => {
  it("swings away from a tap, stays within bounds and comes to rest", () => {
    const s = createLanternState();
    for (let i = 0; i < 5; i += 1) tapLantern(s, 1);
    let widest = 0;
    let seconds = 0;
    while (stepLantern(s, 1 / 60) && seconds < 30) {
      widest = Math.max(widest, Math.abs(s.angle));
      seconds += 1 / 60;
    }
    expect(widest).toBeGreaterThan(5);
    expect(widest).toBeLessThanOrEqual(MAX_SWING_DEG);
    expect(seconds).toBeLessThan(15);
    expect(s).toEqual(createLanternState());
  });

  it("is dragged along by the cursor, less so from further away", () => {
    const near = createLanternState();
    const far = createLanternState();
    brushLantern(near, 1, 1);
    brushLantern(far, 1, 0.3);
    // Turning anticlockwise about the hook moves the lantern right, with the cursor.
    expect(near.speed).toBeLessThan(far.speed);
    expect(far.speed).toBeLessThan(0);
  });

  describe("on the page", () => {
    let el: HTMLElement;
    let detach: () => void;
    const press = (x: number, y: number, target: EventTarget = document.body) => {
      const e = new MouseEvent("pointerdown", { clientX: x, clientY: y, button: 0, bubbles: true });
      target.dispatchEvent(e);
    };
    beforeEach(() => {
      vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
      vi.stubGlobal("cancelAnimationFrame", vi.fn());
      el = document.createElement("div");
      document.body.append(el);
      el.getBoundingClientRect = () => new DOMRect(100, 50, 120, 200);
      detach = attachLanternSwing(el);
    });
    afterEach(() => {
      detach();
      document.body.replaceChildren();
      vi.unstubAllGlobals();
    });

    it("answers a tap on it, and nothing else", () => {
      press(400, 400);
      expect(el.dataset.swinging).toBeUndefined();
      const button = document.createElement("button");
      document.body.append(button);
      press(150, 100, button);
      expect(el.dataset.swinging).toBeUndefined();
      press(150, 100);
      expect(el.dataset.swinging).toBe("true");
    });

    it("stops answering once detached", () => {
      detach();
      press(150, 100);
      expect(el.dataset.swinging).toBeUndefined();
    });
  });
});
