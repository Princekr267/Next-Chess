"use client";

import { useSyncExternalStore } from "react";

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia?.(REDUCED_QUERY);
  mq?.addEventListener?.("change", onChange);
  return () => mq?.removeEventListener?.("change", onChange);
}
const read = () => Boolean(window.matchMedia?.(REDUCED_QUERY)?.matches);

export function useOsReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
