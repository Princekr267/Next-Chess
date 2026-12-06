import { describe, expect, it } from "vitest";
import { computeFocusBoardSize } from "./focus-layout";

describe("computeFocusBoardSize", () => {
  it("fits iPhone SE portrait (320x568) without overflowing width or vertical strips", () => {
    const size = computeFocusBoardSize({
      viewportWidth: 320,
      viewportHeight: 568,
      isMobile: true,
      isLandscape: false,
    });
    expect(size).toBe(304);
    expect(size).toBeLessThanOrEqual(320 - 16);
    expect(size + 188).toBeLessThanOrEqual(568);
  });

  it("fits standard phone portrait (360x640) cleanly", () => {
    const size = computeFocusBoardSize({
      viewportWidth: 360,
      viewportHeight: 640,
      isMobile: true,
      isLandscape: false,
    });
    expect(size).toBe(344);
    expect(size + 188).toBeLessThanOrEqual(640);
  });

  it("fits mobile landscape (640x360) with room for strips and right controls rail", () => {
    const size = computeFocusBoardSize({
      viewportWidth: 640,
      viewportHeight: 360,
      isMobile: true,
      isLandscape: true,
    });
    expect(size).toBe(252);
    expect(size + 108).toBeLessThanOrEqual(360);
    expect(size + 140).toBeLessThanOrEqual(640);
  });

  it("maximizes desktop board inside viewport minus strips and floating rail clearance", () => {
    const size = computeFocusBoardSize({
      viewportWidth: 1280,
      viewportHeight: 800,
      isMobile: false,
      isLandscape: true,
    });
    expect(size).toBe(624);
    expect(size + 176).toBeLessThanOrEqual(800);
  });

  it("caps desktop board size at 820px on very large monitors", () => {
    const size = computeFocusBoardSize({
      viewportWidth: 2560,
      viewportHeight: 1440,
      isMobile: false,
      isLandscape: true,
    });
    expect(size).toBe(820);
  });

  it("reserves vertical space safely when captured piece rows are shown", () => {
    const plain = computeFocusBoardSize({
      viewportWidth: 360,
      viewportHeight: 540,
      isMobile: true,
      isLandscape: false,
      hasCapturedRow: false,
    });
    const withCaps = computeFocusBoardSize({
      viewportWidth: 360,
      viewportHeight: 540,
      isMobile: true,
      isLandscape: false,
      hasCapturedRow: true,
    });
    expect(withCaps).toBeLessThan(plain);
  });
});
