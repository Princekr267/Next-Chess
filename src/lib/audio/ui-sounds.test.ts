import { afterEach, describe, expect, it } from "vitest";
import { uiSoundFor } from "./ui-sounds";

function soundOf(html: string): string | null {
  document.body.innerHTML = html;
  return uiSoundFor(document.querySelector("[data-hit]"));
}

describe("uiSoundFor", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("gives each kind of control its own sound", () => {
    expect(soundOf("<button><i data-hit></i></button>")).toBe("uiClick");
    expect(soundOf('<a href="/play" data-hit>Play</a>')).toBe("pageTurn");
    expect(soundOf('<button role="switch" aria-checked="false" data-hit></button>')).toBe("uiOn");
    expect(soundOf('<button role="switch" aria-checked="true" data-hit></button>')).toBe("uiOff");
    expect(soundOf('<button role="tab" aria-selected="false" data-hit></button>')).toBe("uiTab");
  });

  it("stays quiet on boards, disabled controls, chosen tabs and plain text", () => {
    expect(soundOf("<p data-hit>Text</p>")).toBeNull();
    expect(soundOf("<button disabled data-hit></button>")).toBeNull();
    expect(soundOf('<button role="tab" aria-selected="true" data-hit></button>')).toBeNull();
    expect(soundOf('<div data-sound="off"><button data-hit></button></div>')).toBeNull();
    expect(soundOf('<div class="camp-board-tray"><button data-hit></button></div>')).toBeNull();
    expect(uiSoundFor(null)).toBeNull();
  });
});
