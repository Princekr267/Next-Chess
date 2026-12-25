"use client";

import type { CSSProperties } from "react";
import "./themed-range.css";

interface ThemedRangeProps {
  /** Accessible name of the slider. */
  label: string;
  notches: readonly { id: string; label: string }[];
  /** Index of the current notch. */
  value: number;
  valueText: string;
  onChange: (index: number) => void;
}

/**
 * Notched slider with a material per theme. The control is a real range input,
 * so keyboard, touch and screen readers work natively. Its own thumb is clear
 * and a drawn knob follows it, because a native thumb cannot ease into place.
 */
export function ThemedRange({ label, notches, value, valueText, onChange }: ThemedRangeProps) {
  const last = Math.max(1, notches.length - 1);
  const at = (index: number) => ({ "--range-at": index / last }) as CSSProperties;

  return (
    <div className="themed-range">
      <div className="themed-range-rail" style={at(value)}>
        <span className="themed-range-groove" aria-hidden="true">
          <span className="themed-range-fill" />
        </span>
        {notches.map((notch, i) => (
          <span key={notch.id} className="themed-range-mark" style={at(i)} aria-hidden="true" />
        ))}
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={value}
          aria-label={label}
          aria-valuetext={valueText}
          onChange={(e) => onChange(Number(e.target.value))}
          className="themed-range-input"
        />
        <span className="themed-range-carrier" aria-hidden="true">
          <span className="themed-range-knob" />
        </span>
      </div>
      {/* Pointer shortcuts only: the slider already offers every notch by keyboard. */}
      <div className="themed-range-labels" aria-hidden="true">
        {notches.map((notch, i) => (
          <button
            key={notch.id}
            type="button"
            tabIndex={-1}
            data-active={i === value ? "true" : "false"}
            data-edge={i === 0 ? "start" : i === last ? "end" : undefined}
            style={at(i)}
            onClick={() => onChange(i)}
            className="themed-range-label"
          >
            {notch.label}
          </button>
        ))}
      </div>
    </div>
  );
}
