import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function collectSourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx)$/.test(entry.name)
    ) {
      results.push(full);
    }
  }
  return results;
}

describe("SUMMER-3 R1 structure parity invariant", () => {
  it("contains zero Summer theme-id branching outside src/components/themes and src/lib/themes", () => {
    const root = process.cwd();
    const candidates = [
      ...collectSourceFiles(path.join(root, "src", "components")),
      ...collectSourceFiles(path.join(root, "src", "app")),
    ];

    const offenders: string[] = [];
    for (const file of candidates) {
      const rel = path.relative(root, file).replace(/\\/g, "/");
      if (rel.startsWith("src/components/themes/")) continue;

      const text = fs.readFileSync(file, "utf8");
      if (/\b(?:isSummer|summerActive)\b/.test(text) || /===\s*["']summer["']/.test(text)) {
        offenders.push(rel);
      }
    }

    expect(offenders).toEqual([]);
  });
});
