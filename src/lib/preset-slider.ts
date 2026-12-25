import {
  ASSIST_LIMIT_MAX,
  BUILTIN_PRESETS,
  clampAssistLimit,
  type AssistQuota,
  type GameSettings,
} from "./game-settings";

export type PresetNotchId = (typeof BUILTIN_PRESETS)[number]["id"] | "custom";

export interface PresetNotch {
  id: PresetNotchId;
  label: string;
}

/** Slider positions in order; Custom joins as a fourth only when it is needed. */
export function presetNotches(withCustom: boolean): PresetNotch[] {
  const notches: PresetNotch[] = BUILTIN_PRESETS.map(({ id, label }) => ({ id, label }));
  if (withCustom) notches.push({ id: "custom", label: "Custom" });
  return notches;
}

function countText(quota: AssistQuota, one: string): string {
  if (quota.mode === "off") return `no ${one}s`;
  if (quota.mode === "unlimited") return `unlimited ${one}s`;
  const n = clampAssistLimit(quota.limit);
  return `${n} ${one}${n === 1 ? "" : "s"}`;
}

/** Exact effect of a set of rules, such as "3 hints, 3 undos". */
export function describeAssists(settings: GameSettings): string {
  const { hints, undo } = settings;
  const text =
    hints.mode === "unlimited" && undo.mode === "unlimited"
      ? "unlimited hints and undos"
      : `${countText(hints, "hint")}, ${countText(undo, "undo")}`;
  const helpers = [settings.showLegalMoves, settings.highlightLastMove, settings.showEngineEval];
  if (helpers.every(Boolean)) return text;
  return `${text}, ${helpers.some(Boolean) ? "some " : ""}board helpers off`;
}

export function presetValueText(label: string, settings: GameSettings): string {
  return `${label}: ${describeAssists(settings)}`;
}

/** One stepper covers every choice: Off, then 1 to 20, then Unlimited. */
export const QUOTA_STEP_MAX = ASSIST_LIMIT_MAX + 1;

export function quotaToStep(quota: AssistQuota): number {
  if (quota.mode === "off") return 0;
  return quota.mode === "unlimited" ? QUOTA_STEP_MAX : clampAssistLimit(quota.limit);
}

export function stepToQuota(step: number): AssistQuota {
  if (step <= 0) return { mode: "off", limit: 1 };
  if (step >= QUOTA_STEP_MAX) return { mode: "unlimited", limit: 3 };
  return { mode: "limited", limit: step };
}

export function quotaStepLabel(step: number): string {
  if (step <= 0) return "Off";
  return step >= QUOTA_STEP_MAX ? "Unlimited" : String(step);
}
