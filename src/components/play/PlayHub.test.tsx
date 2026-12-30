import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_GAME_SETTINGS } from "@/lib/game-settings";
import { PLAY_MODES, type PlayModeConfig } from "@/lib/play-hub";
import { PlayHub } from "./PlayHub";

const FIVE_MODES: readonly PlayModeConfig[] = [
  ...PLAY_MODES,
  {
    id: "sandbox",
    hash: "sandbox",
    title: "Sandbox",
    shortLine: "Extra slot test",
    description: "Verifies the hub takes any number of modes.",
    href: "/play?mode=sandbox",
    preloadMode: "bot",
    requiresAuth: false,
    art: "clock",
    ctaLabel: "Open Sandbox",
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
  it("renders 4 and 5 mode tabs cleanly with roving-tabindex keyboard nav & hash sync", () => {
    const { rerender } = renderHub();
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(4);

    fireEvent.keyDown(tabs[0]!, { key: "ArrowRight" });
    expect(tabs[1]!.getAttribute("aria-selected")).toBe("true");
    expect(window.location.hash).toBe("#local");

    rerender(
      <PlayHub
        modes={FIVE_MODES}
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
    expect(screen.getAllByRole("tab")).toHaveLength(5);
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

  it("opens puzzles as a mode, with a sliding choice and a difficulty slider", async () => {
    window.history.replaceState(null, "", "/play?mode=puzzles");
    renderHub({ initialModeParam: "puzzles" });
    expect(screen.getByRole("tab", { name: /Puzzles/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("button", { name: /Start .* Match/i })).toBeNull();

    // The panel loads on demand, which takes a while on a busy machine.
    const solo = await screen.findByRole("radio", { name: "On my own" }, { timeout: 4_000 });
    fireEvent.click(solo);
    expect(solo).toHaveAttribute("aria-checked", "true");

    const slider = screen.getByRole("slider", { name: "Difficulty" });
    fireEvent.change(slider, { target: { value: "2" } });
    expect(slider).toHaveAttribute("aria-valuetext", "Advanced, 1700+");
    expect(screen.getByRole("link", { name: /Solve this puzzle/i }).getAttribute("href")).toContain("mode=independent");

    // Another tab clears the old mode from the address, so a reload stays there.
    fireEvent.click(screen.getByRole("tab", { name: /Local Board/i }));
    expect(window.location.search).toBe("");
    expect(window.location.hash).toBe("#local");
  });

  it("shows inline sign-in prompt for Online when signed out", () => {
    renderHub({ initialModeParam: "friend" });
    expect(screen.getByText(/Sign in required for online duels/i)).not.toBeNull();
    expect(screen.getByRole("link", { name: /Sign in to play online/i })).not.toBeNull();
  });

  it("shows Local player names right in front in the core well and launches directly on Start", () => {
    const { onStartOffline } = renderHub({ initialModeParam: "local" });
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
