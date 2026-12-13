"use client";

import { useReduceMotionPreference } from "@/components/motion/MotionProvider";

export function useHasMountedApp(): boolean {
  return useReduceMotionPreference().hasAppMounted;
}
