/**
 * Whether the Play setup screen is showing. Scenery holds still on `/play`
 * while a game is on the board, and may move while someone is still choosing.
 */
let open = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Call when the setup screen appears; the returned function marks it gone. */
export function openPlaySetup(): () => void {
  open += 1;
  notify();
  return () => {
    open -= 1;
    notify();
  };
}

export const isPlaySetupOpen = () => open > 0;

export function subscribePlaySetup(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
