import { Check, Circle } from "lucide-react";
import { evaluatePasswordStrength } from "@/lib/password-strength";

/** Three-step strength bar and the checks behind it. */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const strength = evaluatePasswordStrength(password);
  const checks = [
    { ok: strength.checks.minLength, label: "8+ characters" },
    { ok: strength.checks.hasLowercase, label: "Lowercase (a-z)" },
    { ok: strength.checks.hasUppercase, label: "Uppercase (A-Z)" },
    { ok: strength.checks.hasNumber, label: "Number (0-9)" },
    { ok: strength.checks.hasSpecial, label: "Symbol (!@#$)" },
  ];
  return (
    <div className="space-y-2 text-[var(--mk-ink-soft)]">
      <div className="flex items-center justify-between text-[0.82rem] font-semibold">
        <span>Password strength</span>
        <strong className="text-[var(--mk-ink)]">{strength.label}</strong>
      </div>
      <div className="mk-strength" aria-hidden="true" data-level={strength.segments}>
        {[1, 2, 3].map((step) => (
          <span key={step} data-on={strength.segments >= step ? "true" : undefined} />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs font-medium">
        {checks.map(({ ok, label }) => (
          <li key={label} className={`flex items-center gap-1.5 ${ok ? "text-[var(--mk-ink)]" : ""}`}>
            {ok ? (
              <Check className="h-3.5 w-3.5 shrink-0" aria-label="Met" />
            ) : (
              <Circle className="h-3 w-3 shrink-0" aria-label="Not met yet" />
            )}
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
