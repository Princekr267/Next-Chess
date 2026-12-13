import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider, useToast } from "./toast";

function ToastTester() {
  const toast = useToast();
  return (
    <div>
      <button type="button" onClick={() => toast.success("Saved!")}>
        trigger-success
      </button>
      <button
        type="button"
        onClick={() => toast.success("Quick!", { durationMs: 30 })}
      >
        trigger-quick
      </button>
      <button
        type="button"
        onClick={() => toast.error("Failed!", { description: "Try again later." })}
      >
        trigger-error
      </button>
      <button
        type="button"
        onClick={() => {
          toast.info("One");
          toast.info("Two");
          toast.info("Three");
          toast.info("Four");
          toast.info("Five");
        }}
      >
        trigger-many
      </button>
    </div>
  );
}

describe("ToastProvider", () => {

  it("renders success and error toasts and allows dismissing", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastTester />
      </ToastProvider>,
    );

    await user.click(screen.getByText("trigger-success"));
    expect(screen.getByText("Saved!")).toBeInTheDocument();

    await user.click(screen.getByText("trigger-error"));
    expect(screen.getByText("Failed!")).toBeInTheDocument();
    expect(screen.getByText("Try again later.")).toBeInTheDocument();

    const dismissButtons = screen.getAllByRole("button", { name: "Dismiss notification" });
    await user.click(dismissButtons[0]);
    await waitFor(() => {
      expect(screen.queryByText("Saved!")).not.toBeInTheDocument();
    });
  });

  it("auto-dismisses toasts after their timeout", async () => {
    vi.useFakeTimers();
    try {
      render(
        <ToastProvider>
          <ToastTester />
        </ToastProvider>,
      );

      fireEvent.click(screen.getByText("trigger-quick"));
      expect(screen.getByText("Quick!")).toBeInTheDocument();

      await act(async () => {
        vi.advanceTimersByTime(50);
      });
      expect(screen.queryByText("Quick!")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("caps visible toasts at 4", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastTester />
      </ToastProvider>,
    );

    await user.click(screen.getByText("trigger-many"));

    expect(screen.queryByText("One")).not.toBeInTheDocument();
    expect(screen.getByText("Two")).toBeInTheDocument();
    expect(screen.getByText("Five")).toBeInTheDocument();
  });
});
