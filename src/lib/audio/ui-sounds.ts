import type { SoundEvent } from "./events";

const CONTROL = 'button, a[href], summary, [role="switch"], [role="tab"], [role="radio"], [role="menuitem"]';
/** Boards make their own move sounds; `data-sound="off"` marks controls that do too. */
const SILENT = '[data-sound="off"], [data-square], .camp-board-tray';

/** The sound for a click, read before the page reacts to it. */
export function uiSoundFor(target: EventTarget | null): SoundEvent | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest(CONTROL);
  if (!el || el.closest(SILENT)) return null;
  if (el.matches(':disabled, [aria-disabled="true"]')) return null;

  const role = el.getAttribute("role");
  if (role === "switch") return el.getAttribute("aria-checked") === "true" ? "uiOff" : "uiOn";
  if (role === "tab" || role === "radio" || el.hasAttribute("data-slide-key")) {
    const chosen = el.getAttribute("aria-selected") === "true" || el.getAttribute("aria-checked") === "true";
    return chosen ? null : "uiTab";
  }
  if (el instanceof HTMLAnchorElement) return "pageTurn";
  return "uiClick";
}
