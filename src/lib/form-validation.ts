import { isValidEmail } from "./email";

export function validateEmailField(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return "Email address is required.";
  }
  if (!isValidEmail(trimmed)) {
    return "Please enter a valid email address (e.g. name@example.com).";
  }
  return null;
}

export function validateRequiredText(
  value: string,
  fieldLabel: string,
  minLength = 1,
): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return `${fieldLabel} is required.`;
  }
  if (trimmed.length < minLength) {
    return `${fieldLabel} must be at least ${minLength} characters.`;
  }
  return null;
}

export function validatePasswordField(
  value: string,
  minLength = 8,
): string | null {
  if (!value) {
    return "Password is required.";
  }
  if (value.length < minLength) {
    return `Password must be at least ${minLength} characters.`;
  }
  return null;
}

export function validateConfirmPassword(
  password: string,
  confirmPassword: string,
): string | null {
  if (!confirmPassword) {
    return "Please confirm your password.";
  }
  if (password !== confirmPassword) {
    return "Passwords do not match.";
  }
  return null;
}
