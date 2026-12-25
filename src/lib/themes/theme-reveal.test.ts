import { describe, expect, it } from "vitest";
import { canRevealTheme, coverRadius } from "./theme-reveal";

describe("theme reveal", () => {
  it("covers the farthest corner from wherever it starts", () => {
    expect(coverRadius(0, 0, 300, 400)).toBe(500);
    expect(coverRadius(150, 200, 300, 400)).toBe(250);
    expect(coverRadius(300, 0, 300, 400)).toBe(500);
  });

  it("stands aside where the browser has no view transitions", () => {
    expect(canRevealTheme()).toBe(false);
  });
});
