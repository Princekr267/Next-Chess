import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { Footer } from "@/components/footer";
import { FocusLayout } from "@/components/chess/FocusLayout";
import { BoardWithCoordinates } from "@/components/chess/BoardWithCoordinates";
import { GameResultCard } from "@/components/chess/GameResultCard";
import { CheckCrackOverlay } from "@/components/festive/CheckCrackOverlay";
import { THEME_STORAGE_KEY } from "@/lib/themes/registry";
import { REDUCE_MOTION_STORAGE_KEY } from "@/lib/motion";
import { ThemeProvider, useTheme } from "./ThemeProvider";

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: null, isPending: false }),
  },
}));

describe("THEMES-v2 T4 + T6 ThemeProvider & ThemePickerModal", () => {
  beforeEach(() => {
    window.localStorage.clear();
    const root = document.documentElement;
    delete root.dataset.theme;
    delete root.dataset.winterTheme;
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
    delete root.dataset.reduceEffects;
    delete root.dataset.reduceMotion;
    delete root.dataset.themeSwitching;
  });

  it("opens Theme Picker from Footer, draws live mini-boards, switches themes via keyboard radiogroup, and persists Reduce effects", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    render(
      <MotionProvider>
        <ThemeProvider>
          <Footer />
        </ThemeProvider>
      </MotionProvider>,
    );

    const footerThemeBtn = await screen.findByRole("button", { name: /Theme: Frost/i });
    expect(footerThemeBtn.className).toContain("min-h-[44px]");

    await user.click(footerThemeBtn);

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText("Auto: Frost until Jan 7")).toBeInTheDocument();

    // Live mini-boards drawn inside the cards
    expect(screen.getAllByTestId("theme-mini-board-frost").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId("theme-mini-board-classic")).toBeInTheDocument();
    expect(screen.getByTestId("theme-mini-board-midnight")).toBeInTheDocument();
    expect(screen.getByTestId("theme-mini-board-hearth")).toBeInTheDocument();
    expect(screen.getByTestId("theme-mini-board-evergreen")).toBeInTheDocument();

    // Keyboard arrow navigation inside the radiogroup switches Auto -> Classic Hearth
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

    // Crossfade flag clears cleanly within <= 250ms
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(document.documentElement.dataset.themeSwitching).toBeUndefined();

    // Toggle Reduce effects switch & verify persistence in localStorage + root attribute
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
    // Reduced motion enabled -> instant switch (never sets data-theme-switching)
    expect(document.documentElement.dataset.themeSwitching).toBeUndefined();
  });

  it("renders Midnight check ring and one-shot win confetti (and skips confetti on loss/draw)", async () => {
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "midnight", reduceEffects: false }),
    );

    const { rerender } = render(
      <MotionProvider>
        <ThemeProvider>
          <CheckCrackOverlay kingSquare="e8" triggerKey="chk-1" />
          <GameResultCard
            result="win"
            reason="Checkmate"
            session={null}
            saveStatus="idle"
            onPlayAgain={vi.fn()}
          />
        </ThemeProvider>
      </MotionProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("midnight");
    });

    expect(screen.getByTestId("midnight-check-overlay")).toHaveAttribute(
      "data-king-square",
      "e8",
    );
    expect(screen.getByText("Win before the bell.")).toBeInTheDocument();
    expect(await screen.findByTestId("midnight-win-confetti")).toBeInTheDocument();

    // Confetti auto-clears cleanly within <= 2 s
    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(screen.queryByTestId("midnight-win-confetti")).toBeNull();

    // Losses never render confetti
    rerender(
      <MotionProvider>
        <ThemeProvider>
          <CheckCrackOverlay kingSquare="e1" triggerKey="chk-2" />
          <GameResultCard
            result="loss"
            reason="Checkmate"
            session={null}
            saveStatus="idle"
            onPlayAgain={vi.fn()}
          />
        </ThemeProvider>
      </MotionProvider>,
    );

    expect(screen.getByText("Time ran cold.")).toBeInTheDocument();
    expect(screen.queryByTestId("midnight-win-confetti")).toBeNull();
  });

  it("renders Hearth check ember ring and voice headlines without confetti", async () => {
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "hearth", reduceEffects: false }),
    );

    render(
      <MotionProvider>
        <ThemeProvider>
          <CheckCrackOverlay kingSquare="e1" triggerKey="chk-h" />
          <GameResultCard
            result="win"
            reason="Checkmate"
            session={null}
            saveStatus="idle"
            onPlayAgain={vi.fn()}
          />
        </ThemeProvider>
      </MotionProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("hearth");
    });

    expect(screen.getByTestId("hearth-check-overlay")).toHaveAttribute(
      "data-king-square",
      "e1",
    );
    expect(screen.getByText("Well played by the hearth.")).toBeInTheDocument();
    expect(screen.queryByTestId("midnight-win-confetti")).toBeNull();
  });

  it("renders Evergreen brass corner inlays, bracket check reticle, and card-room voice", async () => {
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "evergreen", reduceEffects: false }),
    );

    render(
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
        </ThemeProvider>
      </MotionProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("evergreen");
    });

    expect(screen.getByTestId("evergreen-brass-corners")).toBeInTheDocument();
    expect(screen.getByTestId("evergreen-check-overlay")).toHaveAttribute(
      "data-king-square",
      "d5",
    );
    expect(screen.getByText("Clean sweep on felt.")).toBeInTheDocument();
  });
});
