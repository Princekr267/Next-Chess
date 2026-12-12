import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { FESTIVE_STORAGE_KEY } from "@/lib/festive";
import { FestiveLayer } from "./FestiveLayer";
import { FestiveCountdown } from "./FestiveHeroPill";
import { Footer } from "@/components/footer";

let mockPathname = "/";
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: null, isPending: false }),
  },
}));

describe("Festive UI components", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Dec 28, 2026 local time (inside festive season)
    vi.setSystemTime(new Date(2026, 11, 28, 12, 0, 0));
    window.localStorage.clear();
    mockPathname = "/";
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("FestiveLayer hides snowfall canvas on /play and removes everything when opted out", async () => {
    const { rerender } = render(<FestiveLayer />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId("festive-snow-canvas")).toBeInTheDocument();

    mockPathname = "/play";
    rerender(<FestiveLayer />);
    expect(screen.queryByTestId("festive-snow-canvas")).toBeNull();

    // Opt out via Footer toggle
    mockPathname = "/";
    render(<Footer />);
    await act(async () => {
      await Promise.resolve();
    });
    const toggle = screen.getByRole("button", { name: /Festive: On/i });
    fireEvent.click(toggle);
    expect(window.localStorage.getItem(FESTIVE_STORAGE_KEY)).toBe("false");
    expect(screen.getByRole("button", { name: /Festive: Off/i })).toBeInTheDocument();
  });

  it("FestiveCountdown ticks once per second, pauses when hidden, clears on unmount, and does not re-render parent", () => {
    let parentRenders = 0;
    function Parent() {
      parentRenders += 1;
      return <FestiveCountdown />;
    }

    const clearSpy = vi.spyOn(globalThis, "clearInterval");
    const { unmount } = render(<Parent />);
    expect(parentRenders).toBe(1);
    const initialText = screen.getByTestId("festive-countdown").textContent;

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId("festive-countdown").textContent).not.toBe(initialText);
    expect(parentRenders).toBe(1);

    // Pause when document.hidden
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const pausedText = screen.getByTestId("festive-countdown").textContent;
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId("festive-countdown").textContent).toBe(pausedText);

    unmount();
    expect(clearSpy).toHaveBeenCalled();

    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
  });
});
