import { getThemeDefinition } from "./registry";
import {
  applySunCssVars,
  clearSunCssVars,
  readSunPreferences,
  SUN_CHANGE_EVENT,
  sunPhaseFromDate,
  sunState,
} from "./sun";
import type { ThemeId } from "./types";

export interface ThemeFxOptions {
  root?: HTMLElement;
  doc?: Document;
  reduceEffects?: boolean;
}

export type ThemeFxEnabler = (ctx: {
  themeId: ThemeId;
  root: HTMLElement;
  doc: Document;
  reduceEffects: boolean;
}) => () => void;

const enableMetaThemeColor: ThemeFxEnabler = ({ themeId, doc }) => {
  const def = getThemeDefinition(themeId);
  let meta = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  let created = false;
  const previousContent = meta?.getAttribute("content") ?? null;

  if (!meta) {
    meta = doc.createElement("meta");
    meta.setAttribute("name", "theme-color");
    doc.head?.appendChild(meta);
    created = true;
  }
  meta.setAttribute("content", def.themeColor);

  return () => {
    if (!meta) return;
    if (created) {
      meta.remove();
    } else if (previousContent !== null) {
      meta.setAttribute("content", previousContent);
    } else {
      meta.removeAttribute("content");
    }
  };
};

const enableFrostCssAndAttrs: ThemeFxEnabler = ({ root }) => {
  root.dataset.winterTheme = "true";
  if (typeof window !== "undefined") {
    void import("@/styles/themes/frost.css").then(() => {
      if (root.dataset.theme === "frost") {
        root.style.removeProperty("background-color");
      }
    });
  }
  return () => {
    delete root.dataset.winterTheme;
  };
};

const enableEvergreenCssAndAttrs: ThemeFxEnabler = ({ root }) => {
  root.dataset.evergreenTheme = "true";
  if (typeof window !== "undefined") {
    void import("@/styles/themes/evergreen.css").then(() => {
      if (root.dataset.theme === "evergreen") {
        root.style.removeProperty("background-color");
      }
    });
  }
  return () => {
    delete root.dataset.evergreenTheme;
  };
};

const enableSummerCssAndAttrs: ThemeFxEnabler = ({ root, doc }) => {
  root.dataset.summerTheme = "true";

  const syncFromPrefs = () => {
    const prefs = readSunPreferences();
    if (prefs.gameFollows && root.dataset.summerGame === "1") return;
    const phase =
      prefs.mode === "live" ? sunPhaseFromDate().phase : prefs.phase;
    applySunCssVars(sunState(phase), { root, doc, throttleMs: 0 });
  };

  syncFromPrefs();

  if (typeof window !== "undefined") {
    void import("@/styles/themes/summer.css").then(() => {
      if (root.dataset.theme === "summer") {
        root.style.removeProperty("background-color");
      }
    });
  }

  let liveTimer: ReturnType<typeof setInterval> | null = null;
  const clearTimer = () => {
    if (liveTimer !== null) {
      clearInterval(liveTimer);
      liveTimer = null;
    }
  };

  const syncTimerState = () => {
    clearTimer();
    if (typeof document === "undefined" || document.hidden) return;
    const prefs = readSunPreferences();
    if (prefs.mode !== "live") return;
    liveTimer = setInterval(syncFromPrefs, 60_000);
  };

  const onVisibilityOrPrefChange = () => {
    syncFromPrefs();
    syncTimerState();
  };

  if (typeof window !== "undefined") {
    syncTimerState();
    doc.addEventListener("visibilitychange", onVisibilityOrPrefChange);
    window.addEventListener(SUN_CHANGE_EVENT, onVisibilityOrPrefChange);
  }

  return () => {
    clearTimer();
    if (typeof window !== "undefined") {
      doc.removeEventListener("visibilitychange", onVisibilityOrPrefChange);
      window.removeEventListener(SUN_CHANGE_EVENT, onVisibilityOrPrefChange);
    }
    clearSunCssVars(root);
    delete root.dataset.summerTheme;
  };
};

const FX_HANDLERS: Record<string, ThemeFxEnabler> = {
  "classic-meta": enableMetaThemeColor,
  "frost-meta": enableMetaThemeColor,
  "frost-specks": enableFrostCssAndAttrs,
  "summer-meta": enableMetaThemeColor,
  "summer-clay": enableSummerCssAndAttrs,
  "evergreen-meta": enableMetaThemeColor,
  "evergreen-baize": enableEvergreenCssAndAttrs,
};

/**
 * Enables a theme's `[data-theme]` attribute and registered effects,
 * returning a deterministic cleanup callback that tears down every DOM node,
 * attribute, and listener without leaking across theme switches.
 */
export function mountThemeFx(
  themeId: ThemeId,
  options: ThemeFxOptions = {},
): () => void {
  const doc = options.doc ?? (typeof document !== "undefined" ? document : undefined);
  const root = options.root ?? doc?.documentElement;
  if (!doc || !root) return () => {};

  const def = getThemeDefinition(themeId);
  const prevTheme = root.dataset.theme;
  const prevReduceEffects = root.dataset.reduceEffects;

  root.dataset.theme = def.id;
  if (def.id === "classic") {
    root.style.removeProperty("background-color");
  }
  if (options.reduceEffects) {
    root.dataset.reduceEffects = "true";
  } else {
    delete root.dataset.reduceEffects;
  }

  const cleanups: Array<() => void> = [];
  for (const fxId of def.fx) {
    const handler = FX_HANDLERS[fxId];
    if (handler) {
      cleanups.push(
        handler({
          themeId: def.id,
          root,
          doc,
          reduceEffects: Boolean(options.reduceEffects),
        }),
      );
    }
  }

  return () => {
    for (let i = cleanups.length - 1; i >= 0; i -= 1) {
      cleanups[i]?.();
    }
    if (prevTheme !== undefined) {
      root.dataset.theme = prevTheme;
    } else {
      delete root.dataset.theme;
    }
    if (prevReduceEffects !== undefined) {
      root.dataset.reduceEffects = prevReduceEffects;
    } else {
      delete root.dataset.reduceEffects;
    }
  };
}
