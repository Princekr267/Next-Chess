import type { ReactNode } from "react";

interface FanCardsProps {
  children: ReactNode;
  className?: string;
}

/**
 * Container for theme-specific mode card choreography (drawers, fan-out, crystallize).
 */
export function FanCards({ children, className = "" }: FanCardsProps) {
  return <div className={className}>{children}</div>;
}
