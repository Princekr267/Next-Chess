import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import React from "react";
import { Crystal } from "./Crystal";
import { TacticianHero } from "@/components/TacticianHero";
import { FestiveLayer } from "./FestiveLayer";
import { BoardWithCoordinates } from "@/components/chess/BoardWithCoordinates";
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

describe("FROST-REF Phase 1 snow-capped board frames + W2 Crystal", () => {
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

  it("places snow-cap and frost-corners cleanly on board frames and at most one hero panel with zero square overlay", () => {
    const { container: heroContainer } = render(<TacticianHero />);
    expect(screen.queryByTestId("hero-frost-pane")).toBeNull();
    const heroFrame = heroContainer.querySelector(".board-angle");
    expect(heroFrame).not.toBeNull();
    expect(heroFrame!.className).toContain("snow-cap");
    expect(heroFrame!.className).toContain("snow-cap-board");
    expect(heroFrame!.className).toContain("frost-corners");
    expect(heroContainer.querySelectorAll(".frost-corners").length).toBeLessThanOrEqual(3);

    const { container: boardContainer } = render(
      <BoardWithCoordinates>
        <div data-testid="board-squares" />
      </BoardWithCoordinates>,
    );
    const tray = boardContainer.querySelector(".camp-board-tray");
    expect(tray).not.toBeNull();
    expect(tray!.className).toContain("snow-cap");
    expect(tray!.className).toContain("snow-cap-board");
    expect(tray!.className).toContain("frost-corners");
    expect(screen.getByTestId("board-squares")).toBeInTheDocument();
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
