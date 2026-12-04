import { describe, it, expect } from "vitest";
import { evaluatePasswordStrength } from "./password-strength";

describe("evaluatePasswordStrength", () => {
  it("returns Empty when password is blank", () => {
    const res = evaluatePasswordStrength("");
    expect(res.label).toBe("Empty");
    expect(res.score).toBe(0);
    expect(res.segments).toBe(0);
  });

  it("rates passwords under 8 characters as Very Weak", () => {
    const res = evaluatePasswordStrength("Ab1!");
    expect(res.label).toBe("Very Weak");
    expect(res.checks.minLength).toBe(false);
    expect(res.segments).toBe(1);
  });

  it("rates 8+ character passwords as Weak if even one requirement is missing", () => {
    expect(evaluatePasswordStrength("abcdefgh").label).toBe("Weak");
    expect(evaluatePasswordStrength("Abcdefgh").label).toBe("Weak");
    expect(evaluatePasswordStrength("Abcdefg1").label).toBe("Weak"); // missing special char
    expect(evaluatePasswordStrength("abcdefg1!").label).toBe("Weak"); // missing uppercase
    expect(evaluatePasswordStrength("ABCDEFG1!").label).toBe("Weak"); // missing lowercase
    expect(evaluatePasswordStrength("Abcdefg1").segments).toBe(2);
  });

  it("rates password as Strong only when all 5 requirements pass", () => {
    const strong = evaluatePasswordStrength("Abcdefg1!");
    expect(strong.label).toBe("Strong");
    expect(strong.score).toBe(5);
    expect(strong.segments).toBe(3);
  });
});
