#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();

const BUDGETS = {
  cssGzipBytes: 6 * 1024, // 6 KB gzip per theme CSS
  assetsRawBytes: 40 * 1024, // 40 KB textures + SVG assets per theme
  jsGzipBytes: 5 * 1024, // 5 KB gzip per theme JS runtime/fx module
  fontWoff2Bytes: 40 * 1024, // 40 KB display font subset per theme
};

function gzipSize(filePaths) {
  let combined = Buffer.alloc(0);
  for (const rel of filePaths) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    combined = Buffer.concat([combined, fs.readFileSync(full)]);
  }
  return zlib.gzipSync(combined, { level: 9 }).byteLength;
}

function rawSize(filePaths) {
  let total = 0;
  for (const rel of filePaths) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    total += fs.statSync(full).size;
  }
  return total;
}

const THEME_BUDGET_SPECS = [
  {
    id: "frost",
    css: ["src/styles/themes/frost.css"],
    assets: ["public/frost-crystal.webp", "public/frost-grain.webp"],
    js: [
      "src/lib/themes/fx.ts",
      "src/lib/festive.ts",
      "src/lib/winter-specks.ts",
      "src/lib/crystal.ts",
    ],
  },
  {
    id: "evergreen",
    css: ["src/styles/themes/evergreen.css"],
    assets: [],
    js: [
      "src/lib/themes/fx.ts",
    ],
  },
  {
    id: "summer",
    css: ["src/styles/themes/summer.css"],
    assets: [],
    js: [
      "src/lib/themes/fx.ts",
      "src/lib/themes/sun.ts",
      "src/components/themes/SunControl.tsx",
    ],
    cssBudget: 8 * 1024,
    jsBudget: 8 * 1024,
  },
];

function stripTsCommentsAndWhitespace(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "")
    .replace(/\n\s+/g, "\n")
    .trim();
}

function gzipMinifiedJsSize(filePaths) {
  let combined = "";
  for (const rel of filePaths) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    combined += stripTsCommentsAndWhitespace(fs.readFileSync(full, "utf8")) + "\n";
  }
  return zlib.gzipSync(Buffer.from(combined, "utf8"), { level: 9 }).byteLength;
}

let failed = false;

console.log("Checking THEMES-v2 per-theme performance budgets...");

for (const spec of THEME_BUDGET_SPECS) {
  const existingCss = spec.css.filter((p) => fs.existsSync(path.join(ROOT, p)));
  const cssGz = existingCss.length > 0 ? gzipSize(existingCss) : 0;
  const assetsBytes = rawSize(spec.assets);
  const jsGz = gzipMinifiedJsSize(spec.js);

  // Measure inline SVG data URI inside globals.css / frost.css for Frost asset budget
  const scanCss =
    spec.id === "frost" ? [...existingCss, "src/app/globals.css"] : existingCss;
  let inlineSvgBytes = 0;
  for (const cssRel of scanCss) {
    const cssPath = path.join(ROOT, cssRel);
    if (!fs.existsSync(cssPath)) continue;
    const text = fs.readFileSync(cssPath, "utf8");
    const matches = text.match(/data:image\/svg\+xml[^)"']+/g) ?? [];
    for (const m of matches) {
      inlineSvgBytes += Buffer.byteLength(m, "utf8");
    }
  }
  const totalAssetBytes = assetsBytes + inlineSvgBytes;

  const checks = [
    ["CSS gzip", cssGz, spec.cssBudget ?? BUDGETS.cssGzipBytes],
    ["Textures + inline SVG", totalAssetBytes, BUDGETS.assetsRawBytes],
    ["Theme JS gzip", jsGz, spec.jsBudget ?? BUDGETS.jsGzipBytes],
  ];

  for (const [label, actual, limit] of checks) {
    const status = actual <= limit ? "OK" : "FAIL";
    console.log(
      `  [${status}] ${spec.id} ${label}: ${(actual / 1024).toFixed(2)} KB (limit ${(limit / 1024).toFixed(1)} KB)`,
    );
    if (actual > limit) {
      failed = true;
    }
  }
}

// Also verify any emitted next/font woff2 theme assets if .next exists
const mediaDir = path.join(ROOT, ".next", "static", "media");
if (fs.existsSync(mediaDir)) {
  const woffFiles = fs.readdirSync(mediaDir).filter((f) => f.endsWith(".woff2"));
  for (const file of woffFiles) {
    const size = fs.statSync(path.join(mediaDir, file)).size;
    if (size > BUDGETS.fontWoff2Bytes) {
      console.log(
        `  [WARN] WOFF2 ${file}: ${(size / 1024).toFixed(2)} KB (theme display font limit ${(BUDGETS.fontWoff2Bytes / 1024).toFixed(1)} KB)`,
      );
    }
  }
}

if (failed) {
  console.error("Theme budget check failed.");
  process.exit(1);
}
console.log("All theme budgets within limits.");
