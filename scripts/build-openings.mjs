import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { Chess } from "chess.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const OUTPUT_PATH = path.join(ROOT_DIR, "src", "data", "openings.json");

const BASE_URL = "https://raw.githubusercontent.com/lichess-org/chess-openings/master";
const VOLUMES = ["a", "b", "c", "d", "e"];
const MAX_PLIES = 30;

function epdKey(fen) {
  return fen.trim().split(/\s+/).slice(0, 4).join(" ");
}

function parseSanMoves(pgn) {
  return pgn
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\d+\.+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((tok) => tok && tok !== "*" && tok !== "1-0" && tok !== "0-1" && tok !== "1/2-1/2");
}

async function main() {
  const openings = {};
  let totalRows = 0;
  let skippedTooDeep = 0;
  let skippedInvalid = 0;

  for (const vol of VOLUMES) {
    const url = `${BASE_URL}/${vol}.tsv`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
    }
    const text = await res.text();
    const lines = text.split(/\r?\n/);

    for (let i = 1; i < lines.length; i += 1) {
      const line = lines[i]?.trim();
      if (!line) continue;
      const parts = line.split("\t");
      if (parts.length < 3) continue;

      totalRows += 1;
      const [ecoRaw, nameRaw, pgnRaw] = parts;
      const eco = ecoRaw.trim();
      const name = nameRaw.trim();
      const moves = parseSanMoves(pgnRaw);

      if (moves.length === 0) continue;
      if (moves.length > MAX_PLIES) {
        skippedTooDeep += 1;
        continue;
      }

      const chess = new Chess();
      let valid = true;
      for (const san of moves) {
        try {
          chess.move(san);
        } catch {
          valid = false;
          break;
        }
      }

      if (!valid) {
        skippedInvalid += 1;
        continue;
      }

      const key = epdKey(chess.fen());
      if (!openings[key]) {
        openings[key] = { eco, name };
      }
    }
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  const json = JSON.stringify(openings);
  fs.writeFileSync(OUTPUT_PATH, json, "utf8");

  const gz = zlib.gzipSync(json);
  const count = Object.keys(openings).length;

  console.log(
    `Built ${OUTPUT_PATH}\n` +
      `  entries: ${count} (from ${totalRows} rows; skipped >${MAX_PLIES} plies: ${skippedTooDeep}, invalid: ${skippedInvalid})\n` +
      `  raw size: ${(json.length / 1024).toFixed(2)} KB (${json.length} bytes)\n` +
      `  gzip size: ${(gz.length / 1024).toFixed(2)} KB (${gz.length} bytes)`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
