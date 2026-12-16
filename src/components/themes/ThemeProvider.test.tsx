import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { Footer } from "@/components/footer";
import { NotFoundCard } from "@/components/NotFoundCard";
import { FocusLayout } from "@/components/chess/FocusLayout";
import { BoardWithCoordinates } from "@/components/chess/BoardWithCoordinates";
import { ChessClock } from "@/components/chess/ChessClock";
import { CapturedPieces } from "@/components/chess/CapturedPieces";
import { PlayerCard } from "@/components/chess/PlayerCard";
import { MoveHistory } from "@/components/chess/MoveHistory";
import { GameResultCard } from "@/components/chess/GameResultCard";
import { TacticianHero } from "@/components/TacticianHero";
import { CheckCrackOverlay } from "@/components/festive/CheckCrackOverlay";
import { SunControl } from "@/components/themes/SunControl";
import { SunDropLoader } from "@/components/themes/SunTile";
import { SummerWaveBand } from "@/components/themes/SummerWaveBand";
import { ToastProvider, useToast } from "@/components/ui/toast";
import { useGameSunSync } from "@/components/themes/useGameSunSync";
import { THEME_STORAGE_KEY } from "@/lib/themes/registry";
import { SUN_STORAGE_KEY } from "@/lib/themes/sun";
import { REDUCE_MOTION_STORAGE_KEY } from "@/lib/motion";
import { ThemeProvider, useTheme } from "./ThemeProvider";

let mockPathname = "/";
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: null, isPending: false }),
  },
}));

describe("SEASONS S1 ThemeProvider, Picker, Custom Footer & Conformance", () => {
  beforeEach(() => {
    window.localStorage.clear();
    const root = document.documentElement;
    delete root.dataset.theme;
    delete root.dataset.winterTheme;
    delete root.dataset.summerTheme;
    delete root.dataset.evergreenTheme;
    mockPathname = "/";
    delete root.dataset.reduceEffects;
    delete root.dataset.reduceMotion;
    delete root.dataset.themeSwitching;
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 20, 12, 0, 0)); // Dec 20 (Frost window)
  });

  afterEach(() => {
    vi.useRealTimers();
    const root = document.documentElement;
    delete root.dataset.theme;
    delete root.dataset.winterTheme;
    delete root.dataset.summerTheme;
    delete root.dataset.evergreenTheme;
    mockPathname = "/";
    delete root.dataset.reduceEffects;
    delete root.dataset.reduceMotion;
    delete root.dataset.themeSwitching;
  });

  it("opens Theme Picker from custom Footer, hides planned themes, switches via keyboard, and persists switches", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    render(
      <MotionProvider>
        <ThemeProvider>
          <Footer />
        </ThemeProvider>
      </MotionProvider>,
    );

    const footerThemeBtn = await screen.findByRole("button", { name: "Theme: Frost" });
    expect(footerThemeBtn.className).toContain("min-h-[44px]");
    expect(screen.queryByRole("button", { name: /Winter theme:/i })).toBeNull();
    expect(
      screen.getByRole("contentinfo").getAttribute("data-theme-footer"),
    ).toBe("frost");

    await user.click(footerThemeBtn);

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText("Auto: Frost until Feb 28")).toBeInTheDocument();

    // Only live themes are visible; paused/planned seasons remain hidden
    expect(screen.getAllByTestId("theme-mini-board-frost").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId("theme-mini-board-classic")).toBeInTheDocument();
    expect(screen.getByTestId("theme-mini-board-summer")).toBeInTheDocument();
    expect(screen.getByTestId("theme-mini-board-evergreen")).toBeInTheDocument();
    expect(screen.queryByText(/Monsoon|Autumn|Coming soon/i)).toBeNull();

    // Keyboard arrow navigation switches Auto -> Classic
    const autoRadio = screen.getByTestId("theme-option-auto");
    expect(autoRadio).toHaveAttribute("aria-checked", "true");
    autoRadio.focus();

    fireEvent.keyDown(screen.getByRole("radiogroup", { name: "Board and page theme" }), {
      key: "ArrowRight",
    });

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("classic");
      expect(document.documentElement.dataset.winterTheme).toBeUndefined();
      expect(document.documentElement.dataset.themeSwitching).toBe("true");
    });

    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(document.documentElement.dataset.themeSwitching).toBeUndefined();

    // Reduce effects toggle persists cleanly
    const reduceSwitch = screen.getByRole("switch", {
      name: "Reduce decorative theme effects",
    });
    await user.click(reduceSwitch);

    expect(reduceSwitch).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement.dataset.reduceEffects).toBe("true");
    expect(JSON.parse(window.localStorage.getItem(THEME_STORAGE_KEY) ?? "{}")).toMatchObject({
      mode: "manual",
      themeId: "classic",
      reduceEffects: true,
    });
  });

  it("opens Theme Picker inside Focus More menu and skips switch crossfade under Reduce motion", async () => {
    window.localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, "1");
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    function FocusThemeHarness() {
      const { openThemePicker } = useTheme();
      return (
        <FocusLayout
          onExit={vi.fn()}
          isMobile={false}
          isLandscape={true}
          boardSizePx={520}
          topPlayer={<div>Top</div>}
          board={<div>Board</div>}
          bottomPlayer={<div>Bottom</div>}
          toolbarActions={[]}
          menuActions={[
            {
              key: "theme",
              label: "Theme",
              icon: <span>T</span>,
              onClick: openThemePicker,
            },
          ]}
          drawerOpen={false}
          onToggleDrawer={vi.fn()}
        />
      );
    }

    render(
      <MotionProvider>
        <ThemeProvider>
          <FocusThemeHarness />
        </ThemeProvider>
      </MotionProvider>,
    );

    await user.click(screen.getByRole("button", { name: "More options" }));
    await user.click(screen.getByRole("menuitem", { name: "Theme" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByTestId("theme-option-classic"));
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("classic");
    });
    expect(document.documentElement.dataset.themeSwitching).toBeUndefined();
  });

  it("renders theme-aware 404 headline and Evergreen standalone brass inlays cleanly", async () => {
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "frost", reduceEffects: false }),
    );

    const { rerender } = render(
      <MotionProvider>
        <ThemeProvider>
          <NotFoundCard />
        </ThemeProvider>
      </MotionProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("This room has frozen over.")).toBeInTheDocument();
    });

    act(() => {
      window.localStorage.setItem(
        THEME_STORAGE_KEY,
        JSON.stringify({ mode: "manual", themeId: "evergreen", reduceEffects: false }),
      );
      window.dispatchEvent(new CustomEvent("next-chess:theme-change"));
    });

    rerender(
      <MotionProvider>
        <ThemeProvider>
          <BoardWithCoordinates orientation="white">
            <CheckCrackOverlay kingSquare="d5" triggerKey="chk-ev" />
          </BoardWithCoordinates>
          <GameResultCard
            result="win"
            reason="Checkmate"
            session={null}
            saveStatus="idle"
            onPlayAgain={vi.fn()}
          />
          <NotFoundCard />
        </ThemeProvider>
      </MotionProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("evergreen");
      expect(screen.getByText("Table not found.")).toBeInTheDocument();
    });

    expect(screen.getByTestId("evergreen-brass-corners")).toBeInTheDocument();
    expect(screen.getByTestId("evergreen-check-overlay")).toHaveAttribute(
      "data-king-square",
      "d5",
    );
    expect(screen.getByText("Clean sweep on felt.")).toBeInTheDocument();
  });

  it("renders SUMMER P2 Vertical Slice: SunControl keyboard/Live/timelapse, MoveHistory well empty state, and calm SummerWaveBand", async () => {
    vi.setSystemTime(new Date(2026, 4, 15, 21, 0, 0)); // 21:00 evening (inside May Summer window, after sunset)
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "summer", reduceEffects: false }),
    );
    mockPathname = "/";
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    const { rerender } = render(
      <MotionProvider>
        <ThemeProvider>
          <SunControl variant="hero" />
          <MoveHistory moves={[]} />
          <SummerWaveBand />
        </ThemeProvider>
      </MotionProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("summer");
      expect(document.documentElement.dataset.summerTheme).toBe("true");
    });

    const slider = screen.getByRole("slider", { name: "Sun position" });
    expect(slider).toHaveAttribute("aria-valuetext", "Midday, 12:15");
    expect(screen.getByText("Moves will show up here.")).toBeInTheDocument();
    expect(document.querySelector(".summer-notation-panel svg")).toBeInTheDocument();
    expect(screen.getByTestId("summer-wave-band")).toBeInTheDocument();

    slider.focus();
    fireEvent.keyDown(slider, { key: "Home" });
    expect(slider).toHaveAttribute("aria-valuetext", "Sunrise, 06:00");
    fireEvent.keyDown(slider, { key: "End" });
    expect(slider).toHaveAttribute("aria-valuetext", "Sunset, 18:30");

    // Live mode outside daylight shows sunset fallback notice
    await user.click(screen.getByRole("button", { name: "Live" }));
    expect(screen.getByText("The sun is down: showing sunset")).toBeInTheDocument();

    // Play the day starts timelapse and Esc cancels cleanly
    await user.click(screen.getByRole("button", { name: "Play the day" }));
    expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Play the day" })).toBeInTheDocument();

    // /play hides calm wave band
    mockPathname = "/play";
    rerender(
      <MotionProvider>
        <ThemeProvider>
          <SunControl variant="hero" />
          <MoveHistory moves={[]} />
          <SummerWaveBand />
        </ThemeProvider>
      </MotionProvider>,
    );
    expect(screen.queryByTestId("summer-wave-band")).toBeNull();
    mockPathname = "/";
  });

  it("renders SUMMER-2 Vertical Slice: Hero Floating Island (Italian Game sprites + 4 props), dune ground band, board caustics, and moments", async () => {
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "summer", reduceEffects: false }),
    );
    mockPathname = "/";

    render(
      <MotionProvider>
        <ThemeProvider>
          <TacticianHero />
          <BoardWithCoordinates orientation="white">
            <CheckCrackOverlay kingSquare="e1" triggerKey="chk-su" />
          </BoardWithCoordinates>
          <GameResultCard
            result="win"
            reason="Checkmate"
            session={null}
            saveStatus="idle"
            onPlayAgain={vi.fn()}
          />
          <SummerWaveBand />
        </ThemeProvider>
      </MotionProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Long afternoon. One more game?")).toBeInTheDocument();
      expect(screen.getByTestId("summer-hero-island")).toBeInTheDocument();
    });

    const island = screen.getByTestId("summer-hero-island");
    expect(island.innerHTML.length).toBeLessThan(40_960);
    // Uses real WebP PieceIcon sprites in Italian Game position (no Unicode pawns / purple glyphs)
    expect(island.querySelectorAll("img").length).toBe(32);
    expect(screen.getByTestId("summer-prop-knight-float")).toBeInTheDocument();
    expect(screen.getByTestId("summer-prop-gnomon")).toBeInTheDocument();
    expect(screen.getByTestId("summer-prop-sandcastle")).toBeInTheDocument();
    expect(screen.getByTestId("summer-prop-palm")).toBeInTheDocument();

    expect(screen.getByText("Play a blitz")).toBeInTheDocument();
    expect(screen.getAllByTestId("summer-board-caustics").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("summer-start-sweep").length).toBeGreaterThanOrEqual(1);
    expect(document.querySelectorAll(".board-coord-label").length).toBe(2);

    const waveBand = screen.getByTestId("summer-wave-band");
    expect(screen.queryByTestId("summer-leaf-gobos")).toBeNull();
    expect(waveBand.querySelectorAll("*").length).toBeLessThanOrEqual(30);

    const checkOverlay = screen.getByTestId("summer-check-overlay");
    expect(checkOverlay).toHaveAttribute("data-king-square", "e1");
    expect(checkOverlay.querySelectorAll("circle")).toHaveLength(2);
    expect(screen.getByText("Clear win at high noon.")).toBeInTheDocument();
  });

  it("renders SUMMER-2 Clock sun arc, CapturedPieces pool tray + ripple, 404 gnomon headline, Focus More SunControl, and game sun sync", async () => {
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "summer", reduceEffects: false }),
    );
    window.localStorage.setItem(
      SUN_STORAGE_KEY,
      JSON.stringify({ phase: 0.5, mode: "manual", gameFollows: true }),
    );
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    function GameSunHarness({ plies, over }: { plies: number; over: boolean }) {
      useGameSunSync(plies, over);
      const toast = useToast();
      return (
        <>
          <button type="button" onClick={() => toast.success("Saved game")}>
            Trigger Toast
          </button>
          <SunDropLoader size={32} />
          <FocusLayout
            onExit={vi.fn()}
            isMobile={false}
            isLandscape={true}
            boardSizePx={500}
            topPlayer={<PlayerCard color="black" name="Ada" isTurn={false} accessorySlot={<ChessClock color="black" timeMs={45000} isActive={false} />} />}
            board={
              <div className="space-y-2">
                <CapturedPieces
                  sideName="White"
                  captured={[{ type: "p", pieceCode: "bP", count: 1 }]}
                  advantage={1}
                />
                <MoveHistory moves={["e4", "e5", "Nf3"]} />
              </div>
            }
            bottomPlayer={<PlayerCard color="white" name="You" isYou isTurn accessorySlot={<ChessClock color="white" timeMs={8000} isActive />} />}
            toolbarActions={[]}
            menuActions={[]}
            drawerOpen={false}
            onToggleDrawer={vi.fn()}
          />
        </>
      );
    }

    const { rerender } = render(
      <MotionProvider>
        <ThemeProvider>
          <ToastProvider>
            <GameSunHarness plies={0} over={false} />
            <NotFoundCard />
            <Footer />
          </ToastProvider>
        </ThemeProvider>
      </MotionProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("summer");
      expect(screen.getByText("This page dried up.")).toBeInTheDocument();
    });

    expect(screen.getByTestId("summer-dry-pool")).toBeInTheDocument();
    expect(screen.getByTestId("summer-footer-dunes")).toBeInTheDocument();
    expect(screen.getByTestId("summer-drop-loader")).toBeInTheDocument();
    expect(document.querySelectorAll(".summer-notation-row[data-newest='true']").length).toBe(1);

    await user.click(screen.getByRole("button", { name: "Trigger Toast" }));
    expect(document.querySelector(".clay-toast-surface[data-variant='success']")).toBeInTheDocument();

    expect(document.querySelectorAll(".summer-clock-arc").length).toBeGreaterThanOrEqual(2);
    const clocks = document.querySelectorAll<HTMLElement>(".summer-clock");
    expect(clocks[0]?.style.getPropertyValue("--clock-frac")).toBe("1.000");
    expect(document.querySelector(".summer-captured-tray")).toBeInTheDocument();
    expect(document.querySelector(".summer-capture-ripple")).toBeInTheDocument();

    expect(screen.getByRole("contentinfo")).toHaveAttribute("data-theme-footer", "summer");
    expect(screen.getByRole("button", { name: "Theme: Summer" })).toBeInTheDocument();
    expect(document.documentElement.style.getPropertyValue("--sun-phase")).toBe("0.1");

    // Open Focus More menu -> compact SunControl is present inside
    await user.click(screen.getByRole("button", { name: "More options" }));
    expect(screen.getByTestId("sun-control-compact")).toBeInTheDocument();

    // Advance plies -> game ends -> sun eases to sunset (1)
    rerender(
      <MotionProvider>
        <ThemeProvider>
          <ToastProvider>
            <GameSunHarness plies={40} over={true} />
            <NotFoundCard />
            <Footer />
          </ToastProvider>
        </ThemeProvider>
      </MotionProvider>,
    );
    await waitFor(() => {
      expect(document.documentElement.style.getPropertyValue("--sun-phase")).toBe("1");
    });
  });
});
