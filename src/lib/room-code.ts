/**
 * Generate a short, human-friendly room code.
 * Format: 6 uppercase alphanumeric chars (no ambiguous chars like 0/O, 1/I/L).
 * 30^6 = 729 million possible codes — collision-safe for a small-scale app.
 */

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // 30 chars, no 0/O/1/I/L
const MAX_UNBIASED_BYTE = Math.floor(256 / ALPHABET.length) * ALPHABET.length; // 240

export function generateRoomCode(length = 6): string {
  const out: string[] = [];
  const buf = new Uint8Array(length * 2);
  while (out.length < length) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && out.length < length; i += 1) {
      if (buf[i] < MAX_UNBIASED_BYTE) {
        out.push(ALPHABET[buf[i] % ALPHABET.length]);
      }
    }
  }
  return out.join("");
}
