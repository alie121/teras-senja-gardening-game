// main.ts — Teras Senja's entry program (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file to /output (or
// $MAKEFUN_OUTPUT_DIR) and writes /output/dossier.json with buildDossier
// from vendor/makefun-game.ts. It runs twice and both runs write the same
// bytes: no clocks, no randomness, no unsorted listings anywhere in here.

import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files in all,
// or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

/**
 * Every refusal buildDossier would make of the output tree, one line each,
 * so a local run shows all of them at once instead of the first only.
 */
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let listing;
    try {
      listing = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true });
    } catch {
      found.push(`dossier: game/${rel} cannot be read`);
      continue;
    }
    for (const e of listing) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      if (Buffer.byteLength(path) > 1000) found.push(`dossier cap: game/${path} is over 1000 bytes`);
      entries += 1;
      const st = lstatSync(join(gameDir, path));
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) bytes += st.size;
      else found.push(`dossier: game/${path} is a link or special file`);
    }
  }
  if (entries > 993) found.push(`dossier cap: game/ has ${n(entries)} entries (max 993)`);
  if (bytes > 50331648) found.push(`dossier cap: game/ is ${n(bytes)} bytes (max 48 MiB)`);
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) found.push('dossier: game/index.html is missing');
  else if (lstatSync(indexPath).size > 1048576) found.push('dossier cap: game/index.html is over 1 MiB');
  const shotsDir = join(dir, 'screenshots');
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
  } catch {
    found.push('dossier: screenshots/ is missing');
  }
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
  if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max 4)`);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    const size = lstatSync(path).size;
    if (size > 262144) found.push(`dossier cap: screenshots/${name} is ${n(size)} bytes (max 256 KiB)`);
    const head = readFileSync(path).subarray(0, 8);
    if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      found.push(`dossier: screenshots/${name} is neither PNG nor JPEG`);
    }
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
