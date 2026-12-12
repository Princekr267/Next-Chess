import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, screen } from "@testing-library/react";
import { useRoomEntry } from "./useRoomEntry";

const mockGet = vi.fn();

vi.mock("@/lib/http", () => ({
  http: {
    get: (...args: unknown[]) => mockGet(...args),
  },
}));

describe("useRoomEntry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reproduces S2 guard: never stays stuck in loading when dependencies change or abort mid-request", async () => {
    mockGet.mockImplementation((_url: string, opts?: { signal?: AbortSignal }) => {
      return new Promise((_resolve, reject) => {
        opts?.signal?.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError")),
        );
      });
    });

    const { result, rerender } = renderHook(
      ({ isPending, roomCode }: { isPending: boolean; roomCode: string | null }) =>
        useRoomEntry({
          enabled: true,
          roomCode,
          isSessionPending: isPending,
          userId: isPending ? null : "u1",
          activeRoomCode: null,
        }),
      { initialProps: { isPending: false, roomCode: "ABC234" as string | null } },
    );

    expect(result.current.status).toBe("loading");

    // Simulate session revalidating or URL ?room= being stripped mid-request
    rerender({ isPending: true, roomCode: "ABC234" });
    expect(result.current.status).toBe("idle");

    // Simulate roomCode disappearing mid-request (A4 scenario)
    rerender({ isPending: false, roomCode: "ABC234" });
    expect(result.current.status).toBe("loading");
    rerender({ isPending: false, roomCode: null });
    expect(result.current.status).toBe("idle");
  });

  it("after 10 seconds a hung request is not loading and transitions to error with retry", async () => {
    vi.useFakeTimers();

    mockGet.mockImplementation((_url: string, opts?: { signal?: AbortSignal; timeoutMs?: number }) => {
      return new Promise((_resolve, reject) => {
        const timeoutMs = opts?.timeoutMs ?? 10_000;
        const timer = setTimeout(() => {
          reject(new DOMException("Request timed out", "TimeoutError"));
        }, timeoutMs);
        opts?.signal?.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });

    const { result } = renderHook(() =>
      useRoomEntry({
        enabled: true,
        roomCode: "ABC234",
        isSessionPending: false,
        userId: "u1",
        activeRoomCode: null,
      }),
    );

    expect(result.current.status).toBe("loading");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });

    expect(result.current.status).toBe("error");
    expect(result.current.error).toBeTruthy();

    // Retry recovers when server responds
    mockGet.mockResolvedValueOnce({
      data: {
        viewerRole: "visitor",
        preview: {
          code: "ABC234",
          status: "waiting",
          hostName: "Host",
          hostColor: "white",
          timeControl: 300,
          increment: 0,
          hintsLimit: 0,
          takebackLimit: 0,
          hintReveal: "move",
          isUnrated: false,
        },
      },
    });

    await act(async () => {
      result.current.retry();
      await Promise.resolve();
    });

    expect(result.current.status).toBe("ready");
    expect(result.current.data?.kind).toBe("preview");
  });

  it("ignores stale responses from earlier requests (requestId guard)", async () => {
    let resolveFirst!: (val: unknown) => void;
    let resolveSecond!: (val: unknown) => void;

    mockGet
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          }),
      );

    const { result, rerender } = renderHook(
      ({ roomCode }: { roomCode: string }) =>
        useRoomEntry({
          enabled: true,
          roomCode,
          isSessionPending: false,
          userId: "u1",
          activeRoomCode: null,
        }),
      { initialProps: { roomCode: "AAA222" } },
    );

    rerender({ roomCode: "BBB333" });

    // Second request resolves first
    await act(async () => {
      resolveSecond({
        data: {
          viewerRole: "visitor",
          preview: {
            code: "BBB333",
            status: "waiting",
            hostName: "Bob",
            hostColor: "white",
            timeControl: 300,
            increment: 0,
            hintsLimit: 0,
            takebackLimit: 0,
            hintReveal: "move",
            isUnrated: false,
          },
        },
      });
      await Promise.resolve();
    });

    expect(result.current.status).toBe("ready");
    expect(result.current.data?.kind === "preview" && result.current.data.preview.code).toBe(
      "BBB333",
    );

    // Stale first request resolves later — must NOT overwrite BBB333
    await act(async () => {
      resolveFirst({
        data: {
          viewerRole: "visitor",
          preview: {
            code: "AAA222",
            status: "waiting",
            hostName: "Old",
            hostColor: "white",
            timeControl: 300,
            increment: 0,
            hintsLimit: 0,
            takebackLimit: 0,
            hintReveal: "move",
            isUnrated: false,
          },
        },
      });
      await Promise.resolve();
    });

    expect(result.current.data?.kind === "preview" && result.current.data.preview.code).toBe(
      "BBB333",
    );
  });

  it("does not trigger a render loop (bounded render count)", async () => {
    mockGet.mockResolvedValue({
      data: {
        viewerRole: "visitor",
        preview: {
          code: "ABC234",
          status: "waiting",
          hostName: "Host",
          hostColor: "white",
          timeControl: 300,
          increment: 0,
          hintsLimit: 0,
          takebackLimit: 0,
          hintReveal: "move",
          isUnrated: false,
        },
      },
    });

    let renders = 0;
    function Probe() {
      renders += 1;
      const entry = useRoomEntry({
        enabled: true,
        roomCode: "ABC234",
        isSessionPending: false,
        userId: "u1",
        activeRoomCode: null,
      });
      return <div>{entry.status}</div>;
    }

    render(<Probe />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText("ready")).toBeInTheDocument();
    expect(renders).toBeLessThanOrEqual(4);
  });
});
