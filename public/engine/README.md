# Stockfish Engine Static Assets

This folder holds the static WebAssembly chess engine files served from `/engine/` in the browser:

- `stockfish-19-lite-single.js`
- `stockfish-19-lite-single.wasm`

These files are copied automatically from `node_modules/stockfish/bin/` by `npm run copy-engine` (which also runs on `postinstall`) and are excluded from Git via `.gitignore`.

## License Notice

Stockfish and `stockfish.js` are free software licensed under the **GNU General Public License v3.0 (GPL-3.0)**. See `node_modules/stockfish/Copying.txt` for the full license text.
