import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { THEME_LIST } from "@/lib/themes/registry";
import { LANDING_REGISTRY } from "./registry";
import { ThemeSceneThumbnail } from "@/components/themes/ThemeSceneThumbnail";

afterEach(() => {
  cleanup();
});

describe("landing registry", () => {
  it("covers all 4 live themes with no autumn or evergreen entries", () => {
    const ids = Object.keys(LANDING_REGISTRY).sort();
    expect(ids).toEqual(["classic", "frost", "monsoon", "summer"]);
    expect(ids).not.toContain("autumn");
    expect(ids).not.toContain("evergreen");
    for (const theme of THEME_LIST) {
      expect(LANDING_REGISTRY[theme.id]).toBeDefined();
      expect(LANDING_REGISTRY[theme.id].cssPath).toMatch(/\.css$/);
    }
  });

  it("renders illustrated thumbnails for every live theme", () => {
    for (const theme of THEME_LIST) {
      const { container, unmount } = render(<ThemeSceneThumbnail themeId={theme.id} />);
      expect(container.querySelector("svg")).not.toBeNull();
      unmount();
    }
  });
});
