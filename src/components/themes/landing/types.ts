import type { ComponentType } from "react";
import type { ThemeId } from "@/lib/themes/types";

export interface LandingThemeEntry {
  id: ThemeId;
  /** Short hero headline shown instantly via CSS `[data-theme]` during SSR/first paint. */
  ssrHeadline: string;
  ssrLead: string;
  /** Lazy-loaded full landing experience component (imports its own scoped CSS <= 6 KB gz). */
  LandingView: ComponentType;
}
