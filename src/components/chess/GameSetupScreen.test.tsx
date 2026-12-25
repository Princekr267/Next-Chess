import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  BUILTIN_PRESETS,
  SETTINGS_STORAGE_KEY,
  SETTINGS_STORAGE_VERSION,
} from "@/lib/game-settings";
import { GameSetupScreen, type GameSetupResult } from "./GameSetupScreen";
import { useGameSettings } from "./useGameSettings";

function SetupHarness({
  variant = "bot",
  onStart,
  onClose = vi.fn(),
}: {
  variant?: "bot" | "local" | "online";
  onStart: (res: GameSetupResult, saveAsDefault: boolean) => void;
  onClose?: () => void;
}) {
  const { settings, userPresets, isLoaded, saveDefaultSettings, saveCurrentAsPreset, deletePreset } =
    useGameSettings();

  return (
    <GameSetupScreen
      variant={variant}
      savedSettings={settings}
      isLoaded={isLoaded}
      userPresets={userPresets}
      onStart={(res, saveAsDefault) => {
        if (saveAsDefault) {
          saveDefaultSettings(res.settings);
        }
        onStart(res, saveAsDefault);
      }}
      onSavePreset={saveCurrentAsPreset}
      onDeletePreset={deletePreset}
      onClose={onClose}
    />
  );
}

describe("GameSetupScreen", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("opens prefilled from saved default without overwriting storage", async () => {
    const expert = BUILTIN_PRESETS.find((p) => p.id === "expert")!.settings;
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ version: SETTINGS_STORAGE_VERSION, lastUsed: expert, presets: [] }),
    );

    const onStart = vi.fn();
    render(<SetupHarness onStart={onStart} />);

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/Hints off · Undo off/i);
    });
  });

  it("selects presets exclusively via the range slider and distinguishes 'Play (this game only)' vs 'Save as default & play'", async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();

    render(<SetupHarness onStart={onStart} />);

    // Preset buttons should not exist — only range movement selects presets
    expect(screen.queryByRole("button", { name: "Learner" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Standard" })).not.toBeInTheDocument();
    // The one "Expert" button is the bot strength, which shares the preset's name.
    expect(screen.getAllByRole("button", { name: "Expert" })).toHaveLength(1);

    // Slider has 4 stops (0 = Custom, 1 = Learner, 2 = Standard, 3 = Expert)
    const presetSlider = screen.getByLabelText("Assist preset level");
    expect(presetSlider).toHaveAttribute("min", "0");
    expect(presetSlider).toHaveAttribute("max", "3");
    expect(presetSlider).toHaveValue("2");

    // Move slider to Expert (index 3) -> updates draft & summary line immediately
    fireEvent.change(presetSlider, { target: { value: "3" } });
    expect(screen.getByRole("status")).toHaveTextContent(/Hints off · Undo off/i);

    // 1) "Play (this game only)" MUST NOT overwrite saved default (which stays Standard = 3 hints)
    await user.click(screen.getByRole("button", { name: /play \(this game only\)/i }));
    expect(onStart).toHaveBeenLastCalledWith(
      expect.objectContaining({
        settings: expect.objectContaining({
          hints: expect.objectContaining({ mode: "off" }),
          undo: expect.objectContaining({ mode: "off" }),
        }),
      }),
      false,
    );
    expect(window.localStorage.getItem(SETTINGS_STORAGE_KEY)).toBeNull();

    // 2) "Save as default & play" saves Expert as the default in localStorage
    await user.click(screen.getByRole("button", { name: /save as default & play/i }));
    expect(onStart).toHaveBeenLastCalledWith(expect.anything(), true);
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY)!);
    expect(saved.lastUsed.hints.mode).toBe("off");
    expect(saved.lastUsed.undo.mode).toBe("off");
  });

  it("resets draft back to defaults when Reset to defaults is clicked", async () => {
    const user = userEvent.setup();
    render(<SetupHarness onStart={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Assist preset level"), { target: { value: "3" } });
    await user.click(screen.getByRole("button", { name: "Hard" }));
    expect(screen.getByRole("status")).toHaveTextContent(/Hard bot · White · Hints off/i);

    await user.click(screen.getByRole("button", { name: /reset to defaults/i }));
    expect(screen.getByRole("status")).toHaveTextContent(
      /Medium bot · White · 3 hints · 3 undos/i,
    );
    expect(screen.getByLabelText("Assist preset level")).toHaveValue("2");
  });

  it("closes cleanly on Escape and falls back safely on corrupt localStorage JSON", async () => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, "{corrupt json!!");
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(<SetupHarness onStart={vi.fn()} onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent(/3 hints · 3 undos/i);
    });

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("enforces online variant rules (hides Unlimited & local Assists, displays Unrated/Rated badge)", async () => {
    render(<SetupHarness variant="online" onStart={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    expect(screen.queryByRole("radio", { name: "Unlimited" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Assists$/i })).not.toBeInTheDocument();
    expect(screen.getByText("Unrated")).toBeInTheDocument();

    // In online variant, stops are Custom (0), Standard (1), Expert (2)
    fireEvent.change(screen.getByLabelText("Assist preset level"), { target: { value: "2" } });
    expect(screen.getByText("Rated")).toBeInTheDocument();
  });

  it("moves slider to Custom (index 0) and updates badge when tweaked or slid to Custom", async () => {
    const user = userEvent.setup();
    render(<SetupHarness onStart={vi.fn()} />);

    const badge = screen.getByTestId("active-preset-badge");
    const presetSlider = screen.getByLabelText("Assist preset level");
    await waitFor(() => {
      expect(badge).toHaveTextContent("Standard");
      expect(presetSlider).toHaveValue("2");
    });

    await user.click(screen.getByRole("button", { name: "Increase Hints limit" }));
    expect(screen.getByTestId("active-preset-badge")).toHaveTextContent("Custom");
    expect(presetSlider).toHaveValue("0");

    // Moving to Learner (1) updates badge to Learner, then back left to Custom (0) restores custom snapshot
    fireEvent.change(presetSlider, { target: { value: "1" } });
    expect(screen.getByTestId("active-preset-badge")).toHaveTextContent("Learner");
    fireEvent.change(presetSlider, { target: { value: "0" } });
    expect(screen.getByTestId("active-preset-badge")).toHaveTextContent("Custom");
  });

  it("drives preset, bot strength, hints, and undo choices via native range sliders", async () => {
    render(<SetupHarness onStart={vi.fn()} />);

    const presetSlider = await screen.findByLabelText("Assist preset level");
    expect(presetSlider).toHaveAttribute("type", "range");
    // Standard is index 2 -> moves to index 3 (Expert)
    fireEvent.change(presetSlider, { target: { value: "3" } });
    expect(screen.getByTestId("active-preset-badge")).toHaveTextContent("Expert");
    expect(screen.getByRole("status")).toHaveTextContent(/Hints off/i);

    // Move preset back to Standard (index 2) where Limited hints & undos are visible
    fireEvent.change(presetSlider, { target: { value: "2" } });
    expect(screen.getByTestId("active-preset-badge")).toHaveTextContent("Standard");

    // Change bot strength slider to Expert (index 4)
    const botSlider = screen.getByLabelText("Bot strength level");
    expect(botSlider).toHaveAttribute("type", "range");
    fireEvent.change(botSlider, { target: { value: "4" } });
    expect(screen.getByRole("status")).toHaveTextContent(/Expert bot/i);

    // Adjust Hints & Undo range sliders -> moves preset to Custom (0)
    const hintsSlider = screen.getByLabelText("Hints count slider");
    const undoSlider = screen.getByLabelText("Undo / Takeback count slider");
    fireEvent.change(hintsSlider, { target: { value: "2" } });
    fireEvent.change(undoSlider, { target: { value: "1" } });

    expect(screen.getByRole("status")).toHaveTextContent(/2 hints · 1 undo/i);
    expect(presetSlider).toHaveValue("0");
  });

  it("scopes setup-form scroll locking to mobile so scrolling inside the form on desktop scrolls the page", async () => {
    render(<SetupHarness onStart={vi.fn()} />);

    const body = await screen.findByTestId("setup-scroll-body");
    const classes = body.className.split(/\s+/);

    expect(classes).toContain("min-h-0");
    expect(classes).toContain("max-sm:overflow-y-auto");
    expect(classes).toContain("max-sm:overscroll-contain");
    expect(classes).toContain("sm:overflow-visible");
    expect(classes).toContain("sm:overscroll-auto");
    expect(classes).not.toContain("overflow-y-auto");
    expect(classes).not.toContain("overscroll-contain");
    expect(classes).not.toContain("[transform:translateZ(0)]");
  });
});
