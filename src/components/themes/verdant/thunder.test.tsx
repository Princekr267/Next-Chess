import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { THUNDER_STORAGE_KEY, WEATHER_THUNDER_EVENT } from "@/lib/themes/weather/thunder-events";
import { ThunderToggle } from "./ThunderToggle";
import { VerdantThunder } from "./VerdantThunder";

describe("Verdant thunder", () => {
  const heard = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    heard.mockClear();
    window.localStorage.clear();
    window.addEventListener(WEATHER_THUNDER_EVENT, heard);
  });
  afterEach(() => {
    window.removeEventListener(WEATHER_THUNDER_EVENT, heard);
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it("publishes weather:thunder, and cleans up across 20 switches", () => {
    for (let i = 0; i < 20; i += 1) {
      render(<VerdantThunder reduceEffects={false} lowPower={false} />).unmount();
    }
    expect(vi.getTimerCount()).toBe(0);

    const { unmount } = render(<VerdantThunder reduceEffects={false} lowPower={false} />);
    expect(screen.getByTestId("verdant-sky-light")).toHaveAttribute("aria-hidden", "true");
    act(() => void vi.advanceTimersByTime(71_000));
    expect(heard).toHaveBeenCalled();
    const { soundDelayMs } = (heard.mock.calls[0][0] as CustomEvent).detail;
    expect(soundDelayMs).toBeGreaterThanOrEqual(300);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is fully off with reduced effects, and sound-only on low power", () => {
    const { unmount } = render(<VerdantThunder reduceEffects lowPower={false} />);
    act(() => void vi.advanceTimersByTime(200_000));
    expect(heard).not.toHaveBeenCalled();
    unmount();
    render(<VerdantThunder reduceEffects={false} lowPower />);
    expect(screen.queryByTestId("verdant-sky-light")).toBeNull();
    act(() => void vi.advanceTimersByTime(71_000));
    expect(heard).toHaveBeenCalled();
  });

  it("stops at once when the toggle is switched off", () => {
    render(
      <>
        <VerdantThunder reduceEffects={false} lowPower={false} />
        <ThunderToggle forcedOff={false} />
      </>,
    );
    const toggle = screen.getByRole("switch", { name: "Thunder" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(window.localStorage.getItem(THUNDER_STORAGE_KEY)).toBe("off");
    act(() => void vi.advanceTimersByTime(200_000));
    expect(heard).not.toHaveBeenCalled();
  });

  it("shows the toggle as off and locked while motion or effects are reduced", () => {
    render(<ThunderToggle forcedOff />);
    const toggle = screen.getByRole("switch", { name: "Thunder" });
    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });
});
