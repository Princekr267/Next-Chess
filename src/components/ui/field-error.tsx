"use client";

import React from "react";

interface FieldErrorProps {
  message?: string | null;
  id?: string;
}

/**
 * Custom clay-styled inline field error replacing native browser HTML5 tooltips.
 */
export function FieldError({ message, id }: FieldErrorProps) {
  if (!message) return null;

  return (
    <p
      id={id}
      role="alert"
      className="clay-fade-in mt-1.5 inline-flex items-center gap-1.5 rounded-xl bg-[var(--surface-error-start)] px-2.5 py-1 text-[11px] font-bold text-[var(--ink-danger)] shadow-[2px_2px_6px_rgba(28,18,6,0.12)]"
    >
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent-danger)] shrink-0" />
      <span>{message}</span>
    </p>
  );
}
