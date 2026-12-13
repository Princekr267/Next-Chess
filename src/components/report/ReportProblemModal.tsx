"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, ImagePlus, Loader2, Mail, Trash2, X } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { processScreenshotFile, type ProcessedScreenshot } from "@/lib/image-resize";
import {
  BUG_REPORT_CATEGORIES,
  bugReportPayloadSchema,
  MAX_SCREENSHOT_FILES,
  MAX_SCREENSHOTS_TOTAL_BYTES,
  type BugReportCategory,
  type BugReportContext,
} from "@/lib/schemas/bug-report";
import { ErrorBanner } from "@/components/ui/error-banner";
import { FieldError } from "@/components/ui/field-error";
import { useDialogA11y } from "@/components/ui/useDialogA11y";

export const REPORT_SUBMIT_TIMEOUT_MS = 30_000;

export interface ReportProblemModalProps {
  isOpen: boolean;
  initialContext?: BugReportContext;
  onClose: () => void;
}

type SubmitState =
  | { status: "idle" }
  | { status: "submitting" }
  | { status: "success"; ref: string }
  | { status: "error"; message: string };

const CATEGORY_LABELS: Record<BugReportCategory, string> = {
  bug: "Bug",
  idea: "Idea",
  other: "Other",
};

export function ReportProblemModal({
  isOpen,
  initialContext,
  onClose,
}: ReportProblemModalProps) {
  const { data: session } = authClient.useSession();
  const isSignedIn = Boolean(session?.user?.id);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const [category, setCategory] = useState<BugReportCategory>("bug");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [screenshots, setScreenshots] = useState<ProcessedScreenshot[]>([]);
  const screenshotsRef = useRef<ProcessedScreenshot[]>([]);
  useEffect(() => {
    screenshotsRef.current = screenshots;
  }, [screenshots]);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [screenshotError, setScreenshotError] = useState<string | null>(null);
  const [processingImage, setProcessingImage] = useState(false);
  const [submitState, setSubmitState] = useState<SubmitState>({ status: "idle" });
  const [copiedReport, setCopiedReport] = useState(false);

  const handleClose = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    requestIdRef.current += 1;
    setSubmitState((prev) => (prev.status === "submitting" ? { status: "idle" } : prev));
    onClose();
  }, [onClose]);

  useDialogA11y({
    isOpen,
    onClose: handleClose,
    dialogRef,
    initialFocusRef: closeBtnRef,
  });

  // Revoke any object URLs and abort pending requests on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      for (const s of screenshotsRef.current) {
        URL.revokeObjectURL(s.previewUrl);
      }
    };
  }, []);

  const resetForNewReport = () => {
    for (const s of screenshots) {
      URL.revokeObjectURL(s.previewUrl);
    }
    setCategory("bug");
    setTitle("");
    setDescription("");
    setContactEmail("");
    setWebsite("");
    setScreenshots([]);
    setFieldErrors({});
    setScreenshotError(null);
    setSubmitState({ status: "idle" });
    setCopiedReport(false);
  };

  const handleAttachFiles = async (fileList: FileList | File[]) => {
    if (!isSignedIn) return;
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    setScreenshotError(null);
    const remainingSlots = MAX_SCREENSHOT_FILES - screenshots.length;
    if (remainingSlots <= 0) {
      setScreenshotError(`Maximum ${MAX_SCREENSHOT_FILES} screenshots allowed.`);
      return;
    }

    setProcessingImage(true);
    try {
      const nextItems: ProcessedScreenshot[] = [];
      let runningTotal = screenshots.reduce((sum, s) => sum + s.sizeBytes, 0);

      for (const rawFile of incoming.slice(0, remainingSlots)) {
        const processed = await processScreenshotFile(rawFile);
        if (runningTotal + processed.sizeBytes > MAX_SCREENSHOTS_TOTAL_BYTES) {
          URL.revokeObjectURL(processed.previewUrl);
          setScreenshotError("Total screenshots size must be 2.4 MB or smaller.");
          break;
        }
        runningTotal += processed.sizeBytes;
        nextItems.push(processed);
      }

      if (nextItems.length > 0) {
        setScreenshots((prev) => [...prev, ...nextItems].slice(0, MAX_SCREENSHOT_FILES));
      }
    } catch (err) {
      setScreenshotError(
        err instanceof Error ? err.message : "Could not process screenshot.",
      );
    } finally {
      setProcessingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (!isSignedIn) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      void handleAttachFiles(imageFiles);
    }
  };

  const removeScreenshot = (id: string) => {
    setScreenshots((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((s) => s.id !== id);
    });
    setScreenshotError(null);
  };

  const buildReportContext = (): BugReportContext => {
    const path =
      initialContext?.path ??
      (typeof window !== "undefined" ? window.location.pathname : undefined);
    const viewport =
      typeof window !== "undefined"
        ? `${window.innerWidth}x${window.innerHeight}`
        : undefined;
    return {
      ...(path ? { path } : {}),
      ...(initialContext?.mode ? { mode: initialContext.mode } : {}),
      ...(initialContext?.roomCode ? { roomCode: initialContext.roomCode } : {}),
      ...(initialContext?.matchId ? { matchId: initialContext.matchId } : {}),
      ...(viewport ? { viewport } : {}),
    };
  };

  const formatPlainFallbackText = () => {
    const ctx = buildReportContext();
    return [
      `Category: ${category}`,
      `Title: ${title}`,
      "",
      description,
      "",
      `Path: ${ctx.path ?? "-"}`,
      `Mode: ${ctx.mode ?? "-"}`,
      `Room: ${ctx.roomCode ?? "-"}`,
      `Match: ${ctx.matchId ?? "-"}`,
      `Viewport: ${ctx.viewport ?? "-"}`,
    ].join("\n");
  };

  const submitReport = async () => {
    if (submitState.status === "submitting") return;

    const payloadCandidate = {
      category,
      title,
      description,
      contactEmail: contactEmail.trim() === "" ? undefined : contactEmail,
      context: buildReportContext(),
      ...(website ? { website } : {}),
    };

    const validated = bugReportPayloadSchema.safeParse(payloadCandidate);
    if (!validated.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of validated.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    const requestId = ++requestIdRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    let timedOut = false;
    const deadlineTimer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REPORT_SUBMIT_TIMEOUT_MS);

    setSubmitState({ status: "submitting" });

    try {
      const formData = new FormData();
      formData.set("payload", JSON.stringify(validated.data));
      for (const shot of screenshots) {
        formData.append("screenshots", shot.file);
      }

      const res = await fetch("/api/bug-reports", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      if (requestId !== requestIdRef.current) return;

      const data = (await res.json().catch(() => ({}))) as {
        ref?: string;
        error?: string;
      };

      if (!res.ok) {
        setSubmitState({
          status: "error",
          message: data.error || "Could not send your report. Please try again.",
        });
        return;
      }

      setSubmitState({
        status: "success",
        ref: data.ref || "NC-SENT",
      });
    } catch {
      if (requestId !== requestIdRef.current) return;
      setSubmitState({
        status: "error",
        message: timedOut
          ? "Request timed out after 30 seconds. Your text was kept — please retry or copy it."
          : "Network error while sending report. Your text was kept — please retry.",
      });
    } finally {
      clearTimeout(deadlineTimer);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  };

  const handleCopyFallback = async () => {
    try {
      await navigator.clipboard.writeText(formatPlainFallbackText());
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!isOpen) return null;

  const mailtoHref = `mailto:?subject=${encodeURIComponent(
    `[Next-Chess][${category}] ${title.trim() || "Report"}`,
  )}&body=${encodeURIComponent(formatPlainFallbackText())}`;

  return (
    <div
      className="fixed inset-0 z-[135] bg-[#1c1208]/75 flex items-end sm:items-center justify-center p-0 sm:p-4 clay-fade-in motion-reduce:animate-none"
      onClick={handleClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
        onPaste={handlePaste}
        onClick={(e) => e.stopPropagation()}
        className="camp-card-canvas w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="camp-badge camp-badge-orange mb-1.5">FEEDBACK</span>
            <h2 id="report-modal-title" className="text-lg sm:text-xl font-black text-[#2e2010]">
              Report a Problem or Idea
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={handleClose}
            aria-label="Close report modal"
            className="camp-btn camp-btn-white min-h-[44px] min-w-[44px] !p-2 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitState.status === "success" ? (
          <div className="clay-raised-sm p-5 text-center space-y-3">
            <span className="camp-badge camp-badge-teal">REPORT SENT</span>
            <h3 className="text-lg font-black text-[#2e2010]">Thank you!</h3>
            <p className="text-xs sm:text-sm font-medium text-[#5c4630]">
              Your report has been delivered. Reference ID:
            </p>
            <p
              data-testid="report-success-ref"
              className="font-mono text-base font-black text-[#2e2010] bg-white/80 rounded-xl px-4 py-2 inline-block"
            >
              {submitState.ref}
            </p>
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  resetForNewReport();
                  onClose();
                }}
                className="camp-btn camp-btn-teal min-h-[44px] flex-1 !py-2.5 text-xs font-black"
              >
                Done
              </button>
              <button
                type="button"
                onClick={resetForNewReport}
                className="camp-btn camp-btn-white min-h-[44px] !py-2.5 !px-4 text-xs font-black"
              >
                Send Another
              </button>
            </div>
          </div>
        ) : (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void submitReport();
            }}
            className="space-y-3.5"
          >
            {/* Honeypot field — hidden from humans & screen readers */}
            <div aria-hidden="true" className="hidden">
              <label htmlFor="report-website">Website</label>
              <input
                id="report-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            {/* Category selector */}
            <fieldset className="space-y-1.5">
              <legend className="text-xs font-black uppercase tracking-wider text-[#5c3800]">
                Category
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {BUG_REPORT_CATEGORIES.map((cat) => {
                  const selected = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setCategory(cat)}
                      className={`clay-chip min-h-[44px] text-xs font-black ${
                        selected ? "clay-chip-selected" : ""
                      }`}
                    >
                      {CATEGORY_LABELS[cat]}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Title */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="report-title"
                  className="text-xs font-black uppercase tracking-wider text-[#5c3800]"
                >
                  Title
                </label>
                <span className="text-[11px] font-bold text-[#6e573a] tabular-nums">
                  {title.length}/120
                </span>
              </div>
              <input
                id="report-title"
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (fieldErrors.title) setFieldErrors((p) => ({ ...p, title: "" }));
                }}
                placeholder="Short summary (5–120 chars)"
                className="w-full min-h-[44px] rounded-2xl bg-white/90 px-3.5 py-2 text-sm font-semibold text-[#2e2010] border border-amber-950/15"
              />
              <FieldError message={fieldErrors.title} />
            </div>

            {/* Description */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="report-description"
                  className="text-xs font-black uppercase tracking-wider text-[#5c3800]"
                >
                  Description
                </label>
                <span className="text-[11px] font-bold text-[#6e573a] tabular-nums">
                  {description.length}/2000
                </span>
              </div>
              <textarea
                id="report-description"
                rows={4}
                maxLength={2000}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (fieldErrors.description) setFieldErrors((p) => ({ ...p, description: "" }));
                }}
                placeholder="What happened, or what would you like to see? (10–2000 chars)"
                className="w-full rounded-2xl bg-white/90 px-3.5 py-2.5 text-sm font-semibold text-[#2e2010] border border-amber-950/15 resize-y"
              />
              <FieldError message={fieldErrors.description} />
            </div>

            {/* Optional contact email */}
            <div>
              <label
                htmlFor="report-email"
                className="block text-xs font-black uppercase tracking-wider text-[#5c3800] mb-1"
              >
                Contact Email (optional)
              </label>
              <input
                id="report-email"
                type="email"
                value={contactEmail}
                onChange={(e) => {
                  setContactEmail(e.target.value);
                  if (fieldErrors.contactEmail) setFieldErrors((p) => ({ ...p, contactEmail: "" }));
                }}
                placeholder="you@example.com (if you want a reply)"
                className="w-full min-h-[44px] rounded-2xl bg-white/90 px-3.5 py-2 text-sm font-semibold text-[#2e2010] border border-amber-950/15"
              />
              <FieldError message={fieldErrors.contactEmail} />
            </div>

            {/* Screenshots (signed-in users only) */}
            <div className="clay-raised-sm p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-black uppercase tracking-wider text-[#5c3800]">
                  Screenshots (Optional, max 2)
                </span>
                {isSignedIn && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files) void handleAttachFiles(e.target.files);
                      }}
                    />
                    <button
                      type="button"
                      disabled={processingImage || screenshots.length >= MAX_SCREENSHOT_FILES}
                      onClick={() => fileInputRef.current?.click()}
                      className="camp-btn camp-btn-white min-h-[44px] !py-1.5 !px-3 text-xs font-black disabled:opacity-50"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      {processingImage ? "Processing..." : "Attach / Ctrl+V"}
                    </button>
                  </>
                )}
              </div>

              {!isSignedIn ? (
                <p className="text-xs font-semibold text-[#5c4630]">
                  Sign in to attach screenshots (text reports work without an account).
                </p>
              ) : (
                <>
                  {screenshots.length > 0 && (
                    <div className="flex flex-wrap gap-2.5">
                      {screenshots.map((shot) => (
                        <div
                          key={shot.id}
                          className="relative rounded-xl overflow-hidden border border-amber-950/15 bg-white/80 flex items-center gap-2 p-1.5"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={shot.previewUrl}
                            alt={shot.name}
                            className="w-14 h-14 object-cover rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => removeScreenshot(shot.id)}
                            aria-label={`Remove ${shot.name}`}
                            className="camp-btn camp-btn-red min-h-[44px] min-w-[44px] !p-2"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <FieldError message={screenshotError} />
                </>
              )}

              <p className="text-[11px] font-medium text-[#6e573a] leading-snug">
                Screenshots can contain personal information: check or crop before sending. This goes
                to the developer by email and is not stored in a database.
              </p>
            </div>

            {submitState.status === "error" && (
              <div className="space-y-2">
                <ErrorBanner
                  message={submitState.message}
                  onRetry={() => void submitReport()}
                  retryLabel="Retry"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyFallback()}
                    className="camp-btn camp-btn-white min-h-[44px] !py-2 !px-3.5 text-xs font-black"
                  >
                    {copiedReport ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy my report
                      </>
                    )}
                  </button>
                  <a
                    href={mailtoHref}
                    className="camp-btn camp-btn-white min-h-[44px] !py-2 !px-3.5 text-xs font-black"
                  >
                    <Mail className="w-3.5 h-3.5" /> Open Email App
                  </a>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="submit"
                disabled={submitState.status === "submitting" || processingImage}
                className="camp-btn camp-btn-ember min-h-[44px] flex-1 !py-3 text-sm font-black disabled:opacity-50"
              >
                {submitState.status === "submitting" ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" /> Sending...
                  </>
                ) : (
                  "Send Report"
                )}
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="camp-btn camp-btn-white min-h-[44px] !py-2.5 !px-4 text-xs font-black"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
