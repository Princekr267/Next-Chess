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
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from "lucide-react";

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
    containerClass: string;
    iconBgClass: string;
    icon: React.ReactNode;
  }
> = {
  success: {
    containerClass: "bg-[#1a2b1d]/95 border-emerald-500/70 text-emerald-50",
    iconBgClass: "bg-emerald-400 text-emerald-950",
    icon: <CheckCircle2 className="w-4 h-4" />,
  },
  error: {
    containerClass: "bg-[#2e1416]/95 border-rose-500/80 text-rose-50",
    iconBgClass: "bg-rose-500 text-white",
    icon: <AlertCircle className="w-4 h-4" />,
  },
  warning: {
    containerClass: "bg-[#2e2210]/95 border-amber-500/80 text-amber-50",
    iconBgClass: "bg-amber-400 text-amber-950",
    icon: <AlertTriangle className="w-4 h-4" />,
  },
  info: {
    containerClass: "bg-[#261a0e]/95 border-amber-400/50 text-amber-50",
    iconBgClass: "bg-amber-300 text-amber-950",
    icon: <Info className="w-4 h-4" />,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const counterRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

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
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, durationMs);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [],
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
      <div
        aria-live="polite"
        className="fixed top-20 inset-x-3 sm:inset-x-auto sm:right-5 sm:w-96 z-[100] flex flex-col gap-2.5 pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {toasts.map((item) => {
            const meta = VARIANT_META[item.variant];
            return (
              <motion.div
                key={item.id}
                role={item.variant === "error" ? "alert" : "status"}
                initial={{ opacity: 0, y: -12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                transition={{ duration: 0.18 }}
                className={`pointer-events-auto rounded-2xl border-2 px-3.5 py-3 flex items-start gap-3 backdrop-blur-md shadow-[4px_4px_14px_rgba(0,0,0,0.45)] ${meta.containerClass}`}
              >
                <span
                  className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 shadow-[1px_2px_0px_rgba(0,0,0,0.5)] ${meta.iconBgClass}`}
                >
                  {meta.icon}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-black leading-snug">{item.title}</p>
                  {item.description && (
                    <p className="text-[11px] sm:text-xs opacity-85 font-medium mt-0.5 leading-relaxed break-words">
                      {item.description}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Dismiss notification"
                  className="p-1 rounded-lg opacity-70 hover:opacity-100 hover:bg-white/10 transition-opacity shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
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
