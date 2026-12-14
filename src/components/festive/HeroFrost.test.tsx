import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { Crystal } from "./Crystal";
import { TacticianHero } from "@/components/TacticianHero";
import { FestiveLayer } from "./FestiveLayer";
import HistoryPage from "@/app/history/page";

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: null, isPending: false }),
  },
}));

vi.mock("@/components/PlayModeLink", () => ({
  PlayModeLink: ({
    href,
    className,
    children,
    title,
  }: {
    href: string;
    className?: string;
    children: React.ReactNode;
    title?: string;
  }) => (
    <a href={href} className={className} title={title}>
      {children}
    </a>
  ),
}));

const mockHttpGet = vi.fn();
vi.mock("@/lib/http", () => ({
  http: {
    get: (...args: unknown[]) => mockHttpGet(...args),
  },
}));

describe("FROST-3 W2 Crystal & W4 Signature Frosted Hero Board", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 24, 12, 0, 0));
    window.localStorage.clear();
    mockHttpGet.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    delete document.documentElement.dataset.winterTheme;
    delete document.documentElement.dataset.iceBoard;
  });

  it("renders Crystal cleanly with optional spin class and accessible label behavior", () => {
    const { container, rerender } = render(<Crystal seed="alpha" size={32} />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg?.getAttribute("class") ?? "").not.toContain("ice-crystal-spin");

    rerender(<Crystal seed="alpha" size={32} spin label="Loading winter data" />);
    const labeled = screen.getByRole("img", { name: "Loading winter data" });
    expect(labeled).toBeInTheDocument();
    expect(labeled.getAttribute("class") ?? "").toContain("ice-crystal-spin");
  });

  it("drives hero frost --mx/--my in rAF with zero React re-renders on pointer move and regrows on leave", () => {
    let renderCount = 0;
    function ProfiledHero() {
      renderCount += 1;
      return <TacticianHero />;
    }

    const origRaf = window.requestAnimationFrame;
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      return window.setTimeout(() => cb(performance.now()), 16);
    }) as typeof window.requestAnimationFrame;

    try {
      render(<ProfiledHero />);
      const initialRenders = renderCount;

      const pane = screen.getByTestId("hero-frost-pane");
      expect(pane).toHaveAttribute("aria-hidden", "true");
      expect(pane.className).toContain("pointer-events-none");
      expect(pane).toHaveAttribute("data-wiping", "false");

      const grid = pane.parentElement!;
      grid.getBoundingClientRect = () =>
        ({
          left: 0,
          top: 0,
          width: 400,
          height: 400,
          right: 400,
          bottom: 400,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        }) as DOMRect;

      act(() => {
        fireEvent.pointerMove(grid, {
          clientX: 100,
          clientY: 200,
          pointerType: "mouse",
        });
        vi.advanceTimersByTime(20);
      });

      expect(pane.style.getPropertyValue("--mx")).toBe("25.0%");
      expect(pane.style.getPropertyValue("--my")).toBe("50.0%");
      expect(pane).toHaveAttribute("data-wiping", "true");
      // Strictly zero React state updates/re-renders during pointer movement
      expect(renderCount).toBe(initialRenders);

      // Idle regrow flips data-wiping back to false so CSS regrows frost over 6s
      act(() => {
        vi.advanceTimersByTime(250);
      });
      expect(pane).toHaveAttribute("data-wiping", "false");

      // Touch pointer moves must not trigger fine-pointer wipe
      act(() => {
        fireEvent.pointerMove(grid, {
          clientX: 300,
          clientY: 300,
          pointerType: "touch",
        });
        vi.advanceTimersByTime(20);
      });
      expect(pane).toHaveAttribute("data-wiping", "false");
    } finally {
      window.requestAnimationFrame = origRaf;
    }
  });

  it("shows Crystal spinner in HistoryPage and exits loading into Retry UI on timeout failure", async () => {
    mockHttpGet.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          setTimeout(() => {
            reject(new DOMException("Request timed out", "TimeoutError"));
          }, 10_000);
        }),
    );

    render(
      <>
        <FestiveLayer />
        <HistoryPage />
      </>,
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText(/Loading matches/i)).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(10_050);
      await Promise.resolve();
    });

    expect(screen.queryByText(/Loading matches/i)).toBeNull();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
