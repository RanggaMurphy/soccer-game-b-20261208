// MERIDIAN CUP — the hand-in program (Node 22+, standard library only).
// It copies the game and its screenshots beside this file into the
// output directory and writes the dossier the judge reads, using the
// kit's vendored library. Outside the grader, MAKEFUN_OUTPUT_DIR stands
// in for /output. It never writes anywhere else.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// The repository root is the directory holding this file; the output
// directory is the platform's, or the local stand-in for a dry run.
// MAKEFUN_OUTPUT_DIR wins on purpose: in the grader MAKEFUN_BOT_DIR is
// read-only, so preferring it would fail the copy. After writing the
// dossier, set its mode to 0644 so the scorer can read it.
const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps for this bounty: the dossier text is capped at
// 160 KiB, at most 4 screenshots of 256 KiB each, game/ at most 993
// files and 48 MiB, no path under game/ longer than 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  const dossierPath = join(out, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  chmodSync(dossierPath, 0o644);
  console.log(`MERIDIAN CUP handed in: dossier.json (${dossier.length} bytes) written to ${out}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
