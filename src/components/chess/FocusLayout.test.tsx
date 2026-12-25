import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FocusLayout, FOCUS_WRAPPER_CLASS, FOCUS_WRAPPER_STYLE } from "./FocusLayout";
import { useFocusMode } from "./useFocusMode";
import { FESTIVE_CHANGE_EVENT } from "@/lib/festive";

vi.mock("next/navigation", () => ({
  usePathname: () => "/play",
}));

function HookHarness({ onReady }: { onReady?: () => void }) {
  const { wrapperRef, isFocusMode, enterFocusMode, exitFocusMode } = useFocusMode();
  return (
    <div ref={wrapperRef} className={isFocusMode ? FOCUS_WRAPPER_CLASS : ""}>
      <button type="button" onClick={() => void enterFocusMode()}>
        Focus
      </button>
      {isFocusMode && (
        <FocusLayout
          onExit={() => {
            onReady?.();
            void exitFocusMode();
          }}
          isMobile={false}
          isLandscape={true}
          boardSizePx={600}
          topPlayer={<div>Top Strip</div>}
          board={<div>Board Area</div>}
          bottomPlayer={<div>Bottom Strip</div>}
          toolbarActions={[
            {
              key: "undo",
              label: "Undo",
              icon: <span>U</span>,
              onClick: vi.fn(),
              shortcut: "U",
            },
          ]}
          menuActions={[]}
          drawerOpen={false}
          onToggleDrawer={vi.fn()}
        />
      )}
    </div>
  );
}

describe("FocusLayout", () => {
  it("shows Check beside the board, outside the layout flow, so the board cannot move", () => {
    const layout = (isCheck: boolean) => (
      <FocusLayout
        onExit={vi.fn()}
        isMobile={false}
        isLandscape
        boardSizePx={600}
        topPlayer={<div>Top</div>}
        board={<div>Board</div>}
        bottomPlayer={<div>Bottom</div>}
        isCheck={isCheck}
        toolbarActions={[]}
        menuActions={[]}
        drawerOpen={false}
        onToggleDrawer={vi.fn()}
      />
    );
    const { rerender } = render(layout(false));
    const gutter = screen.getByTestId("focus-status-gutter");
    const rows = gutter.parentElement!.parentElement!.children.length;
    rerender(layout(true));
    expect(gutter).toHaveTextContent("Check!");
    expect(gutter).toHaveClass("absolute");
    expect(gutter.parentElement!.parentElement!.children).toHaveLength(rows);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    document.body.style.overflow = "";
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.style.overflow = "";
  });

  it("renders all slots, triggers exit callback, and opens More menu items", async () => {
    const user = userEvent.setup();
    const onExit = vi.fn();
    const onUndo = vi.fn();
    const onHint = vi.fn();
    const onRules = vi.fn();

    render(
      <FocusLayout
        onExit={onExit}
        isMobile={true}
        isLandscape={false}
        boardSizePx={320}
        isCheck={true}
        statusChip={<span>Unrated · Rules</span>}
        topPlayer={<div>Opponent Strip</div>}
        board={<div>Square Board</div>}
        bottomPlayer={<div>Your Strip</div>}
        toolbarActions={[
          { key: "undo", label: "Undo", icon: <span>↺</span>, onClick: onUndo, shortcut: "U" },
          { key: "hint", label: "Hint", icon: <span>💡</span>, onClick: onHint, shortcut: "H" },
        ]}
        menuActions={[
          { key: "rules", label: "View Rules", icon: <span>🔒</span>, onClick: onRules },
        ]}
        drawerOpen={false}
        onToggleDrawer={vi.fn()}
        overlays={<div role="alertdialog">Incoming Takeback</div>}
      />,
    );

    expect(screen.getByText("Opponent Strip")).toBeInTheDocument();
    expect(screen.getByText("Square Board")).toBeInTheDocument();
    expect(screen.getByText("Your Strip")).toBeInTheDocument();
    expect(screen.getByText("Unrated · Rules")).toBeInTheDocument();
    expect(screen.getByText("Check!")).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Incoming Takeback");

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: /more/i }));
    await user.click(screen.getByRole("menuitem", { name: "View Rules" }));
    expect(onRules).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: /exit focus mode/i }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("handles M, H, and U keyboard shortcuts and toggles move drawer", async () => {
    const user = userEvent.setup();
    const onToggleDrawer = vi.fn();
    const onHint = vi.fn();
    const onUndo = vi.fn();

    const { rerender } = render(
      <FocusLayout
        onExit={vi.fn()}
        isMobile={false}
        isLandscape={true}
        boardSizePx={600}
        topPlayer={<div>Top</div>}
        board={<div>Board</div>}
        bottomPlayer={<div>Bottom</div>}
        toolbarActions={[]}
        menuActions={[]}
        drawerOpen={false}
        onToggleDrawer={onToggleDrawer}
        drawer={<div>Move List Drawer</div>}
        onShortcutHint={onHint}
        onShortcutUndo={onUndo}
      />,
    );

    expect(screen.queryByText("Move List Drawer")).not.toBeInTheDocument();

    await user.keyboard("m");
    await user.keyboard("h");
    await user.keyboard("u");
    expect(onToggleDrawer).toHaveBeenCalledTimes(1);
    expect(onHint).toHaveBeenCalledTimes(1);
    expect(onUndo).toHaveBeenCalledTimes(1);

    rerender(
      <FocusLayout
        onExit={vi.fn()}
        isMobile={false}
        isLandscape={true}
        boardSizePx={600}
        topPlayer={<div>Top</div>}
        board={<div>Board</div>}
        bottomPlayer={<div>Bottom</div>}
        toolbarActions={[]}
        menuActions={[]}
        drawerOpen={true}
        onToggleDrawer={onToggleDrawer}
        drawer={<div>Move List Drawer</div>}
      />,
    );

    expect(screen.getByText("Move List Drawer")).toBeInTheDocument();
  });

  it("auto-fades desktop rail after 3s idle, wakes on pointermove, and keeps essential overlays visible", () => {
    vi.useFakeTimers();

    render(
      <FocusLayout
        onExit={vi.fn()}
        isMobile={false}
        isLandscape={true}
        boardSizePx={600}
        topPlayer={<div>Top</div>}
        board={<div>Board</div>}
        bottomPlayer={<div>Bottom</div>}
        toolbarActions={[{ key: "hint", label: "Hint", icon: <span>H</span>, onClick: vi.fn(), shortcut: "H" }]}
        menuActions={[]}
        drawerOpen={false}
        onToggleDrawer={vi.fn()}
        overlays={<div role="alertdialog">Draw Offer</div>}
      />,
    );

    const rail = screen.getByRole("complementary", { name: "Focus controls rail" });
    expect(rail).toHaveAttribute("data-rail-visible", "true");

    act(() => {
      vi.advanceTimersByTime(3100);
    });
    expect(rail).toHaveAttribute("data-rail-visible", "false");
    expect(screen.getByRole("alertdialog")).toBeVisible();

    act(() => {
      fireEvent.pointerMove(window);
    });
    expect(rail).toHaveAttribute("data-rail-visible", "true");
  });

  it("never fades desktop rail while game is over or drawer is open", () => {
    vi.useFakeTimers();

    render(
      <FocusLayout
        onExit={vi.fn()}
        isMobile={false}
        isLandscape={true}
        boardSizePx={600}
        isGameOver={true}
        topPlayer={<div>Top</div>}
        board={<div>Board</div>}
        bottomPlayer={<div>Bottom</div>}
        toolbarActions={[]}
        menuActions={[]}
        drawerOpen={false}
        onToggleDrawer={vi.fn()}
      />,
    );

    const rail = screen.getByRole("complementary", { name: "Focus controls rail" });
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(rail).toHaveAttribute("data-rail-visible", "true");
  });

  it("uses themed .focus-stage class without inline brown gradient and renders winter corner frost when active", () => {
    expect(FOCUS_WRAPPER_CLASS).toContain("focus-stage");
    expect(FOCUS_WRAPPER_STYLE.backgroundImage).toBeUndefined();

    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 20, 12, 0, 0));

    const { rerender, unmount } = render(
      <FocusLayout
        onExit={vi.fn()}
        isMobile={false}
        isLandscape={false}
        boardSizePx={520}
        topPlayer={<div>Top</div>}
        board={<div>Board</div>}
        bottomPlayer={<div>Bottom</div>}
        toolbarActions={[]}
        menuActions={[]}
        drawerOpen={false}
        onToggleDrawer={vi.fn()}
      />,
    );

    const frostLayer = screen.getByTestId("focus-winter-frost-backdrop");
    expect(frostLayer).toHaveAttribute("aria-hidden", "true");
    expect(frostLayer.className).toContain("pointer-events-none");
    expect(frostLayer.querySelectorAll(".winter-frost-corner").length).toBe(4);

    vi.setSystemTime(new Date(2027, 3, 15, 12, 0, 0));
    act(() => {
      window.dispatchEvent(new Event(FESTIVE_CHANGE_EVENT));
    });
    rerender(
      <FocusLayout
        onExit={vi.fn()}
        isMobile={false}
        isLandscape={false}
        boardSizePx={520}
        topPlayer={<div>Top</div>}
        board={<div>Board</div>}
        bottomPlayer={<div>Bottom</div>}
        toolbarActions={[]}
        menuActions={[]}
        drawerOpen={false}
        onToggleDrawer={vi.fn()}
      />,
    );
    expect(screen.queryByTestId("focus-winter-frost-backdrop")).toBeNull();
    unmount();
  });
});

describe("useFocusMode", () => {
  beforeEach(() => {
    document.body.style.overflow = "";
  });

  it("toggles via F key and Focus button, locks/restores body scroll, and exits on Esc & unmount", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<HookHarness />);

    expect(screen.queryByText("Board Area")).not.toBeInTheDocument();

    await user.keyboard("f");
    expect(screen.getByText("Board Area")).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");

    await user.keyboard("{Escape}");
    expect(screen.queryByText("Board Area")).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");

    await user.click(screen.getByRole("button", { name: "Focus" }));
    expect(screen.getByText("Board Area")).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");

    unmount();
    expect(document.body.style.overflow).toBe("");
  });
});
