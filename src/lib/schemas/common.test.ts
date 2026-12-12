import { describe, expect, it } from "vitest";
import {
  botDifficultySchema,
  emailSchema,
  normalizeSafeText,
  playerColorSchema,
  promotionPieceSchema,
  roomCodeSchema,
  safeText,
  squareSchema,
} from "./common";

describe("common zod schemas", () => {
  it("validates roomCode with the room-code alphabet (6 chars, no 0/O/1/I/L)", () => {
    expect(roomCodeSchema.parse("ab23cd")).toBe("AB23CD");
    expect(roomCodeSchema.safeParse("AB01CD").success).toBe(false);
    expect(roomCodeSchema.safeParse("ABCDE").success).toBe(false);
    expect(roomCodeSchema.safeParse("ABCDEFG").success).toBe(false);
  });

  it("validates chess squares", () => {
    expect(squareSchema.parse("e4")).toBe("e4");
    expect(squareSchema.parse("h8")).toBe("h8");
    expect(squareSchema.safeParse("i1").success).toBe(false);
    expect(squareSchema.safeParse("a9").success).toBe(false);
    expect(squareSchema.safeParse("e44").success).toBe(false);
  });

  it("validates promotionPiece, botDifficulty, and playerColor", () => {
    expect(promotionPieceSchema.parse("q")).toBe("q");
    expect(promotionPieceSchema.safeParse("k").success).toBe(false);

    expect(botDifficultySchema.parse("expert")).toBe("expert");
    expect(botDifficultySchema.safeParse("full").success).toBe(false);

    expect(playerColorSchema.parse("white")).toBe("white");
    expect(playerColorSchema.safeParse("red").success).toBe(false);
  });

  it("validates email using isValidEmail rules", () => {
    expect(emailSchema.parse("  player@example.com  ")).toBe("player@example.com");
    expect(emailSchema.safeParse("not-an-email").success).toBe(false);
    expect(emailSchema.safeParse(`${"a".repeat(250)}@b.com`).success).toBe(false);
  });

  describe("safeText", () => {
    const schema = safeText({ min: 2, max: 12 });

    it("normalizes NFC before checking length", () => {
      // NFD "e" + combining acute accent is 2 code units; NFC is 1 ("é")
      const nfd = "e\u0301";
      expect(nfd.length).toBe(2);
      expect(normalizeSafeText(nfd)).toBe("é");
      expect(schema.safeParse(nfd).success).toBe(false);
      expect(schema.parse(`a${nfd}`)).toBe("aé");
    });

    it("strips null bytes, control chars, zero-width chars, and bidi overrides", () => {
      const tricked = "  Al\u0000ice\u200B\u200D\uFEFF \u202E\u2066Bob\u2069\u0007\u001B  ";
      expect(schema.parse(tricked)).toBe("Alice Bob");
    });

    it("collapses whitespace and rejects strings that become too short after stripping", () => {
      expect(schema.parse("A\t\n   B")).toBe("A B");
      expect(schema.safeParse("\u0000\u200B\u202E   \u2066").success).toBe(false);
      expect(schema.safeParse("a\u200B\u0000").success).toBe(false);
    });

    it("enforces max length after normalization", () => {
      expect(schema.safeParse("1234567890123").success).toBe(false);
      expect(schema.parse("  123456789012  ")).toBe("123456789012");
    });
  });
});
