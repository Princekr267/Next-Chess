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
import { Nav } from "@/components/nav";
import { CheckCrackOverlay } from "@/components/festive/CheckCrackOverlay";
import { SummerDecor } from "@/components/themes/SummerDecor";
import { SunControl } from "@/components/themes/SunControl";
import { ToastProvider } from "@/components/ui/toast";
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
    delete root.dataset.monsoonTheme;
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
    delete root.dataset.monsoonTheme;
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

    // Exactly 4 live themes are visible; removed Autumn stays gone
    expect(screen.getAllByTestId("theme-mini-board-frost").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId("theme-mini-board-classic")).toBeInTheDocument();
    expect(screen.getByTestId("theme-mini-board-summer")).toBeInTheDocument();
    expect(screen.getByTestId("theme-mini-board-monsoon")).toBeInTheDocument();
    expect(screen.queryByText(/Evergreen|Autumn|Coming soon/i)).toBeNull();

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

  it("renders theme-aware 404 headline and migrates legacy evergreen prefs to Monsoon cleanly", async () => {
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
            <CheckCrackOverlay kingSquare="d5" triggerKey="chk-mn" />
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
      expect(document.documentElement.dataset.theme).toBe("monsoon");
      expect(screen.getByText("Streetlamp went out on that link.")).toBeInTheDocument();
    });

    expect(screen.getByTestId("monsoon-check-overlay")).toHaveAttribute(
      "data-king-square",
      "d5",
    );
    expect(screen.getByText("Clean win before the storm clears.")).toBeInTheDocument();
  });

  it("renders SUMMER-3 SLICE A: R1 accessibility-tree parity, SunDecor sky sun, SunChip popover, Drift, and /play hiding sky", async () => {
    vi.setSystemTime(new Date(2026, 4, 15, 21, 0, 0));
    mockPathname = "/";
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    function collectAccessibleNodes(container: HTMLElement): string[] {
      const els = Array.from(
        container.querySelectorAll<HTMLElement>(
          "a,button,h1,h2,h3,input,select,[role]",
        ),
      );
      return els
        .filter((el) => {
          if (el.closest('[aria-hidden="true"]')) return false;
          if (el.dataset.testid === "sun-chip" || el.dataset.testid === "sun-chip-mobile") {
            return false;
          }
          return true;
        })
        .map((el) => {
          const role = el.getAttribute("role") ?? el.tagName.toLowerCase();
          const text = (el.getAttribute("aria-label") || el.textContent || "").trim();
          return `${role}:${text}`;
        });
    }

    // 1. Capture Classic accessibility tree
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "classic", reduceEffects: false }),
    );
    const { container: classicRoot, unmount: unmountClassic } = render(
      <MotionProvider>
        <ThemeProvider>
          <ToastProvider>
            <SummerDecor />
            <Nav />
            <main>
              <TacticianHero />
              <MoveHistory moves={["e4", "e5"]} />
            </main>
          </ToastProvider>
        </ThemeProvider>
      </MotionProvider>,
    );
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("classic"));
    expect(screen.queryByTestId("summer-decor")).toBeNull();
    expect(screen.queryByTestId("sun-chip")).toBeNull();
    const classicMainTree = collectAccessibleNodes(
      classicRoot.querySelector("main")!,
    );
    const classicNavTree = collectAccessibleNodes(
      classicRoot.querySelector("header")!,
    );
    unmountClassic();

    // 2. Capture Summer accessibility tree on inner route (where SummerDecor renders)
    mockPathname = "/modes";
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "summer", reduceEffects: false }),
    );
    const { container: summerRoot, rerender } = render(
      <MotionProvider>
        <ThemeProvider>
          <ToastProvider>
            <SummerDecor />
            <Nav />
            <main>
              <TacticianHero />
              <MoveHistory moves={["e4", "e5"]} />
            </main>
          </ToastProvider>
        </ThemeProvider>
      </MotionProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("summer");
      expect(screen.getByTestId("summer-decor")).toBeInTheDocument();
      expect(screen.getAllByRole("button", { name: "Choose theme" }).length).toBeGreaterThanOrEqual(1);
    });

    // Q3 SLICE B atmosphere: <= 30 total DOM nodes, light shaft, frond shadows, 3 clouds, ground band + props, corner palms
    const decor = screen.getByTestId("summer-decor");
    expect(decor.querySelectorAll("*").length).toBeLessThanOrEqual(30);
    expect(screen.getByTestId("summer-light-shaft")).toBeInTheDocument();
    expect(screen.getByTestId("summer-frond-shadows")).toBeInTheDocument();
    expect(screen.getByTestId("summer-cloud-a")).toBeInTheDocument();
    expect(screen.getByTestId("summer-cloud-b")).toBeInTheDocument();
    expect(screen.getByTestId("summer-cloud-c")).toBeInTheDocument();
    expect(screen.getByTestId("summer-ground-band")).toHaveAttribute("data-static", "false");
    expect(screen.getByTestId("summer-prop-sandcastle")).toBeInTheDocument();
    expect(screen.getByTestId("summer-prop-knight-float")).toBeInTheDocument();
    expect(screen.getByTestId("summer-palm-corner-left")).toBeInTheDocument();
    expect(screen.getByTestId("summer-palm-corner-right")).toBeInTheDocument();

    // Classic copy & layout preserved verbatim on Summer
    expect(screen.getByText("Sit at the board.")).toBeInTheDocument();
    expect(screen.getByText("Calibrated AI Bots")).toBeInTheDocument();
    expect(screen.getByText("Local & Online Duels")).toBeInTheDocument();
    expect(
      collectAccessibleNodes(summerRoot.querySelector("main")!),
    ).toEqual(classicMainTree);
    expect(
      collectAccessibleNodes(summerRoot.querySelector("header")!),
    ).toEqual(classicNavTree);

    // 3. Clicking the sky sun opens the daylight popover (Theme button moved into Nav right slot)
    Object.defineProperty(window, "innerWidth", { value: 1440, configurable: true });
    await user.click(screen.getByTestId("summer-sky-sun"));
    expect(screen.getByTestId("sun-popover")).toBeInTheDocument();
    const slider = screen.getByRole("slider", { name: "Sun position" });
    slider.focus();
    fireEvent.keyDown(slider, { key: "Home" });
    expect(slider).toHaveAttribute("aria-valuetext", "Sunrise, 06:00");
    fireEvent.keyDown(slider, { key: "End" });
    expect(slider).toHaveAttribute("aria-valuetext", "Sunset, 18:30");

    // Esc closes popover; clicking the sky sun reopens it
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("sun-popover")).toBeNull();
    await user.click(screen.getByTestId("summer-sky-sun"));
    expect(screen.getByTestId("sun-popover")).toBeInTheDocument();

    // /play hides sky & sun disc while keeping static ground band & clay shadow vars applied
    mockPathname = "/play";
    rerender(
      <MotionProvider>
        <ThemeProvider>
          <ToastProvider>
            <SummerDecor />
            <Nav />
            <main>
              <TacticianHero />
              <MoveHistory moves={["e4", "e5"]} />
            </main>
          </ToastProvider>
        </ThemeProvider>
      </MotionProvider>,
    );
    expect(screen.queryByTestId("summer-sky-sun")).toBeNull();
    expect(screen.queryByTestId("summer-light-shaft")).toBeNull();
    expect(screen.getByTestId("summer-ground-band")).toHaveAttribute("data-static", "true");
    expect(document.documentElement.style.getPropertyValue("--sun-shadow-x")).not.toBe("");

    // / hides SummerDecor so the scroll-driven 3D island hero owns the landing canvas
    mockPathname = "/";
    rerender(
      <MotionProvider>
        <ThemeProvider>
          <ToastProvider>
            <SummerDecor />
            <Nav />
            <main>
              <TacticianHero />
              <MoveHistory moves={["e4", "e5"]} />
            </main>
          </ToastProvider>
        </ThemeProvider>
      </MotionProvider>,
    );
    expect(screen.queryByTestId("summer-decor")).toBeNull();
  });

  it("supports SunControl Live fallback, 20s timelapse Esc cancel, and game sun sync", async () => {
    vi.setSystemTime(new Date(2026, 4, 15, 21, 0, 0));
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "summer", reduceEffects: false }),
    );
    window.localStorage.setItem(
      SUN_STORAGE_KEY,
      JSON.stringify({ phase: 0.5, mode: "manual", gameFollows: true, drift: false }),
    );
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    function GameSunHarness({ plies, over }: { plies: number; over: boolean }) {
      useGameSunSync(plies, over);
      return (
        <div>
          <SunControl variant="compact" />
          <FocusLayout
            onExit={vi.fn()}
            isMobile={false}
            isLandscape={true}
            boardSizePx={500}
            topPlayer={<PlayerCard color="black" name="Ada" isTurn={false} accessorySlot={<ChessClock color="black" timeMs={45000} isActive={false} />} />}
            board={
              <CapturedPieces
                sideName="White"
                captured={[{ type: "p", pieceCode: "bP", count: 1 }]}
                advantage={1}
              />
            }
            bottomPlayer={<PlayerCard color="white" name="You" isYou isTurn accessorySlot={<ChessClock color="white" timeMs={8000} isActive />} />}
            toolbarActions={[]}
            menuActions={[]}
            drawerOpen={false}
            onToggleDrawer={vi.fn()}
          />
        </div>
      );
    }

    const { rerender } = render(
      <MotionProvider>
        <ThemeProvider>
          <GameSunHarness plies={0} over={false} />
        </ThemeProvider>
      </MotionProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("summer");
    });

    await user.click(screen.getByRole("button", { name: "Live" }));
    expect(screen.getByText("The sun is down: showing sunset")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Play the day" }));
    expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Play the day" })).toBeInTheDocument();

    rerender(
      <MotionProvider>
        <ThemeProvider>
          <GameSunHarness plies={40} over={true} />
        </ThemeProvider>
      </MotionProvider>,
    );
    await waitFor(() => {
      expect(document.documentElement.style.getPropertyValue("--sun-phase")).toBe("1");
    });
  });

  it("renders SUMMER-3 Q4 check ripple overlay, result moment hook, toast variant badge, and footer in Summer", async () => {
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "summer", reduceEffects: false }),
    );
    const { container } = render(
      <MotionProvider>
        <ThemeProvider>
          <ToastProvider>
            <BoardWithCoordinates orientation="white">
              <CheckCrackOverlay kingSquare="e1" triggerKey="chk-s3" />
            </BoardWithCoordinates>
            <GameResultCard
              result="win"
              reason="Checkmate"
              session={null}
              saveStatus="idle"
              onPlayAgain={vi.fn()}
            />
            <Footer />
          </ToastProvider>
        </ThemeProvider>
      </MotionProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("summer");
    });
    const checkOverlay = screen.getByTestId("summer-check-overlay");
    expect(checkOverlay).toHaveAttribute("data-king-square", "e1");
    expect(checkOverlay.querySelectorAll("circle")).toHaveLength(2);
    expect(container.querySelector(".theme-moment-result-win")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveAttribute("data-theme-footer", "summer");
  });

  it("mounts/unmounts SummerDecor 20 times across Drift toggles without leaking intervals", async () => {
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "summer", reduceEffects: false }),
    );
    window.localStorage.setItem(
      SUN_STORAGE_KEY,
      JSON.stringify({ phase: 0.25, mode: "manual", gameFollows: false, drift: true }),
    );
    mockPathname = "/modes";
    let intervalBalance = 0;
    const origSetInterval = globalThis.setInterval;
    const origClearInterval = globalThis.clearInterval;
    const setSpy = vi
      .spyOn(globalThis, "setInterval")
      .mockImplementation(((...args: Parameters<typeof setInterval>) => {
        intervalBalance += 1;
        return origSetInterval(...args);
      }) as typeof setInterval);
    const clearSpy = vi
      .spyOn(globalThis, "clearInterval")
      .mockImplementation(((...args: Parameters<typeof clearInterval>) => {
        if (args[0] !== undefined) intervalBalance -= 1;
        return origClearInterval(...args);
      }) as typeof clearInterval);

    for (let i = 0; i < 20; i += 1) {
      const { unmount } = render(
        <MotionProvider>
          <ThemeProvider>
            <SummerDecor />
          </ThemeProvider>
        </MotionProvider>,
      );
      await waitFor(() => expect(screen.getByTestId("summer-decor")).toBeInTheDocument());
      unmount();
    }

    setSpy.mockRestore();
    clearSpy.mockRestore();
    expect(intervalBalance).toBe(0);
  });
});
