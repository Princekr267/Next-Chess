import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WeatherLayer from "./WeatherLayer";

vi.mock("next/navigation", () => ({ usePathname: () => "/history" }));

const EVENTS = ["scroll", "resize", "pointermove", "touchmove"];

describe("WeatherLayer lifecycle", () => {
  let live: number;
  let frames: Set<number>;
  let observers: number;

  beforeEach(() => {
    live = 0;
    observers = 0;
    frames = new Set();
    let nextId = 1;
    const ctx = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
    vi.stubGlobal("requestAnimationFrame", () => {
      frames.add(nextId);
      return nextId++;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 12, configurable: true });
    class Observer {
      observe() { observers += 1; }
      disconnect() { observers -= 1; }
      unobserve() {}
      takeRecords() { return []; }
    }
    vi.stubGlobal("IntersectionObserver", Observer);
    vi.stubGlobal("ResizeObserver", Observer);
    const add = window.addEventListener.bind(window);
    const remove = window.removeEventListener.bind(window);
    const seen = new Set<unknown>();
    vi.spyOn(window, "addEventListener").mockImplementation((type: string, fn: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions) => {
      if (EVENTS.includes(type)) {
        live += 1;
        seen.add(fn);
        expect(o).toMatchObject({ passive: true });
      }
      add(type, fn, o);
    });
    vi.spyOn(window, "removeEventListener").mockImplementation((type: string, fn: EventListenerOrEventListenerObject, o?: boolean | EventListenerOptions) => {
      if (EVENTS.includes(type) && seen.delete(fn)) live -= 1;
      remove(type, fn, o);
    });
    document.body.innerHTML = '<footer class="theme-footer"></footer>';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("leaves nothing behind after 20 theme switches", () => {
    for (let i = 0; i < 20; i += 1) {
      const kind = i % 2 ? "rain" : "snow";
      const { unmount, getByTestId } = render(<WeatherLayer kind={kind} reduceEffects={false} />);
      expect(document.documentElement.dataset.weather).toBe(kind);
      expect(frames.size).toBe(1);
      expect(live).toBe(3);
      expect(observers).toBe(2);
      expect(getByTestId("weather-layer")).toHaveAttribute("aria-hidden", "true");
      unmount();
    }
    expect(frames.size).toBe(0);
    expect(live).toBe(0);
    expect(observers).toBe(0);
    expect(document.documentElement.dataset.weather).toBeUndefined();
  });

  it("starts no engine when effects are reduced", () => {
    render(<WeatherLayer kind="rain" reduceEffects />);
    expect(frames.size).toBe(0);
    expect(live).toBe(0);
    expect(document.documentElement.dataset.weather).toBeUndefined();
  });
});
