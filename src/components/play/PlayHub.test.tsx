import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_GAME_SETTINGS } from "@/lib/game-settings";
import { PLAY_MODES, type PlayModeConfig } from "@/lib/play-hub";
import { PlayHub } from "./PlayHub";

const FOUR_MODES: readonly PlayModeConfig[] = [
  ...PLAY_MODES,
  {
    id: "puzzle",
    hash: "puzzle",
    title: "Puzzles",
    shortLine: "Daily tactics",
    description: "Timed tactical motifs.",
    href: "/play?mode=puzzle",
    preloadMode: "bot",
    requiresAuth: false,
    art: "clock",
    ctaLabel: "Start Puzzles",
    options: { kind: "bot" },
  },
];

function renderHub(overrides?: Partial<React.ComponentProps<typeof PlayHub>>) {
  const onStartOffline = vi.fn();
  const onRoomReady = vi.fn();
  const utils = render(
    <PlayHub
      session={null}
      isSessionPending={false}
      savedSettings={DEFAULT_GAME_SETTINGS}
      userPresets={[]}
      onSavePreset={() => ({ ok: true, savedName: "Test" })}
      onDeletePreset={() => {}}
      onStartOffline={onStartOffline}
      onRoomReady={onRoomReady}
      {...overrides}
    />,
  );
  return { ...utils, onStartOffline, onRoomReady };
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/play");
});

describe("PlayHub (/play)", () => {
  it("renders 3 and 4 mode tabs cleanly with roving-tabindex keyboard nav & hash sync", () => {
    const { rerender } = renderHub();
    const tabs3 = screen.getAllByRole("tab");
    expect(tabs3).toHaveLength(3);

    fireEvent.keyDown(tabs3[0]!, { key: "ArrowRight" });
    expect(tabs3[1]!.getAttribute("aria-selected")).toBe("true");
    expect(window.location.hash).toBe("#local");

    rerender(
      <PlayHub
        modes={FOUR_MODES}
        session={null}
        isSessionPending={false}
        savedSettings={DEFAULT_GAME_SETTINGS}
        userPresets={[]}
        onSavePreset={() => ({ ok: true, savedName: "Test" })}
        onDeletePreset={() => {}}
        onStartOffline={vi.fn()}
        onRoomReady={vi.fn()}
      />,
    );
    expect(screen.getAllByRole("tab")).toHaveLength(4);
  });

  it("updates live preview when flipping side in Bot and rotating top strip in Local", () => {
    renderHub();
    fireEvent.click(screen.getByRole("button", { name: "Black" }));
    expect(
      screen.getByRole("img", { name: /Chessboard preview oriented for Black/i }),
    ).not.toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: /Local Board/i }));
    const toggle = screen.getByRole("switch");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText(/Top strip rotated 180°/i)).not.toBeNull();
  });

  it("shows inline sign-in prompt for Online when signed out", () => {
    renderHub({ initialModeParam: "friend" });
    expect(screen.getByText(/Sign in required for online duels/i)).not.toBeNull();
    expect(screen.getByRole("link", { name: /Sign in to play online/i })).not.toBeNull();
  });

  it("keeps Local player names inside the expandable Assists & Rules well and launches directly on Start", () => {
    const { onStartOffline } = renderHub({ initialModeParam: "local" });
    expect(screen.queryByLabelText(/Player 1/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Assists & Rules/i }));
    fireEvent.change(screen.getByLabelText(/Player 1/i), { target: { value: "Alice" } });
    fireEvent.change(screen.getByLabelText(/Player 2/i), { target: { value: "Bob" } });

    fireEvent.click(screen.getByRole("button", { name: /Start Local Match/i }));
    expect(onStartOffline).toHaveBeenCalledTimes(1);
    expect(onStartOffline.mock.calls[0]![0]).toMatchObject({
      mode: "local",
      playerOne: "Alice",
      playerTwo: "Bob",
    });
  });
});
