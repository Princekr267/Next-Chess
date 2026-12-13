"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { LazyMotion, MotionConfig } from "motion/react";
import {
  applyReduceMotionAttribute,
  readReduceMotionPreference,
  writeReduceMotionPreference,
} from "@/lib/motion";

const loadDomAnimationFeatures = () =>
  import("@/lib/motion-features").then((mod) => mod.default);

interface ReduceMotionContextValue {
  reduceMotion: boolean;
  setReduceMotion: (enabled: boolean) => void;
  toggleReduceMotion: () => void;
  hasAppMounted: boolean;
}

const defaultContextValue: ReduceMotionContextValue = {
  reduceMotion: false,
  setReduceMotion: () => {},
  toggleReduceMotion: () => {},
  hasAppMounted: false,
};

const ReduceMotionContext = createContext<ReduceMotionContextValue>(defaultContextValue);

export function useReduceMotionPreference() {
  return useContext(ReduceMotionContext);
}

/**
 * Root Motion provider: enforces async `domAnimation` via `LazyMotion strict`,
 * honours OS reduced motion (`reducedMotion="user"`), and lets the user override
 * it to `"always"` via the in-app Reduce motion toggle.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  const [reduceMotion, setReduceMotionState] = useState(false);
  const [hasAppMounted, setHasAppMounted] = useState(false);

  useEffect(() => {
    const saved = readReduceMotionPreference();
    queueMicrotask(() => {
      setReduceMotionState(saved);
      applyReduceMotionAttribute(saved);
      setHasAppMounted(true);
    });
  }, []);

  const setReduceMotion = useCallback((enabled: boolean) => {
    setReduceMotionState(enabled);
    writeReduceMotionPreference(enabled);
    applyReduceMotionAttribute(enabled);
  }, []);

  const toggleReduceMotion = useCallback(() => {
    setReduceMotionState((prev) => {
      const next = !prev;
      writeReduceMotionPreference(next);
      applyReduceMotionAttribute(next);
      return next;
    });
  }, []);

  const contextValue = useMemo(
    () => ({
      reduceMotion,
      setReduceMotion,
      toggleReduceMotion,
      hasAppMounted,
    }),
    [reduceMotion, setReduceMotion, toggleReduceMotion, hasAppMounted]
  );

  return (
    <ReduceMotionContext.Provider value={contextValue}>
      <MotionConfig reducedMotion={reduceMotion ? "always" : "user"}>
        <LazyMotion features={loadDomAnimationFeatures} strict>
          {children}
        </LazyMotion>
      </MotionConfig>
    </ReduceMotionContext.Provider>
  );
}
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { LazyMotion, MotionConfig } from "motion/react";
import {
  applyReduceMotionAttribute,
  readReduceMotionPreference,
  writeReduceMotionPreference,
} from "@/lib/motion";

const loadDomAnimationFeatures = () =>
  import("@/lib/motion-features").then((mod) => mod.default);

interface ReduceMotionContextValue {
  reduceMotion: boolean;
  setReduceMotion: (enabled: boolean) => void;
  toggleReduceMotion: () => void;
  hasAppMounted: boolean;
}

const defaultContextValue: ReduceMotionContextValue = {
  reduceMotion: false,
  setReduceMotion: () => {},
  toggleReduceMotion: () => {},
  hasAppMounted: false,
};

const ReduceMotionContext = createContext<ReduceMotionContextValue>(defaultContextValue);

export function useReduceMotionPreference() {
  return useContext(ReduceMotionContext);
}

/**
 * Root Motion provider: enforces async `domAnimation` via `LazyMotion strict`,
 * honours OS reduced motion (`reducedMotion="user"`), and lets the user override
 * it to `"always"` via the in-app Reduce motion toggle.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  const [reduceMotion, setReduceMotionState] = useState(false);
  const [hasAppMounted, setHasAppMounted] = useState(false);

  useEffect(() => {
    const saved = readReduceMotionPreference();
    queueMicrotask(() => {
      setReduceMotionState(saved);
      applyReduceMotionAttribute(saved);
      setHasAppMounted(true);
    });
  }, []);

  const setReduceMotion = useCallback((enabled: boolean) => {
    setReduceMotionState(enabled);
    writeReduceMotionPreference(enabled);
    applyReduceMotionAttribute(enabled);
  }, []);

  const toggleReduceMotion = useCallback(() => {
    setReduceMotionState((prev) => {
      const next = !prev;
      writeReduceMotionPreference(next);
      applyReduceMotionAttribute(next);
      return next;
    });
  }, []);

  const contextValue = useMemo(
    () => ({
      reduceMotion,
      setReduceMotion,
      toggleReduceMotion,
      hasAppMounted,
    }),
    [reduceMotion, setReduceMotion, toggleReduceMotion, hasAppMounted]
  );

  return (
    <ReduceMotionContext.Provider value={contextValue}>
      <MotionConfig reducedMotion={reduceMotion ? "always" : "user"}>
        <LazyMotion features={loadDomAnimationFeatures} strict>
          {children}
        </LazyMotion>
      </MotionConfig>
    </ReduceMotionContext.Provider>
  );
}

