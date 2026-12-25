import { describe, expect, it } from "vitest";
import { BUILTIN_PRESETS } from "./game-settings";
import {
  describeAssists,
  presetNotches,
  presetValueText,
  QUOTA_STEP_MAX,
  quotaStepLabel,
  quotaToStep,
  stepToQuota,
} from "./preset-slider";

const [learner, standard, expert] = BUILTIN_PRESETS.map((p) => p.settings);

describe("preset slider", () => {
  it("maps positions to Learner, Standard, Expert and, when needed, Custom", () => {
    expect(presetNotches(false).map((n) => n.id)).toEqual(["learner", "standard", "expert"]);
    expect(presetNotches(true).map((n) => n.label)).toEqual(["Learner", "Standard", "Expert", "Custom"]);
  });

  it("states the exact numbers", () => {
    expect(describeAssists(learner)).toBe("unlimited hints and undos");
    expect(presetValueText("Standard", standard)).toBe("Standard: 3 hints, 3 undos");
    expect(describeAssists(expert)).toBe("no hints, no undos, board helpers off");
    expect(
      describeAssists({
        ...standard,
        hints: { mode: "limited", limit: 1 },
        undo: { mode: "unlimited", limit: 3 },
        showEngineEval: false,
      }),
    ).toBe("1 hint, unlimited undos, some board helpers off");
  });

  it("walks a stepper from Off through 20 to Unlimited and back", () => {
    for (let step = 0; step <= QUOTA_STEP_MAX; step += 1) {
      expect(quotaToStep(stepToQuota(step))).toBe(step);
    }
    expect([0, 7, QUOTA_STEP_MAX].map(quotaStepLabel)).toEqual(["Off", "7", "Unlimited"]);
  });
});
