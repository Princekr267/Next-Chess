import type { CSSProperties, ReactNode } from "react";

interface ParallaxLayerProps {
  from?: string;
  to?: string;
  className?: string;
  children?: ReactNode;
}

/**
 * Decorative compositor-only `translate3d` parallax layer driven by CSS `view()`.
 * Always `aria-hidden="true"` and `pointer-events-none`.
 */
export function ParallaxLayer({
  from = "-20px",
  to = "20px",
  className = "",
  children,
}: ParallaxLayerProps) {
  return (
    <div
      aria-hidden="true"
      className={`landing-parallax-layer pointer-events-none ${className}`}
      style={
        {
          "--parallax-from": from,
          "--parallax-to": to,
        } as CSSProperties
      }
    >
      {children}
    </div>
  );
}
