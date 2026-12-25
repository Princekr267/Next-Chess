"use client";

import { useState, type ComponentType, type InputHTMLAttributes, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { FieldError } from "./field-error";

type Icon = ComponentType<{ className?: string; "aria-hidden"?: "true" }>;

/** Medallion, title and one line of help at the top of a form card. */
export function FormHeader({
  icon: Icon,
  title,
  tag,
  children,
}: {
  icon: Icon;
  title: string;
  tag?: string;
  children?: ReactNode;
}) {
  return (
    <header className="mb-6 text-center">
      <span className="mk-medal" aria-hidden="true">
        <Icon className="h-6 w-6" />
      </span>
      {tag && <p className="mb-1.5 text-[0.82rem] font-bold text-[var(--mk-link)]">{tag}</p>}
      <h1 className="mk-title">{title}</h1>
      {children && <p className="mk-lead">{children}</p>}
    </header>
  );
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "id"> {
  id: string;
  label: string;
  icon: Icon;
  error?: string | null;
  /** Shown beside the label, such as a "Forgot password?" link. */
  aside?: ReactNode;
  /** Shown at the end of the well, such as a status icon or a reveal button. */
  trailing?: ReactNode;
  /** Shown under the field while there is no error. */
  hint?: ReactNode;
  invalid?: boolean;
}

export function TextField({ id, label, icon: Icon, error, aside, trailing, hint, invalid, ...input }: TextFieldProps) {
  const bad = Boolean(error) || Boolean(invalid);
  const noteId = `${id}-note`;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className="mk-label">
          {label}
        </label>
        {aside}
      </div>
      <div className="mk-field" data-invalid={bad ? "true" : undefined}>
        <Icon className="mk-field-icon" aria-hidden="true" />
        <input
          {...input}
          id={id}
          className="mk-input"
          aria-invalid={bad}
          aria-describedby={error || hint ? noteId : undefined}
        />
        {trailing}
      </div>
      {error ? <FieldError id={noteId} message={error} /> : hint && <div id={noteId}>{hint}</div>}
    </div>
  );
}

export function PasswordField(props: Omit<TextFieldProps, "icon" | "type" | "trailing">) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      placeholder="Your password"
      {...props}
      icon={LockKeyhole}
      type={shown ? "text" : "password"}
      trailing={
        <button
          type="button"
          className="mk-eye"
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          onClick={() => setShown((v) => !v)}
        >
          {shown ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
        </button>
      }
    />
  );
}

export function FormAlert({ tone, children }: { tone: "ok" | "bad"; children: ReactNode }) {
  const Icon = tone === "ok" ? CircleCheck : CircleAlert;
  return (
    <div role={tone === "bad" ? "alert" : "status"} data-tone={tone} className="mk-alert">
      <Icon aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

export function FormDivider({ children }: { children: ReactNode }) {
  return <div className="mk-divider">{children}</div>;
}
