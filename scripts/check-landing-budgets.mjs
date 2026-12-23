#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const LIMIT_GZ_BYTES = 6 * 1024; // Self-imposed 6 KB gz cap per theme landing CSS

const LANDING_CSS_FILES = [
  { id: "hearth", file: "src/components/themes/landing/hearth/hearth.css" },
  { id: "frost", file: "src/components/themes/landing/frost/frost.css" },
  { id: "monsoon", file: "src/components/themes/landing/monsoon/monsoon.css" },
  { id: "solstice", file: "src/components/season/summer/summer.css" },
  { id: "spatial-hero", file: "src/components/themes/landing/shared/spatial-hero.css" },
  { id: "scroll-primitives", file: "src/lib/scroll/primitives.css" },
];

let failed = false;
console.log("Checking per-theme landing CSS budgets (<= 6.0 KB gz each)...");

for (const entry of LANDING_CSS_FILES) {
  const full = path.join(ROOT, entry.file);
  if (!fs.existsSync(full)) continue;
  const gz = zlib.gzipSync(fs.readFileSync(full), { level: 9 }).byteLength;
  const ok = gz <= LIMIT_GZ_BYTES;
  console.log(
    `  [${ok ? "OK" : "FAIL"}] ${entry.id} landing CSS gzip: ${(gz / 1024).toFixed(2)} KB (limit 6.0 KB)`,
  );
  if (!ok) failed = true;
}

if (failed) {
  console.error("Landing CSS budget check failed.");
  process.exit(1);
}
console.log("All landing CSS budgets within limits.");
