import { describe, expect, it } from "vitest";
import { MoveVersionDedupe } from "./online-dedupe";

describe("MoveVersionDedupe (online audio)", () => {
  it("never plays the same room version twice across Pusher and polling", () => {
    const dedupe = new MoveVersionDedupe(3);
    expect(dedupe.shouldPlay(3)).toBe(false);
    expect(dedupe.shouldPlay(2)).toBe(false);
    expect(dedupe.shouldPlay(4)).toBe(true);
    // Duplicate from polling after Pusher already played version 4
    expect(dedupe.shouldPlay(4)).toBe(false);
    expect(dedupe.shouldPlay(5)).toBe(true);
  });

  it("prevents replaying an optimistic local move echoed back by Pusher", () => {
    const dedupe = new MoveVersionDedupe(10);
    // Optimistic submit ack marks version 11 seen
    dedupe.markSeen(11);
    expect(dedupe.shouldPlay(11)).toBe(false);
    expect(dedupe.getLastVersion()).toBe(11);
  });

  it("ignores invalid/missing versions", () => {
    const dedupe = new MoveVersionDedupe(1);
    expect(dedupe.shouldPlay(undefined)).toBe(false);
    expect(dedupe.shouldPlay(null)).toBe(false);
    expect(dedupe.shouldPlay(NaN)).toBe(false);
  });
});
