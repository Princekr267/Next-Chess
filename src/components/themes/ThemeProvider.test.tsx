import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { Footer } from "@/components/footer";
import { NotFoundCard } from "@/components/NotFoundCard";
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

describe("SEASONS S1 ThemeProvider, Picker, Custom Footer & Conformance", () => {
  beforeEach(() => {
    window.localStorage.clear();
    const root = document.documentElement;
    delete root.dataset.theme;
    delete root.dataset.winterTheme;
    delete root.dataset.evergreenTheme;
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
    delete root.dataset.evergreenTheme;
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

    // Only live themes are visible; planned seasons remain hidden
    expect(screen.getAllByTestId("theme-mini-board-frost").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId("theme-mini-board-classic")).toBeInTheDocument();
    expect(screen.getByTestId("theme-mini-board-evergreen")).toBeInTheDocument();
    expect(screen.queryByText(/Summer|Monsoon|Autumn|Coming soon/i)).toBeNull();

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
});
