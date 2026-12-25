"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { isMotionAllowed } from "@/lib/motion";
import { useSound } from "@/components/audio/AudioProvider";
import { OverlayToastRegion } from "@/components/ui/OverlayPortal";

export type ToastVariant = "success" | "error" | "info" | "warning";

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
}

export interface ToastOptions {
  description?: string;
  durationMs?: number;
  /** Suppress the generic toast SFX when a dedicated event sound already played. */
  silent?: boolean;
}

export interface ToastContextValue {
  toasts: ToastItem[];
  show: (variant: ToastVariant, title: string, options?: ToastOptions) => string;
  success: (title: string, options?: ToastOptions) => string;
  error: (title: string, options?: ToastOptions) => string;
  info: (title: string, options?: ToastOptions) => string;
  warning: (title: string, options?: ToastOptions) => string;
  dismiss: (id: string) => void;
}

const MAX_VISIBLE_TOASTS = 4;

const NOOP_TOAST: ToastContextValue = {
  toasts: [],
  show: () => "",
  success: () => "",
  error: () => "",
  info: () => "",
  warning: () => "",
  dismiss: () => {},
};

const ToastContext = createContext<ToastContextValue>(NOOP_TOAST);

const VARIANT_META: Record<
  ToastVariant,
  {
    surfaceStyle: React.CSSProperties;
    textClass: string;
    iconBgClass: string;
    icon: React.ReactNode;
  }
> = {
  success: {
    surfaceStyle: {
      background:
        "linear-gradient(145deg, var(--surface-success-start) 0%, var(--surface-success-end) 100%)",
      boxShadow: "var(--clay-shadow-raised)",
    },
    textClass: "text-[var(--ink-success)]",
    iconBgClass: "camp-badge-teal",
    icon: <CheckCircle2 className="w-4 h-4" />,
  },
  error: {
    surfaceStyle: {
      background:
        "linear-gradient(145deg, var(--surface-error-start) 0%, var(--surface-error-end) 100%)",
      boxShadow: "var(--clay-shadow-raised)",
    },
    textClass: "text-[var(--ink-error)]",
    iconBgClass: "camp-badge-red",
    icon: <AlertCircle className="w-4 h-4" />,
  },
  warning: {
    surfaceStyle: {
      background:
        "linear-gradient(145deg, var(--surface-warn-start) 0%, var(--surface-warn-end) 100%)",
      boxShadow: "var(--clay-shadow-raised)",
    },
    textClass: "text-[var(--ink-warn)]",
    iconBgClass: "camp-badge-orange",
    icon: <AlertTriangle className="w-4 h-4" />,
  },
  info: {
    surfaceStyle: {
      background:
        "linear-gradient(145deg, var(--surface-info-start) 0%, var(--surface-info-end) 100%)",
      boxShadow: "var(--clay-shadow-raised)",
    },
    textClass: "text-[var(--ink-warm-accent)]",
    iconBgClass: "camp-badge-yellow",
    icon: <Info className="w-4 h-4" />,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { playSound } = useSound();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const counterRef = useRef(0);

  /** Slides the toast away and closes the gap it leaves, then drops it. */
  const remove = useCallback((id: string) => {
    const drop = () => setToasts((prev) => prev.filter((t) => t.id !== id));
    const el = document.getElementById(id);
    if (!el || !isMotionAllowed()) {
      drop();
      return;
    }
    el.animate(
      [
        { opacity: 1, transform: "none", marginBottom: "0px" },
        { opacity: 0, transform: "translate3d(28px, 0, 0) scale(0.97)", marginBottom: "0px", offset: 0.6 },
        { opacity: 0, transform: "translate3d(28px, 0, 0) scale(0.97)", marginBottom: `${-el.offsetHeight - 10}px` },
      ],
      { duration: 300, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" },
    ).finished.then(drop, drop);
  }, []);

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    remove(id);
  }, [remove]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const show = useCallback(
    (variant: ToastVariant, title: string, options?: ToastOptions): string => {
      if (!options?.silent) {
        playSound("toast");
      }
      counterRef.current += 1;
      const id = `toast-${counterRef.current}`;
      const durationMs = options?.durationMs ?? (variant === "error" ? 5000 : 3500);

      setToasts((prev) => {
        const next = [...prev, { id, variant, title, description: options?.description }];
        if (next.length > MAX_VISIBLE_TOASTS) {
          const evicted = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
          for (const item of evicted) {
            const oldTimer = timersRef.current.get(item.id);
            if (oldTimer) {
              clearTimeout(oldTimer);
              timersRef.current.delete(item.id);
            }
          }
          return next.slice(-MAX_VISIBLE_TOASTS);
        }
        return next;
      });

      if (durationMs > 0) {
        const timer = setTimeout(() => {
          timersRef.current.delete(id);
          remove(id);
        }, durationMs);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [playSound, remove],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      toasts,
      show,
      success: (title, opts) => show("success", title, opts),
      error: (title, opts) => show("error", title, opts),
      info: (title, opts) => show("info", title, opts),
      warning: (title, opts) => show("warning", title, opts),
      dismiss,
    }),
    [dismiss, show, toasts],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Top-right on desktop, top-center on mobile (below fixed navbar) */}
      <OverlayToastRegion
        hasItems={toasts.length > 0}
        ariaLive="polite"
        className="fixed top-20 inset-x-3 sm:inset-x-auto sm:right-5 sm:w-96 flex flex-col gap-2.5 pointer-events-none"
      >
        {toasts.map((item) => {
          const meta = VARIANT_META[item.variant];
          return (
            <div
              key={item.id}
              id={item.id}
              role={item.variant === "error" ? "alert" : "status"}
              style={meta.surfaceStyle}
              className={`clay-toast-enter clay-toast-surface pointer-events-auto rounded-[20px] px-4 py-3 flex items-start gap-3 ${meta.textClass}`}
            >
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${meta.iconBgClass}`}
              >
                {meta.icon}
              </span>

              <div className="min-w-0 flex-1">
                <p className="text-xs sm:text-sm font-black leading-snug">{item.title}</p>
                {item.description && (
                  <p className="text-[11px] sm:text-xs opacity-80 font-semibold mt-0.5 leading-relaxed break-words">
                    {item.description}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="p-1 rounded-xl opacity-65 hover:opacity-100 hover:bg-black/5 active:scale-95 transition-all shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </OverlayToastRegion>
    </ToastContext.Provider>
  );
}

/**
 * Access the global toast API. Returns a safe no-op object if called outside
 * `<ToastProvider>` (e.g. in isolated component tests).
 */
export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
