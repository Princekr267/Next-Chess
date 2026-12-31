import { after } from "next/server";
import { getPusherServer } from "@/lib/pusher-server";

/**
 * Sends a live event without making the caller wait for Pusher. The send starts
 * at once; `after` only keeps the server alive until it has gone out. A failure
 * is logged and never fails the request, because clients also poll the room.
 */
export async function broadcast(
  channel: string,
  event: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const sent = (async () => {
    try {
      await getPusherServer().trigger(channel, event, payload);
    } catch (err) {
      console.error(`[broadcast] ${event} was not sent (non-fatal):`, err);
    }
  })();
  try {
    after(() => sent);
  } catch {
    // Outside a request, as in tests, there is nothing to keep alive.
    await sent;
  }
}
