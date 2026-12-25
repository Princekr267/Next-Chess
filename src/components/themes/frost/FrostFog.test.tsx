import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getWeatherCompanions } from "@/lib/themes/weather/weather-companions";
import FrostFog from "./FrostFog";

const route = vi.hoisted(() => ({ path: "/history" }));
const motion = vi.hoisted(() => ({ reduceMotion: false }));
vi.mock("next/navigation", () => ({ usePathname: () => route.path }));
vi.mock("@/components/motion/MotionProvider", () => ({
  useReduceMotionPreference: () => motion,
}));

const setCores = (value: number) =>
  Object.defineProperty(navigator, "hardwareConcurrency", { value, configurable: true });

describe("FrostFog", () => {
  beforeEach(() => {
    route.path = "/history";
    motion.reduceMotion = false;
    setCores(12);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      clearRect: () => {},
    } as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it("is decorative and leaves nothing behind after 20 theme switches", () => {
    for (let i = 0; i < 20; i += 1) {
      const { unmount } = render(<FrostFog reduceEffects={false} />);
      expect(screen.getByTestId("frost-fog")).toHaveAttribute("aria-hidden", "true");
      expect(getWeatherCompanions().size).toBe(1);
      unmount();
    }
    expect(getWeatherCompanions().size).toBe(0);
    expect(document.querySelector(".frost-fog")).toBeNull();
  });

  it("keeps a still gradient and no canvas under reduced motion", () => {
    motion.reduceMotion = true;
    const { container } = render(<FrostFog reduceEffects={false} />);
    expect(screen.getByTestId("frost-fog")).toHaveAttribute("data-still", "true");
    expect(container.querySelector(".frost-fog-breath")).not.toBeNull();
    expect(container.querySelector("canvas")).toBeNull();
    expect(getWeatherCompanions().size).toBe(0);
  });

  it("renders nothing on low power or with reduced effects", () => {
    const { container, rerender } = render(<FrostFog reduceEffects />);
    expect(container).toBeEmptyDOMElement();
    setCores(4);
    rerender(<FrostFog reduceEffects={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("has no resting breath on the game screen", () => {
    route.path = "/play";
    const { container } = render(<FrostFog reduceEffects={false} />);
    expect(container.querySelector(".frost-fog-breath")).toBeNull();
    expect(container.querySelector("canvas")).not.toBeNull();
  });
});
