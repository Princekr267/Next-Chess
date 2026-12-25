import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ThemeProvider } from "@/components/themes/ThemeProvider";
import { writeThemePreferences } from "@/lib/themes/registry";
import { ThemeEmptyGlyph, ThemeLoadingGlyph } from "./ThemeSubpageGlyphs";

function renderWithTheme(theme: "classic" | "frost" | "monsoon" | "summer", ui: React.ReactNode) {
  writeThemePreferences(
    theme === "classic"
      ? { mode: "off", reduceEffects: false }
      : { mode: "manual", themeId: theme, reduceEffects: false },
  );
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe("P6 ThemeSubpageGlyphs", () => {
  it("renders lone-umbrella glyph for Verdant empty state", async () => {
    const { container } = renderWithTheme("monsoon", <ThemeEmptyGlyph seed="m1" />);
    await waitFor(() => {
      expect(container.querySelector('[data-theme-glyph="monsoon-umbrella"]')).not.toBeNull();
    });
  });

  it("renders glazed ceramic tile glyph for Solstice empty state", async () => {
    const { container } = renderWithTheme("summer", <ThemeEmptyGlyph seed="s1" />);
    await waitFor(() => {
      expect(container.querySelector('[data-theme-glyph="solstice-tile"]')).not.toBeNull();
    });
  });

  it("renders knight glyph for Hearth empty state", async () => {
    const { container } = renderWithTheme("classic", <ThemeEmptyGlyph seed="c1" />);
    await waitFor(() => {
      expect(container.querySelector('[data-theme-glyph="hearth-knight"]')).not.toBeNull();
    });
  });

  it("renders theme-matched loading glyphs across themes", async () => {
    const m = renderWithTheme("monsoon", <ThemeLoadingGlyph seed="ml" />);
    await waitFor(() => {
      expect(m.container.querySelector(".monsoon-loader-drop")).not.toBeNull();
    });

    const s = renderWithTheme("summer", <ThemeLoadingGlyph seed="sl" />);
    await waitFor(() => {
      expect(s.container.querySelector(".solstice-loader-ring")).not.toBeNull();
    });

    const c = renderWithTheme("classic", <ThemeLoadingGlyph seed="cl" />);
    await waitFor(() => {
      expect(c.container.querySelector(".hearth-clock-loader")).not.toBeNull();
    });
  });
});
