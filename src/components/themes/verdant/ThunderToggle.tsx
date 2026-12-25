"use client";

import { useSyncExternalStore } from "react";
import { CloudLightning } from "lucide-react";
import { useOsReducedMotion } from "@/components/themes/weather/useOsReducedMotion";
import {
  readThunderPref,
  subscribeThunderPref,
  writeThunderPref,
} from "@/lib/themes/weather/thunder-events";

/** Verdant-only switch in the theme picker. Reduced motion or effects force it off. */
export function ThunderToggle({ forcedOff }: { forcedOff: boolean }) {
  const wanted = useSyncExternalStore(subscribeThunderPref, readThunderPref, () => true);
  const osReduced = useOsReducedMotion();
  const locked = forcedOff || osReduced;
  const on = wanted && !locked;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Thunder"
      aria-describedby="thunder-toggle-note"
      disabled={locked}
      onClick={() => writeThunderPref(!wanted)}
      className="clay-raised-sm min-h-[44px] w-full p-3.5 flex items-center justify-between gap-3 text-left focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2 disabled:cursor-not-allowed"
    >
      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="text-sm font-black text-[var(--ink-dark)] flex items-center gap-1.5">
          <CloudLightning className="w-4 h-4 text-[var(--accent-brand)] shrink-0" aria-hidden="true" />
          <span>Thunder</span>
        </span>
        <span id="thunder-toggle-note" className="text-xs font-medium text-[var(--ink-muted)] leading-snug">
          {locked
            ? "Off while motion or effects are reduced."
            : "A soft glow in the sky now and then. Rumbles when theme music is on."}
        </span>
      </span>
      <span className="flex items-center gap-2 shrink-0" aria-hidden="true">
        <span
          className={`w-7 text-right text-xs font-black ${
            on ? "text-[var(--ink-success)]" : "text-[var(--ink-muted)]"
          }`}
        >
          {on ? "On" : "Off"}
        </span>
        <span className="clay-toggle-track" data-checked={on ? "true" : "false"}>
          <span className="clay-toggle-knob" />
        </span>
      </span>
    </button>
  );
}
