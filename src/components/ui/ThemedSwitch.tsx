"use client";

import { SlidingSelector } from "./SlidingSelector";

/** One choice out of a few: a capsule of the theme's slider material glides to the picked option. */
export function ThemedSwitch<T extends string>({
  label,
  value,
  options,
  onChange,
  className = "",
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (next: T) => void;
  className?: string;
}) {
  return (
    <SlidingSelector
      variant="segmented"
      ariaLabel={label}
      value={value}
      onChange={onChange}
      className={`themed-switch ${className}`}
      options={options.map((option) => ({ ...option, className: "themed-switch-item" }))}
    />
  );
}
