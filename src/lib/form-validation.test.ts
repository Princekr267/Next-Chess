import { describe, it, expect } from "vitest";
import {
  validateConfirmPassword,
  validateEmailField,
  validatePasswordField,
  validateRequiredText,
} from "./form-validation";

describe("form validation helpers", () => {
  it("validates email required and format", () => {
    expect(validateEmailField("")).toBe("Email address is required.");
    expect(validateEmailField("   ")).toBe("Email address is required.");
    expect(validateEmailField("abc")).toMatch(/valid email/i);
    expect(validateEmailField("player@example.com")).toBeNull();
  });

  it("validates required text fields and minLength", () => {
    expect(validateRequiredText("", "Tactician name")).toBe("Tactician name is required.");
    expect(validateRequiredText("A", "Display name", 2)).toMatch(/at least 2/i);
    expect(validateRequiredText("Bobby", "Tactician name", 2)).toBeNull();
  });

  it("validates password required and minLength", () => {
    expect(validatePasswordField("")).toBe("Password is required.");
    expect(validatePasswordField("1234567")).toMatch(/at least 8/i);
    expect(validatePasswordField("12345678")).toBeNull();
  });

  it("validates confirm password", () => {
    expect(validateConfirmPassword("secret123", "")).toBe("Please confirm your password.");
    expect(validateConfirmPassword("secret123", "other123")).toBe("Passwords do not match.");
    expect(validateConfirmPassword("secret123", "secret123")).toBeNull();
  });
});
