export type PasswordStrengthLabel =
  | "Empty"
  | "Very Weak"
  | "Weak"
  | "Strong";

export interface PasswordChecks {
  minLength: boolean;
  hasLowercase: boolean;
  hasUppercase: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

export interface PasswordStrengthResult {
  /** Number of satisfied criteria from 0 to 5. */
  score: number;
  label: PasswordStrengthLabel;
  /** Progress bar fill out of 3 segments (0..3). */
  segments: number;
  checks: PasswordChecks;
}

/**
 * Evaluate password strength cleanly without misleading mid-jumps:
 * - Empty: no input yet
 * - Very Weak: under 8 characters
 * - Weak: 8+ characters, but at least one requirement is still missing
 * - Strong: all 5 requirements satisfied
 */
export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks: PasswordChecks = {
    minLength: password.length >= 8,
    hasLowercase: /[a-z]/.test(password),
    hasUppercase: /[A-Z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };

  if (!password) {
    return {
      score: 0,
      label: "Empty",
      segments: 0,
      checks,
    };
  }

  const score = Object.values(checks).filter(Boolean).length;

  if (!checks.minLength) {
    return { score, label: "Very Weak", segments: 1, checks };
  }
  if (score < 5) {
    return { score, label: "Weak", segments: 2, checks };
  }
  return { score, label: "Strong", segments: 3, checks };
}
