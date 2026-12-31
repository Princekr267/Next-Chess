import { beforeEach, describe, expect, it, vi } from "vitest";

const trigger = vi.fn();
const after = vi.fn();
vi.mock("@/lib/pusher-server", () => ({ getPusherServer: () => ({ trigger }) }));
vi.mock("next/server", () => ({ after: (task: unknown) => after(task) }));

import { broadcast } from "./broadcast";

describe("broadcast", () => {
  beforeEach(() => vi.resetAllMocks());

  it("starts sending at once but does not hold up the reply", async () => {
    trigger.mockReturnValue(new Promise(() => {}));
    await broadcast("room", "move", { from: "e2" });
    expect(trigger).toHaveBeenCalledWith("room", "move", { from: "e2" });
    expect(after).toHaveBeenCalledTimes(1);
  });

  it("never fails the request when Pusher is down", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    trigger.mockRejectedValue(new Error("down"));
    after.mockImplementation(() => {
      throw new Error("outside a request");
    });
    await expect(broadcast("room", "move", {})).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
