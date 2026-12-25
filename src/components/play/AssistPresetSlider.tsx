"use client";

import { useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useSound } from "@/components/audio/AudioProvider";
import { ThemedRange } from "@/components/ui/ThemedRange";
import {
  areSettingsEqual,
  BUILTIN_PRESETS,
  cloneSettings,
  resolveActivePresetId,
  type AssistQuota,
  type GameSettings,
  type SavedPreset,
} from "@/lib/game-settings";
import {
  describeAssists,
  presetNotches,
  presetValueText,
  QUOTA_STEP_MAX,
  quotaStepLabel,
  quotaToStep,
  stepToQuota,
} from "@/lib/preset-slider";

function QuotaStepper({
  label,
  quota,
  onChange,
}: {
  label: string;
  quota: AssistQuota;
  onChange: (next: AssistQuota) => void;
}) {
  const step = quotaToStep(quota);
  const button = "play-seg-btn !w-11 !p-0 disabled:opacity-45 disabled:cursor-not-allowed";
  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-2">
      <span className="text-sm font-bold text-[var(--ph-ink)]">{label}</span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label={`Fewer ${label.toLowerCase()}`}
          disabled={step <= 0}
          onClick={() => onChange(stepToQuota(step - 1))}
          className={button}
        >
          <Minus className="w-4 h-4" aria-hidden="true" />
        </button>
        <span
          role="status"
          className="min-w-[74px] text-center text-sm font-black tabular-nums text-[var(--ph-ink)]"
        >
          {quotaStepLabel(step)}
        </span>
        <button
          type="button"
          aria-label={`More ${label.toLowerCase()}`}
          disabled={step >= QUOTA_STEP_MAX}
          onClick={() => onChange(stepToQuota(step + 1))}
          className={button}
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/**
 * One slider for the assist presets. A Custom notch joins when the rules match
 * no preset, or when saved presets exist, and remembers the last custom rules.
 */
export function AssistPresetSlider({
  settings,
  userPresets,
  onApply,
  onDeletePreset,
}: {
  settings: GameSettings;
  userPresets: readonly SavedPreset[];
  onApply: (next: GameSettings) => void;
  onDeletePreset: (id: string) => void;
}) {
  const { playSound } = useSound();
  const builtinIndex = BUILTIN_PRESETS.findIndex(
    (p) => p.id === resolveActivePresetId(settings, []),
  );
  // Chosen Custom rules can happen to equal a preset; the knob still stays put.
  const [chosen, setChosen] = useState(false);
  const isCustom = chosen || builtinIndex < 0;
  const [lastCustom, setLastCustom] = useState<GameSettings | null>(null);
  if (isCustom && settings !== lastCustom) setLastCustom(settings);

  const notches = presetNotches(isCustom || lastCustom !== null || userPresets.length > 0);
  const value = isCustom ? notches.length - 1 : builtinIndex;

  const applyCustom = (next: GameSettings) => {
    setChosen(true);
    onApply(next);
  };
  const moveTo = (index: number) => {
    if (index === value) return;
    playSound("uiClick");
    const preset = BUILTIN_PRESETS[index];
    if (preset) {
      setChosen(false);
      onApply(cloneSettings(preset.settings));
    } else {
      applyCustom(cloneSettings(lastCustom ?? settings));
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <ThemedRange
        label="Assists"
        notches={notches}
        value={value}
        valueText={presetValueText(notches[value].label, settings)}
        onChange={moveTo}
      />
      <p
        data-testid="assist-caption"
        className="text-sm font-semibold text-[var(--ph-ink)] first-letter:uppercase"
      >
        {describeAssists(settings)}
      </p>

      {isCustom && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 play-well-enter">
          <QuotaStepper
            label="Hints"
            quota={settings.hints}
            onChange={(hints) => applyCustom({ ...settings, hints })}
          />
          <QuotaStepper
            label="Undos"
            quota={settings.undo}
            onChange={(undo) => applyCustom({ ...settings, undo })}
          />
        </div>
      )}

      {userPresets.length > 0 && (
        <div role="group" aria-label="Saved presets" className="flex flex-wrap gap-2">
          {userPresets.map((preset) => (
            <div key={preset.id} className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-pressed={isCustom && areSettingsEqual(preset.settings, settings)}
                onClick={() => applyCustom(cloneSettings(preset.settings))}
                className="play-seg-btn"
              >
                {preset.name}
              </button>
              <button
                type="button"
                aria-label={`Delete preset ${preset.name}`}
                onClick={() => onDeletePreset(preset.id)}
                className="min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center text-[var(--ph-muted)] hover:text-[var(--ph-ink)] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
