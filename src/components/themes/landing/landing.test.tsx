import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { THEME_LIST } from "@/lib/themes/registry";
import { LANDING_REGISTRY } from "./registry";
import { Reveal } from "./shared/Reveal";
import { ThemeSceneThumbnail } from "@/components/themes/ThemeSceneThumbnail";
import { usePointerVars } from "@/lib/scroll/usePointerVars";

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.reduceMotion;
  delete document.documentElement.dataset.reduceEffects;
  vi.restoreAllMocks();
});

function PointerProbe({ id }: { id: string }) {
  const ref = usePointerVars<HTMLDivElement>(true);
  return <div ref={ref} data-testid={`ptr-${id}`} />;
}

describe("landing registry and scroll primitives", () => {
  it("covers all 4 live themes with no autumn or evergreen entries", () => {
    const ids = Object.keys(LANDING_REGISTRY).sort();
    expect(ids).toEqual(["classic", "frost", "monsoon", "summer"]);
    expect(ids).not.toContain("autumn");
    expect(ids).not.toContain("evergreen");
    for (const theme of THEME_LIST) {
      expect(LANDING_REGISTRY[theme.id]).toBeDefined();
      expect(LANDING_REGISTRY[theme.id].cssPath).toMatch(/\.css$/);
    }
  });

  it("renders illustrated thumbnails for every live theme", () => {
    for (const theme of THEME_LIST) {
      const { container, unmount } = render(<ThemeSceneThumbnail themeId={theme.id} />);
      expect(container.querySelector("svg")).not.toBeNull();
      unmount();
    }
  });

  it("sets data-revealed='true' via IntersectionObserver fallback when animation-timeline is unsupported", () => {
    vi.stubGlobal("CSS", { supports: () => false });
    let ioCallback: IntersectionObserverCallback | null = null;
    let instance: IntersectionObserver | null = null;
    class MockIO {
      constructor(cb: IntersectionObserverCallback) {
        ioCallback = cb;
        instance = this as unknown as IntersectionObserver;
      }
      observe() {}
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return [];
      }
    }
    vi.stubGlobal("IntersectionObserver", MockIO);

    render(
      <Reveal>
        <span>Chapter copy</span>
      </Reveal>,
    );

    act(() => {
      ioCallback?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        instance!,
      );
    });

    const el = screen.getByText("Chapter copy").parentElement;
    expect(el?.dataset.revealed).toBe("true");
  });

  it("leaves zero dangling pointermove listeners or IntersectionObservers across 20 theme switches", () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");
    let activeObservers = 0;

    class CountingIO {
      private cb: IntersectionObserverCallback;
      constructor(cb: IntersectionObserverCallback) {
        this.cb = cb;
        activeObservers += 1;
      }
      observe() {
        this.cb(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        );
      }
      disconnect() {
        activeObservers -= 1;
      }
      unobserve() {}
      takeRecords() {
        return [];
      }
    }
    vi.stubGlobal("IntersectionObserver", CountingIO);

    for (let i = 0; i < 20; i += 1) {
      const { unmount } = render(<PointerProbe id={String(i)} />);
      unmount();
    }

    const pointerAdds = addSpy.mock.calls.filter(([t]) => t === "pointermove").length;
    const pointerRemoves = removeSpy.mock.calls.filter(([t]) => t === "pointermove").length;
    expect(pointerAdds).toBe(pointerRemoves);
    expect(activeObservers).toBe(0);
  });
});
