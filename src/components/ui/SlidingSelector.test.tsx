import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import React, { useState } from "react";
import { SlidingSelector } from "./SlidingSelector";
import { Nav } from "@/components/nav";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { REDUCE_MOTION_STORAGE_KEY } from "@/lib/motion";
import { NAV_OPTIMISTIC_REVERT_MS } from "@/lib/sliding-indicator";

let mockPathname = "/modes";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({
      data: { user: { id: "u1", name: "Alice", email: "a@test.com", image: null } },
      isPending: false,
    }),
    signOut: vi.fn(),
  },
}));

function mockElementBox(
  el: HTMLElement,
  box: { left: number; top: number; width: number; height: number },
) {
  Object.defineProperty(el, "offsetLeft", { value: box.left, configurable: true });
  Object.defineProperty(el, "offsetTop", { value: box.top, configurable: true });
  Object.defineProperty(el, "offsetWidth", { value: box.width, configurable: true });
  Object.defineProperty(el, "offsetHeight", { value: box.height, configurable: true });
}

describe("SlidingSelector & Nav integration (SLIDE S1)", () => {
  const OriginalResizeObserver = window.ResizeObserver;
  const OriginalRaf = window.requestAnimationFrame;
  const OriginalCancelRaf = window.cancelAnimationFrame;

  beforeEach(() => {
    mockPathname = "/modes";
    window.localStorage.clear();
    delete document.documentElement.dataset.reduceMotion;
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      return window.setTimeout(() => cb(performance.now()), 0);
    };
    window.cancelAnimationFrame = (id: number) => window.clearTimeout(id);
  });

  afterEach(() => {
    vi.useRealTimers();
    window.ResizeObserver = OriginalResizeObserver;
    window.requestAnimationFrame = OriginalRaf;
    window.cancelAnimationFrame = OriginalCancelRaf;
  });

  it("supports radiogroup semantics, roving focus, and arrow keys skipping disabled options", () => {
    const onChange = vi.fn();
    render(
      <SlidingSelector
        variant="segmented"
        ariaLabel="Mode choice"
        value="off"
        onChange={onChange}
        options={[
          { value: "off", label: "Off" },
          { value: "blocked", label: "Blocked", disabled: true },
          { value: "limited", label: "Limited" },
        ]}
      />,
    );

    const group = screen.getByRole("radiogroup", { name: "Mode choice" });
    const radios = screen.getAllByRole("radio");
    expect(radios[0]).toHaveAttribute("aria-checked", "true");
    expect(radios[0]).toHaveAttribute("tabindex", "0");
    expect(radios[2]).toHaveAttribute("aria-checked", "false");
    expect(radios[2]).toHaveAttribute("tabindex", "-1");

    const indicator = group.querySelector(".sliding-indicator");
    expect(indicator).toHaveAttribute("aria-hidden", "true");
    expect(indicator?.getAttribute("tabindex")).toBeNull();

    radios[0].focus();
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledWith("limited");
    expect(document.activeElement).toBe(radios[2]);

    fireEvent.keyDown(group, { key: "Home" });
    expect(onChange).toHaveBeenCalledWith("off");
    expect(document.activeElement).toBe(radios[0]);
  });

  it("updates CSS variables in 2D on option change and ResizeObserver without extra React renders", () => {
    vi.useFakeTimers();
    let roCallback: ResizeObserverCallback | null = null;
    class MockRO implements ResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        roCallback = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    window.ResizeObserver = MockRO as unknown as typeof ResizeObserver;

    let renderCount = 0;
    function ChipHarness() {
      renderCount += 1;
      const [val, setVal] = useState("bullet");
      return (
        <SlidingSelector
          variant="chips"
          ariaLabel="Time control"
          value={val}
          onChange={setVal}
          options={[
            { value: "bullet", label: "1+0" },
            { value: "blitz", label: "5+0" },
            { value: "rapid", label: "10+5" },
          ]}
        />
      );
    }

    render(<ChipHarness />);
    const group = screen.getByRole("radiogroup", { name: "Time control" });
    const radios = screen.getAllByRole("radio");
    mockElementBox(radios[0], { left: 4, top: 6, width: 70, height: 34 });
    mockElementBox(radios[1], { left: 82, top: 6, width: 76, height: 34 });
    mockElementBox(radios[2], { left: 4, top: 48, width: 88, height: 36 });

    // Trigger ResizeObserver flush -> updates CSS vars for initial active option
    act(() => {
      roCallback?.([], {} as ResizeObserver);
      vi.advanceTimersByTime(16);
    });

    const indicator = group.querySelector(".sliding-indicator") as HTMLElement;
    expect(indicator.style.getPropertyValue("--ind-x")).toBe("4px");
    expect(indicator.style.getPropertyValue("--ind-y")).toBe("6px");
    expect(indicator.style.getPropertyValue("--ind-w")).toBe("70px");
    expect(group.getAttribute("data-slide-ready")).toBe("true");
    expect(renderCount).toBe(1);

    // Selecting row 2 moves in 2D (x and y)
    fireEvent.click(radios[2]);
    expect(indicator.style.getPropertyValue("--ind-x")).toBe("4px");
    expect(indicator.style.getPropertyValue("--ind-y")).toBe("48px");
    expect(indicator.style.getPropertyValue("--ind-w")).toBe("88px");
    expect(indicator.style.getPropertyValue("--ind-h")).toBe("36px");
    expect(renderCount).toBe(2);

    // Resizing active option re-measures without re-rendering React component
    mockElementBox(radios[2], { left: 10, top: 50, width: 104, height: 40 });
    act(() => {
      roCallback?.([], {} as ResizeObserver);
      vi.advanceTimersByTime(16);
    });
    expect(indicator.style.getPropertyValue("--ind-x")).toBe("10px");
    expect(indicator.style.getPropertyValue("--ind-w")).toBe("104px");
    expect(renderCount).toBe(2);
  });

  it("sets data-reduce-motion when MotionProvider reduced motion is enabled", async () => {
    window.localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, "1");
    render(
      <MotionProvider>
        <SlidingSelector
          variant="segmented"
          ariaLabel="Hints"
          value="off"
          onChange={vi.fn()}
          options={[
            { value: "off", label: "Off" },
            { value: "limited", label: "Limited" },
          ]}
        />
      </MotionProvider>,
    );

    const group = screen.getByRole("radiogroup", { name: "Hints" });
    await act(async () => {
      await Promise.resolve();
    });
    expect(group).toHaveAttribute("data-reduce-motion", "true");
  });

  it("moves Nav pill optimistically on pointerDown and reverts after 3s if route did not change, and fades out on home", () => {
    vi.useFakeTimers();

    const { rerender } = render(<Nav />);
    const nav = screen.getByRole("navigation", { name: "Primary navigation" });
    const playLink = nav.querySelector('a[href="/modes"]') as HTMLElement;
    const friendsLink = nav.querySelector('a[href="/friends"]') as HTMLElement;
    const indicator = nav.querySelector(".sliding-indicator") as HTMLElement;

    expect(playLink).toHaveAttribute("aria-current", "page");
    expect(friendsLink).not.toHaveAttribute("aria-current");
    expect(indicator).toHaveAttribute("data-active", "true");

    // Optimistic move on pointerDown
    fireEvent.pointerDown(friendsLink);
    expect(friendsLink).toHaveAttribute("aria-current", "page");
    expect(playLink).not.toHaveAttribute("aria-current");

    // Still optimistic before 3s
    act(() => {
      vi.advanceTimersByTime(NAV_OPTIMISTIC_REVERT_MS - 100);
    });
    expect(friendsLink).toHaveAttribute("aria-current", "page");

    // Reverts cleanly at 3s when route did not change
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(playLink).toHaveAttribute("aria-current", "page");
    expect(friendsLink).not.toHaveAttribute("aria-current");

    // Navigating to / (home) fades indicator out
    mockPathname = "/";
    rerender(<Nav />);
    expect(indicator).toHaveAttribute("data-active", "false");
  });
});
