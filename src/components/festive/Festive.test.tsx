import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FESTIVE_STORAGE_KEY } from "@/lib/festive";
import { FestiveLayer } from "./FestiveLayer";
import { Footer } from "@/components/footer";
import {
  buildSquareStyles,
  darkSquareStyle,
  lightSquareStyle,
} from "@/components/chess/board-styles";
import { Chess } from "chess.js";

let mockPathname = "/";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: null, isPending: false }),
  },
}));

function hexToLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const linear = [r, g, b].map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = hexToLuminance(hexA);
  const lumB = hexToLuminance(hexB);
  const bright = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return (bright + 0.05) / (dark + 0.05);
}

describe("FROST-2 winter theme (including unified ice board)", () => {
  beforeEach(() => {
    mockPathname = "/";
    window.localStorage.clear();
    delete document.documentElement.dataset.winterTheme;
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 28, 12, 0, 0)); // Dec 28, 2026 local time
  });

  afterEach(() => {
    vi.useRealTimers();
    delete document.documentElement.dataset.winterTheme;
  });

  it("sets root winter theme attribute after mount, renders calm-only sparse drift, pauses on hidden, and hides on /play", async () => {
    mockPathname = "/";
    const { rerender } = render(<FestiveLayer />);

    expect(screen.queryByTestId("festive-snow-canvas")).toBeNull();

    await waitFor(() => {
      expect(document.documentElement.dataset.winterTheme).toBe("true");
    });

    const layer = screen.getByTestId("winter-specks-layer");
    expect(layer).toHaveAttribute("aria-hidden", "true");
    expect(layer.className).toContain("pointer-events-none");
    expect(layer).toHaveAttribute("data-paused", "false");

    const frostBackdrop = screen.getByTestId("winter-frost-backdrop");
    expect(frostBackdrop).toHaveAttribute("aria-hidden", "true");
    expect(frostBackdrop.className).toContain("pointer-events-none");
    expect(frostBackdrop.querySelector(".winter-frost-corner-rime-top")).toBeInTheDocument();
    expect(frostBackdrop.querySelector(".winter-frost-corner-rime-bottom")).toBeInTheDocument();
    const corners = Array.from(frostBackdrop.querySelectorAll(".winter-frost-corner"));
    expect(corners.length).toBe(4);
    expect(corners.map((el) => el.getAttribute("data-corner"))).toEqual([
      "topLeft",
      "topRight",
      "bottomLeft",
      "bottomRight",
    ]);
    expect(frostBackdrop.querySelectorAll("svg").length).toBe(4);
    expect(frostBackdrop.querySelectorAll("path").length).toBeGreaterThanOrEqual(16);
    expect(frostBackdrop.querySelectorAll("animate").length).toBe(0);

    // Passive scroll drives --frost-scroll to slowly fade bottom cracks while keeping top ice fixed
    Object.defineProperty(window, "scrollY", { value: 250, configurable: true });
    Object.defineProperty(document.documentElement, "scrollHeight", { value: 1800, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    fireEvent(window, new Event("scroll"));
    vi.advanceTimersByTime(32);
    expect(parseFloat(frostBackdrop.style.getPropertyValue("--frost-scroll"))).toBeGreaterThan(0);
    expect(frostBackdrop.style.getPropertyValue("--frost-px")).toBe("");

    const dots = layer.querySelectorAll(".winter-speck");
    expect(dots.length).toBeLessThanOrEqual(24);
    const mobileVisible = layer.querySelectorAll(".winter-speck.block");
    expect(mobileVisible.length).toBeLessThanOrEqual(10);

    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    fireEvent(document, new Event("visibilitychange"));
    expect(layer).toHaveAttribute("data-paused", "true");

    mockPathname = "/play";
    rerender(<FestiveLayer />);
    expect(screen.queryByTestId("winter-specks-layer")).toBeNull();
  });

  it("Footer renders one unified >=44px Winter theme toggle (no separate Ice board button)", async () => {
    render(
      <>
        <FestiveLayer />
        <Footer />
      </>,
    );

    const winterBtn = await screen.findByRole("button", { name: "Winter theme: On" });
    expect(screen.queryByRole("button", { name: /Ice board:/i })).toBeNull();

    expect(winterBtn.className).toContain("min-h-[44px]");
    expect(winterBtn).toHaveAttribute("aria-pressed", "true");

    // Turn off Winter theme -> clears root winter attribute (turning off ice chrome + board together) and sparse drift
    fireEvent.click(winterBtn);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Winter theme: Off" })).toBeInTheDocument();
      expect(window.localStorage.getItem(FESTIVE_STORAGE_KEY)).toBe("false");
      expect(document.documentElement.dataset.winterTheme).toBeUndefined();
      expect(screen.queryByTestId("winter-specks-layer")).toBeNull();
      expect(screen.queryByTestId("winter-frost-backdrop")).toBeNull();
    });
  });

  it("hides seasonal toggle and disables winter attributes automatically on Jan 8", async () => {
    vi.setSystemTime(new Date(2027, 0, 8, 9, 0, 0));
    render(
      <>
        <FestiveLayer />
        <Footer />
      </>,
    );

    await waitFor(() => {
      expect(document.documentElement.dataset.winterTheme).toBeUndefined();
      expect(screen.queryByRole("button", { name: /Winter theme:/ })).toBeNull();
      expect(screen.queryByRole("button", { name: /Ice board:/ })).toBeNull();
    });
  });

  it("uses CSS variables in board-styles for non-re-rendering theme swaps", () => {
    expect(String(darkSquareStyle.backgroundColor)).toContain("--board-sq-dark");
    expect(String(lightSquareStyle.backgroundColor)).toContain("--board-sq-light");

    const game = new Chess();
    const styles = buildSquareStyles("e2", game, null, {
      lastMove: { from: "e7", to: "e5" },
    });
    expect(String(styles.e2?.backgroundColor)).toContain("--board-selected");
    expect(String(styles.e4?.background)).toContain("--board-legal-dot");
    expect(String(styles.e7?.backgroundColor)).toContain("--board-last-move");
  });

  it("meets AA / >= 3:1 contrast ratios across all winter glass and ice board tokens", () => {
    // Text on dark glacier glass (#2F3A42 opaque fallback)
    expect(contrastRatio("#F2F7FA", "#2F3A42")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#DCE8F0", "#2F3A42")).toBeGreaterThanOrEqual(4.5);

    // Light vs dark ice squares (#B8CDD9 vs #2B4657)
    expect(contrastRatio("#B8CDD9", "#2B4657")).toBeGreaterThanOrEqual(3);

    // Coordinates on light & dark ice squares
    expect(contrastRatio("#1F3544", "#B8CDD9")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#DCE8F0", "#2B4657")).toBeGreaterThanOrEqual(4.5);

    // Legal move indicator rings on both squares
    expect(contrastRatio("#192A35", "#B8CDD9")).toBeGreaterThanOrEqual(3);
    expect(contrastRatio("#F2F7FA", "#2B4657")).toBeGreaterThanOrEqual(3);
    expect(contrastRatio("#9E2B1E", "#B8CDD9")).toBeGreaterThanOrEqual(3);

    // Last-move ring (dual dark-brass + pale-gold ring) on both squares
    expect(contrastRatio("#9A6312", "#B8CDD9")).toBeGreaterThanOrEqual(3);
    expect(contrastRatio("#F6DDA4", "#2B4657")).toBeGreaterThanOrEqual(3);
  });

  it("removes festive lights CSS and keeps static frost texture <= 20 KB without SVG animation", () => {
    const cssPath = path.join(process.cwd(), "src", "app", "globals.css");
    const css = fs.readFileSync(cssPath, "utf8");
    const texturePath = path.join(process.cwd(), "public", "frost-grain.webp");

    expect(css).not.toContain("festiveTwinkle");
    expect(css).not.toContain("festive-bulb");
    expect(css).toContain('--ice-frost-texture: url("/frost-grain.webp")');
    expect(css).not.toContain("<animate");
    expect(fs.existsSync(texturePath)).toBe(true);
    expect(fs.statSync(texturePath).size).toBeLessThanOrEqual(20 * 1024);
  });
});
