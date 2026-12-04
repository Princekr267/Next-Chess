import { describe, it, expect } from "vitest";
import { checkForgotPasswordEligibility } from "./route";

describe("checkForgotPasswordEligibility", () => {
  it("rejects emails that do not exist in the database", () => {
    expect(checkForgotPasswordEligibility(undefined)).toEqual({
      eligible: false,
      status: 404,
      error: "No account found with this email address.",
    });
  });

  it("rejects existing users whose email is not verified", () => {
    const res = checkForgotPasswordEligibility({
      email: "user@example.com",
      emailVerified: false,
    });
    expect(res.eligible).toBe(false);
    if (!res.eligible) {
      expect(res.status).toBe(403);
      expect(res.error).toMatch(/not verified/i);
    }
  });

  it("allows verified users in the database", () => {
    expect(
      checkForgotPasswordEligibility({
        email: "verified@example.com",
        emailVerified: true,
      }),
    ).toEqual({ eligible: true });
  });
});
