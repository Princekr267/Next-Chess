"use client";

import type { ReactNode } from "react";
import { useRevealFallback } from "@/lib/scroll/useRevealFallback";

interface RevealProps {
  children: ReactNode;
  className?: string;
}

/**
 * Scroll-driven reveal block.
 * - Uses native CSS `animation-timeline: view()` where supported.
 * - Falls back to a single `IntersectionObserver` adding `data-revealed="true"`.
 * - Always renders static visible content under reduced motion / reduceEffects.
 */
export function Reveal({ children, className = "" }: RevealProps) {
  const { ref, revealed } = useRevealFallback<HTMLDivElement>();

  return (
    <div
      ref={ref}
      data-revealed={revealed ? "true" : "false"}
      className={`landing-reveal ${className}`}
    >
      {children}
    </div>
  );
}
