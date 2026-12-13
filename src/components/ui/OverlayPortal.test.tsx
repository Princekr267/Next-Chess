import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fs from "node:fs";
import path from "node:path";
import React, { useState } from "react";
import { OverlayPortal } from "./OverlayPortal";
import { ToastProvider, useToast } from "./toast";
import { ReportProblemProvider, useReportProblem } from "@/components/report/ReportProblemProvider";
import { FocusLayout, FOCUS_WRAPPER_CLASS } from "@/components/chess/FocusLayout";
import { getOverlayContainer, acquireBodyScrollLock } from "@/lib/overlay";

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: null, isPending: false }),
  },
}));

describe("OverlayPortal, z-index scale, and Focus fullscreen integration (F1)", () => {
  let fsElementMock: Element | null = null;

  beforeEach(() => {
    fsElementMock = null;
    document.body.style.overflow = "";
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => fsElementMock,
    });
  });

  afterEach(() => {
    fsElementMock = null;
    document.body.style.overflow = "";
  });

  it("returns fullscreenElement when active and re-parents OverlayPortal on fullscreenchange", () => {
    expect(getOverlayContainer()).toBe(document.body);

    const fsHost = document.createElement("div");
    fsHost.setAttribute("data-testid", "fs-host");
    document.body.appendChild(fsHost);

    render(
      <OverlayPortal>
        <div data-testid="portaled-node">Inside Portal</div>
      </OverlayPortal>,
    );

    const node = screen.getByTestId("portaled-node");
    expect(document.body.contains(node)).toBe(true);
    expect(fsHost.contains(node)).toBe(false);

    act(() => {
      fsElementMock = fsHost;
      document.dispatchEvent(new Event("fullscreenchange"));
    });

    expect(getOverlayContainer()).toBe(fsHost);
    expect(fsHost.contains(screen.getByTestId("portaled-node"))).toBe(true);

    act(() => {
      fsElementMock = null;
      document.dispatchEvent(new Event("fullscreenchange"));
    });

    expect(getOverlayContainer()).toBe(document.body);
    expect(fsHost.contains(screen.getByTestId("portaled-node"))).toBe(false);
    fsHost.remove();
  });

  it("opens Report from Focus More menu inside fullscreen container, locks background inert/scroll, closes on Esc without exiting Focus, and restores focus to More button", async () => {
    const user = userEvent.setup();
    const onExitFocus = vi.fn();

    function FocusHarness() {
      const { openReport } = useReportProblem();
      const toast = useToast();
      const [fsNode, setFsNode] = useState<HTMLDivElement | null>(null);

      // Simulate active fullscreen wrapper & ref-counted Focus scroll lock
      React.useEffect(() => {
        if (!fsNode) return;
        fsElementMock = fsNode;
        document.dispatchEvent(new Event("fullscreenchange"));
        const releaseFocusLock = acquireBodyScrollLock();
        return () => {
          releaseFocusLock();
          fsElementMock = null;
          document.dispatchEvent(new Event("fullscreenchange"));
        };
      }, [fsNode]);

      return (
        <div ref={setFsNode} data-testid="focus-fs-root" className={FOCUS_WRAPPER_CLASS}>
          <FocusLayout
            onExit={onExitFocus}
            isMobile={false}
            isLandscape={true}
            boardSizePx={520}
            topPlayer={<div>Top</div>}
            board={<div>Board</div>}
            bottomPlayer={<div>Bottom</div>}
            toolbarActions={[
              {
                key: "toast",
                label: "Notify",
                icon: <span>N</span>,
                onClick: () => toast.info("Focus toast visible"),
              },
            ]}
            menuActions={[
              {
                key: "report",
                label: "Report a problem",
                icon: <span>R</span>,
                onClick: () => openReport({ mode: "local" }),
              },
            ]}
            drawerOpen={false}
            onToggleDrawer={vi.fn()}
          />
        </div>
      );
    }

    render(
      <ToastProvider>
        <ReportProblemProvider>
          <FocusHarness />
        </ReportProblemProvider>
      </ToastProvider>,
    );

    const fsRoot = screen.getByTestId("focus-fs-root");
    expect(document.body.style.overflow).toBe("hidden");

    // Toast inside Focus renders inside fullscreen element
    await user.click(screen.getByRole("button", { name: "Notify" }));
    const toastEl = screen.getByText("Focus toast visible");
    expect(fsRoot.contains(toastEl)).toBe(true);

    // Open More -> Report a problem
    const moreBtn = screen.getByRole("button", { name: "More options" });
    await user.click(moreBtn);
    await user.click(screen.getByRole("menuitem", { name: "Report a problem" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();
    // Critical: Report modal MUST render inside active fullscreen container
    expect(fsRoot.contains(dialog)).toBe(true);
    // Focus layout content sibling inside fsRoot becomes inert while modal is open
    const focusLayoutEl = fsRoot.querySelector('[data-focus-layout="desktop"]') as HTMLElement;
    expect(focusLayoutEl.inert).toBe(true);
    expect(document.body.style.overflow).toBe("hidden");

    // Pressing Escape closes the Report dialog (NOT Focus mode) and returns focus to More button
    await act(async () => {
      fireEvent.keyDown(document, { key: "Escape" });
      fireEvent.keyDown(window, { key: "Escape" });
    });

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(onExitFocus).not.toHaveBeenCalled();
    expect(focusLayoutEl.inert).toBe(false);
    // Ref-counted body scroll lock stays active because Focus mode is still open
    expect(document.body.style.overflow).toBe("hidden");
    expect(document.activeElement).toBe(moreBtn);
  });

  it("enforces the single CSS variable z-index scale with no hardcoded overlay z-indexes", () => {
    const componentsDir = path.join(process.cwd(), "src", "components");
    const files: string[] = [];

    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith(".tsx") && !entry.name.endsWith(".test.tsx")) {
          files.push(full);
        }
      }
    }
    walk(componentsDir);

    const violations: string[] = [];
    const forbiddenZPattern = /\bz-(?:40|50|\[\d+\])\b/;

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      const lines = content.split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (forbiddenZPattern.test(line)) {
          violations.push(`${path.relative(process.cwd(), file)}:${idx + 1}: ${line.trim()}`);
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
