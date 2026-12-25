"use client";

import { useSyncExternalStore } from "react";
import { readBrowserPowerSignals, resolvePowerTier } from "@/lib/themes/power-tier";

const NOOP_SUB = () => () => {};
/** Same policy as the weather: being a phone is not low power by itself. */
const isLowPower = () =>
  resolvePowerTier({ ...readBrowserPowerSignals(), coarsePointer: false }).tier !== "high";

export function useLowPower(): boolean {
  return useSyncExternalStore(NOOP_SUB, isLowPower, () => false);
}
