import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (
      (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) &&
      !entry.name.includes(".test.")
    ) {
      out.push(full);
    }
  }
  return out;
}

const HEX_COLOR_RE = /#[0-9a-fA-F]{3,8}\b/g;

describe("THEMES-v2 T2 component colour tokenization guard", () => {
  it("contains zero hardcoded hex colour literals in src/components/**", () => {
    const root = path.join(process.cwd(), "src", "components");
    const files = walk(root);
    const violations: string[] = [];

    for (const file of files) {
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      lines.forEach((line, idx) => {
        // Ignore URL fragments inside SVG/data URLs or comments; flag CSS/JSX hex colours
        const trimmed = line.trim();
        if (trimmed.startsWith("//") || trimmed.startsWith("*")) return;
        const matches = line.match(HEX_COLOR_RE);
        if (matches) {
          violations.push(
            `${path.relative(process.cwd(), file)}:${idx + 1}: ${matches.join(", ")}`,
          );
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
