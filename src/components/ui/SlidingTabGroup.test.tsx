import { describe, it, expect, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React, { useState } from "react";
import { SlidingTabGroup } from "./SlidingTabGroup";

function TabHarness() {
  const [tab, setTab] = useState<"create" | "join">("create");
  return (
    <SlidingTabGroup activeKey={tab} data-testid="tabs" variant="clay">
      <button
        type="button"
        data-slide-key="create"
        data-slide-active={tab === "create" ? "true" : "false"}
        onClick={() => setTab("create")}
      >
        Create New Room
      </button>
      <button
        type="button"
        data-slide-key="join"
        data-slide-active={tab === "join" ? "true" : "false"}
        onClick={() => setTab("join")}
      >
        Join with Code
      </button>
    </SlidingTabGroup>
  );
}

describe("SlidingTabGroup", () => {
  beforeEach(() => {
    // Default jsdom offsets are 0; override per test when measuring
  });

  it("positions CSS variables on mount and slides when active tab changes", async () => {
    const user = userEvent.setup();
    const { container } = render(<TabHarness />);
    const group = screen.getByTestId("tabs");
    const buttons = container.querySelectorAll<HTMLButtonElement>("[data-slide-key]");

    Object.defineProperty(group, "getBoundingClientRect", {
      value: () => ({ left: 0, top: 0, width: 320, height: 48 }),
    });
    Object.defineProperty(buttons[0], "offsetWidth", { value: 150, configurable: true });
    Object.defineProperty(buttons[0], "offsetHeight", { value: 44, configurable: true });
    Object.defineProperty(buttons[0], "getBoundingClientRect", {
      value: () => ({ left: 6, top: 2, width: 150, height: 44 }),
    });
    Object.defineProperty(buttons[1], "offsetWidth", { value: 150, configurable: true });
    Object.defineProperty(buttons[1], "offsetHeight", { value: 44, configurable: true });
    Object.defineProperty(buttons[1], "getBoundingClientRect", {
      value: () => ({ left: 164, top: 2, width: 150, height: 44 }),
    });

    await user.click(screen.getByRole("button", { name: "Join with Code" }));

    await waitFor(() => {
      expect(group.dataset.slidePositioned).toBe("true");
      expect(group.style.getPropertyValue("--ind-x")).toBe("164px");
      expect(group.style.getPropertyValue("--ind-w")).toBe("150px");
    });

    await user.click(screen.getByRole("button", { name: "Create New Room" }));
    await waitFor(() => {
      expect(group.style.getPropertyValue("--ind-x")).toBe("6px");
    });
  });

  it("stays non-positioned in zero-size environments without crashing", () => {
    render(<TabHarness />);
    const group = screen.getByTestId("tabs");
    expect(group.dataset.slidePositioned).toBeUndefined();
    expect(screen.getByRole("button", { name: "Create New Room" })).toHaveAttribute(
      "data-slide-active",
      "true",
    );
  });
});
