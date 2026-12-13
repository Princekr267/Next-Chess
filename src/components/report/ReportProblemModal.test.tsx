import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { REPORT_SUBMIT_TIMEOUT_MS, ReportProblemModal } from "./ReportProblemModal";

let mockSession: { user: { id: string; name: string } } | null = null;

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: mockSession, isPending: false }),
  },
}));

describe("ReportProblemModal (R2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSession = null;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows validation FieldErrors, privacy note, and guest screenshot notice", () => {
    render(
      <ReportProblemModal
        isOpen
        initialContext={{ mode: "bot", path: "/play" }}
        onClose={vi.fn()}
      />,
    );

    expect(
      screen.getByText(/Screenshots can contain personal information/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Sign in to attach screenshots/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Send Report/i }));
    expect(screen.getByText(/at least 5 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/at least 10 characters/i)).toBeInTheDocument();
  });

  it("keeps user text and shows Retry, Copy, and mailto fallback on 502 email failure", async () => {
    mockSession = { user: { id: "u1", name: "Alice" } };
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: "Could not deliver your report right now.", retryable: true }),
        { status: 502 },
      ),
    );

    render(
      <ReportProblemModal
        isOpen
        initialContext={{ mode: "friend", roomCode: "ABC234" }}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Title/i), {
      target: { value: "Timer froze on promotion" },
    });
    fireEvent.change(screen.getByLabelText(/Description/i), {
      target: { value: "When I promoted a pawn, the clock stopped ticking." },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Send Report/i }));
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveTextContent(/Could not deliver/i);
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Copy my report/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Email App/i })).toHaveAttribute(
      "href",
      expect.stringMatching(/^mailto:\?subject=.*body=/),
    );
    // Form contents preserved
    expect((screen.getByLabelText(/Title/i) as HTMLInputElement).value).toBe(
      "Timer froze on promotion",
    );
  });

  it("never spins past 30 seconds (fake timers) and transitions to error with Retry", async () => {
    vi.useFakeTimers();

    vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
      const signal = init?.signal as AbortSignal | undefined;
      return new Promise((_resolve, reject) => {
        signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });

    render(<ReportProblemModal isOpen onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/Title/i), {
      target: { value: "Hung network request" },
    });
    fireEvent.change(screen.getByLabelText(/Description/i), {
      target: { value: "Testing that submit times out after 30 seconds." },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Send Report/i }));
    });

    expect(screen.getByRole("button", { name: /Sending.../i })).toBeDisabled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REPORT_SUBMIT_TIMEOUT_MS);
    });

    expect(screen.queryByRole("button", { name: /Sending.../i })).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent(/timed out after 30 seconds/i);
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
  });

  it("shows reference ID on 201 success", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ ref: "NC-A7K2P9" }), { status: 201 }),
    );

    render(<ReportProblemModal isOpen onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/Title/i), {
      target: { value: "Suggestion for sound" },
    });
    fireEvent.change(screen.getByLabelText(/Description/i), {
      target: { value: "Add a soft wooden click sound when pieces move." },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Send Report/i }));
    });

    expect(screen.getByTestId("report-success-ref")).toHaveTextContent("NC-A7K2P9");
  });
});
