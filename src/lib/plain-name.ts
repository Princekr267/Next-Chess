/**
 * A player's name for use in emails. Players choose it freely, so anything a
 * mail app could turn into a link is taken apart.
 */
export function plainName(name: string): string {
  return name
    .replace(/[\r\n]+/g, " ")
    .replace(/[a-z][a-z0-9+.-]*:\/+/gi, "")
    .replace(/[./\\@:\u2024\u3002\uFF0E\uFF61]+(?=\S)/g, " ")
    .trim();
}
