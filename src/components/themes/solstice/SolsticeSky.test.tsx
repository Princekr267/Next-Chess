import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FLIGHT_GAP_MS } from "@/lib/themes/sky/gull-flight";
import { SolsticeSky } from "./SolsticeSky";

const motion = vi.hoisted(() => ({ reduceMotion: false }));
vi.mock("@/components/motion/MotionProvider", () => ({
  useReduceMotionPreference: () => motion,
}));
vi.mock("@/lib/themes/sky/cloud-sprites", () => ({
  loadCloudSprites: () => [new Promise(() => {})],
  paintCloud: () => {},
}));

const setCores = (value: number) =>
  Object.defineProperty(navigator, "hardwareConcurrency", { value, configurable: true });
const waitForFlight = () => act(() => vi.advanceTimersByTime(FLIGHT_GAP_MS[1]));

/** React listens for the prefixed name where jsdom lacks the standard one. */
function endAnimation(el: Element): void {
  for (const name of ["animationend", "webkitAnimationEnd"]) {
    fireEvent(el, new Event(name, { bubbles: true }));
  }
}

describe("SolsticeSky", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    motion.reduceMotion = false;
    setCores(12);
  });
  afterEach(() => vi.useRealTimers());

  it("is decorative, shows gradient clouds first, and has no birds yet", () => {
    render(<SolsticeSky variant="page" reduceEffects={false} />);
    const sky = screen.getByTestId("solstice-sky");
    expect(sky).toHaveAttribute("aria-hidden", "true");
    expect(sky.querySelector("[data-ready]")).toBeNull();
    expect(sky.querySelectorAll("canvas").length).toBeLessThanOrEqual(7);
    expect(screen.queryByTestId("solstice-flight")).toBeNull();
  });

  it("flies at most three gulls, then clears them", () => {
    render(<SolsticeSky variant="page" reduceEffects={false} />);
    waitForFlight();
    const flight = screen.getByTestId("solstice-flight");
    expect(flight.querySelectorAll(".solstice-gull").length).toBeLessThanOrEqual(3);
    endAnimation(flight.querySelector(".solstice-gull-bob")!);
    expect(screen.queryByTestId("solstice-flight")).not.toBeNull();
    endAnimation(flight.querySelector(".solstice-flight-across")!);
    expect(screen.queryByTestId("solstice-flight")).toBeNull();
  });

  it.each([
    ["reduced motion", () => { motion.reduceMotion = true; }, false],
    ["reduced effects", () => {}, true],
    ["low power", () => setCores(4), false],
  ] as const)("keeps still clouds and no birds under %s", (_name, arrange, reduceEffects) => {
    arrange();
    render(<SolsticeSky variant="page" reduceEffects={reduceEffects} />);
    waitForFlight();
    expect(screen.getByTestId("solstice-sky")).toHaveAttribute("data-still", "true");
    expect(screen.getByTestId("summer-cloud-a")).toBeInTheDocument();
    expect(screen.queryByTestId("solstice-flight")).toBeNull();
  });

  it("leaves no timers behind after 20 theme switches", () => {
    for (let i = 0; i < 20; i += 1) {
      render(<SolsticeSky variant="page" reduceEffects={false} />).unmount();
    }
    expect(vi.getTimerCount()).toBe(0);
    expect(document.querySelector(".solstice-sky")).toBeNull();
  });
});
