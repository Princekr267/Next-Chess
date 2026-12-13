export type OverlayLayer = "nav" | "focus" | "overlay" | "toast";

export const Z_INDEX_VARS: Record<OverlayLayer, string> = {
  nav: "--z-nav",
  focus: "--z-focus",
  overlay: "--z-overlay",
  toast: "--z-toast",
};

export const OVERLAY_Z_CLASSES: Record<OverlayLayer, string> = {
  nav: "z-[var(--z-nav)]",
  focus: "z-[var(--z-focus)]",
  overlay: "z-[var(--z-overlay)]",
  toast: "z-[var(--z-toast)]",
};

type FsDocument = Document & {
  webkitFullscreenElement?: Element | null;
  mozFullScreenElement?: Element | null;
  msFullscreenElement?: Element | null;
};

/**
 * Returns the active fullscreen element across standard and vendor-prefixed APIs.
 */
export function getNativeFullscreenElement(doc: Document | undefined = typeof document !== "undefined" ? document : undefined): Element | null {
  if (!doc) return null;
  const fsDoc = doc as FsDocument;
  return (
    doc.fullscreenElement ||
    fsDoc.webkitFullscreenElement ||
    fsDoc.mozFullScreenElement ||
    fsDoc.msFullscreenElement ||
    null
  );
}

/**
 * Single portal mount target for overlays, sheets, banners, and toasts:
 * mounts inside the active fullscreen element when present (so overlays stay
 * visible inside the browser's fullscreen Top Layer subtree), otherwise `document.body`.
 */
export function getOverlayContainer(
  doc: Document | undefined = typeof document !== "undefined" ? document : undefined,
): HTMLElement | null {
  if (!doc) return null;
  const fsEl = getNativeFullscreenElement(doc);
  if (fsEl instanceof HTMLElement && fsEl.isConnected) {
    return fsEl;
  }
  return doc.body ?? null;
}

export function subscribeOverlayContainer(listener: () => void): () => void {
  if (typeof document === "undefined") return () => {};
  const events = [
    "fullscreenchange",
    "webkitfullscreenchange",
    "mozfullscreenchange",
    "MSFullscreenChange",
  ] as const;
  for (const ev of events) {
    document.addEventListener(ev, listener);
  }
  return () => {
    for (const ev of events) {
      document.removeEventListener(ev, listener);
    }
  };
}

let bodyScrollLockCount = 0;
let savedBodyOverflow: string | null = null;

/**
 * Reference-counted `document.body` scroll lock so overlapping Focus mode and
 * modal dialogs never prematurely unlock scroll when only one closes.
 */
export function acquireBodyScrollLock(): () => void {
  if (typeof document === "undefined" || !document.body) return () => {};
  if (bodyScrollLockCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  bodyScrollLockCount += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    bodyScrollLockCount = Math.max(0, bodyScrollLockCount - 1);
    if (bodyScrollLockCount === 0 && typeof document !== "undefined" && document.body) {
      document.body.style.overflow = savedBodyOverflow ?? "";
      savedBodyOverflow = null;
    }
  };
}

let openModalOverlayCount = 0;
const topLayerListeners = new Set<() => void>();

export function registerOpenModalOverlay(): () => void {
  openModalOverlayCount += 1;
  for (const listener of topLayerListeners) {
    listener();
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    openModalOverlayCount = Math.max(0, openModalOverlayCount - 1);
  };
}

export function hasOpenModalOverlay(): boolean {
  return openModalOverlayCount > 0;
}

export function subscribeModalOverlayOpened(listener: () => void): () => void {
  topLayerListeners.add(listener);
  return () => {
    topLayerListeners.delete(listener);
  };
}

const inertCounts = new WeakMap<HTMLElement, { count: number; prevInert: boolean; prevAriaHidden: string | null }>();

/**
 * Marks background siblings in the active container (and top-level `document.body`
 * nodes when portaling inside a fullscreen child) as `inert` while an overlay
 * is open, with reference counting so stacked modals restore cleanly.
 */
export function acquireBackgroundInert(activeElement: HTMLElement | null): () => void {
  if (typeof document === "undefined" || !activeElement) return () => {};

  const targets: HTMLElement[] = [];
  const parent = activeElement.parentElement;
  if (parent) {
    for (const child of Array.from(parent.children)) {
      if (child instanceof HTMLElement && child !== activeElement) {
        targets.push(child);
      }
    }
  }
  if (document.body && parent !== document.body) {
    for (const child of Array.from(document.body.children)) {
      if (
        child instanceof HTMLElement &&
        child !== activeElement &&
        !child.contains(activeElement)
      ) {
        targets.push(child);
      }
    }
  }

  for (const el of targets) {
    const existing = inertCounts.get(el);
    if (existing) {
      existing.count += 1;
    } else {
      const prevInert = Boolean(el.inert) || el.hasAttribute("inert");
      const prevAriaHidden = el.getAttribute("aria-hidden");
      inertCounts.set(el, { count: 1, prevInert, prevAriaHidden });
      el.inert = true;
      el.setAttribute("inert", "");
      el.setAttribute("aria-hidden", "true");
    }
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    for (const el of targets) {
      const entry = inertCounts.get(el);
      if (!entry) continue;
      entry.count -= 1;
      if (entry.count <= 0) {
        inertCounts.delete(el);
        el.inert = entry.prevInert;
        if (!entry.prevInert) {
          el.removeAttribute("inert");
        }
        if (entry.prevAriaHidden === null) {
          el.removeAttribute("aria-hidden");
        } else {
          el.setAttribute("aria-hidden", entry.prevAriaHidden);
        }
      }
    }
  };
}
