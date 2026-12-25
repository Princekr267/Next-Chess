import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_GAME_SETTINGS,
  type GameSettings,
  type SavedPreset,
} from "@/lib/game-settings";
import { AssistPresetSlider } from "./AssistPresetSlider";
import { PlayHub } from "./PlayHub";

const FIVE: GameSettings = { ...DEFAULT_GAME_SETTINGS, hints: { mode: "limited", limit: 5 } };
const SAVED: SavedPreset[] = [{ id: "user-1", name: "Weekend", settings: FIVE }];

function Harness({ initial = DEFAULT_GAME_SETTINGS, saved = [] as SavedPreset[] }) {
  const [settings, setSettings] = useState(initial);
  const [presets, setPresets] = useState(saved);
  return (
    <AssistPresetSlider
      settings={settings}
      userPresets={presets}
      onApply={setSettings}
      onDeletePreset={(id) => setPresets((list) => list.filter((p) => p.id !== id))}
    />
  );
}
const slider = () => screen.getByRole("slider", { name: "Assists" });
const slide = (value: number) => fireEvent.change(slider(), { target: { value: String(value) } });

describe("AssistPresetSlider", () => {
  afterEach(() => {
    delete document.documentElement.dataset.theme;
  });

  it("is a native range with three notches and spoken values", () => {
    render(<Harness />);
    expect(slider()).toHaveAttribute("type", "range");
    expect(slider()).toHaveAttribute("max", "2");
    expect(slider()).toHaveAttribute("step", "1");
    expect(slider()).toHaveAttribute("aria-valuetext", "Standard: 3 hints, 3 undos");
    slide(0);
    expect(slider()).toHaveAttribute("aria-valuetext", "Learner: unlimited hints and undos");
    slide(2);
    expect(slider()).toHaveAttribute(
      "aria-valuetext",
      "Expert: no hints, no undos, board helpers off",
    );
    expect(screen.getByTestId("assist-caption")).toHaveTextContent("no hints, no undos");
  });

  it("is the only keyboard stop for its notches, and labels work by pointer", () => {
    const { container } = render(<Harness />);
    slider().focus();
    expect(slider()).toHaveFocus();
    const labels = [...container.querySelectorAll<HTMLButtonElement>(".themed-range-label")];
    expect(labels.map((l) => l.textContent)).toEqual(["Learner", "Standard", "Expert"]);
    expect(labels.every((l) => l.tabIndex === -1)).toBe(true);
    fireEvent.click(labels[2]);
    expect(slider()).toHaveValue("2");
  });

  it("adds Custom for custom rules, and remembers them after a visit elsewhere", () => {
    render(<Harness initial={FIVE} />);
    expect(slider()).toHaveAttribute("max", "3");
    expect(slider()).toHaveValue("3");
    slide(1);
    expect(screen.queryByRole("group", { name: "Hints" })).toBeNull();
    slide(3);
    expect(slider()).toHaveAttribute("aria-valuetext", "Custom: 5 hints, 3 undos");
  });

  it("steps hints and undos without the knob leaving Custom", () => {
    render(<Harness initial={FIVE} />);
    const hints = within(screen.getByRole("group", { name: "Hints" }));
    fireEvent.click(hints.getByRole("button", { name: "Fewer hints" }));
    fireEvent.click(hints.getByRole("button", { name: "Fewer hints" }));
    // 3 and 3 equals Standard, but the player is still editing Custom.
    expect(slider()).toHaveValue("3");
    expect(slider()).toHaveAttribute("aria-valuetext", "Custom: 3 hints, 3 undos");
    for (let i = 0; i < 3; i += 1) {
      fireEvent.click(hints.getByRole("button", { name: "Fewer hints" }));
    }
    expect(hints.getByRole("status")).toHaveTextContent("Off");
    expect(hints.getByRole("button", { name: "Fewer hints" })).toBeDisabled();
  });

  it("offers saved presets as chips that move the knob to Custom", () => {
    render(<Harness saved={SAVED} />);
    expect(slider()).toHaveAttribute("max", "3");
    const chip = screen.getByRole("button", { name: "Weekend" });
    expect(chip).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(slider()).toHaveValue("3");
    fireEvent.click(screen.getByRole("button", { name: "Delete preset Weekend" }));
    expect(screen.queryByRole("group", { name: "Saved presets" })).toBeNull();
  });

  it.each(["classic", "frost", "monsoon", "summer"])("renders under %s", (theme) => {
    document.documentElement.dataset.theme = theme;
    const { container } = render(<Harness />);
    expect(slider()).toBeInTheDocument();
    expect(container.querySelectorAll(".themed-range-knob")).toHaveLength(1);
    expect(container.querySelectorAll(".themed-range-mark")).toHaveLength(3);
  });

  it("Reset in the Play Hub returns to three notches on Standard", () => {
    render(
      <PlayHub
        session={null}
        isSessionPending={false}
        savedSettings={FIVE}
        userPresets={[]}
        onSavePreset={() => ({ ok: true, savedName: "Test" })}
        onDeletePreset={() => {}}
        onStartOffline={() => {}}
        onRoomReady={() => {}}
      />,
    );
    expect(slider()).toHaveValue("3");
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(slider()).toHaveValue("1");
    expect(slider()).toHaveAttribute("max", "2");
    expect(screen.queryByRole("button", { name: "Master" })).toBeNull();
  });
});
