// Dead-Stick Thermal Run — hand-in program (Node 22, standard library only).
//
// The game itself lives in game/ beside this file: plain static HTML, CSS and
// ES modules that a desktop browser runs offline. This program copies game/
// and screenshots/ into the output directory (MAKEFUN_OUTPUT_DIR when set,
// otherwise /output) and writes dossier.json there using buildDossier from
// the vendored make.fun library, with the scorer's caps. It never deletes
// anything: the output directory is created if missing and files are copied
// over whatever is already present.
//
// Local check:  MAKEFUN_OUTPUT_DIR=/tmp/deadstick-out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// Caps mirror the sealed scorer: at most 4 screenshots of 256 KiB each,
// game/ at most 993 entries and 48 MiB, paths at most 1000 bytes, and the
// dossier text budget the judge reads.
const scorerCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTreeInto(sourceName: string): void {
  const source = join(repoRoot, sourceName);
  if (!existsSync(source)) {
    throw new Error(`missing ${sourceName}/ beside main.ts`);
  }
  cpSync(source, join(outputDir, sourceName), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyTreeInto('game');
copyTreeInto('screenshots');

try {
  const dossier = buildDossier(outputDir, scorerCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`dossier.json written to ${outputDir} (${dossier.length} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`buildDossier refused this entry: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
