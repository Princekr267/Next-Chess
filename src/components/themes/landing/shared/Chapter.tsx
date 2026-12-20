import type { ReactNode } from "react";

interface ChapterProps {
  id?: string;
  className?: string;
  children: ReactNode;
  ariaLabelledBy?: string;
}

/**
 * Semantic scroll chapter container.
 * Themes style spacing, alignment, and atmosphere via theme-scoped CSS classes.
 */
export function Chapter({ id, className = "", children, ariaLabelledBy }: ChapterProps) {
  return (
    <section
      id={id}
      aria-labelledby={ariaLabelledBy}
      className={`relative w-full ${className}`}
    >
      {children}
    </section>
  );
}
