// FLOATWORKS entrypoint (Node 22, standard library only).
// The game is the static site under game/ — one offline screen of canvas
// stealth: carry the seed past the lamp-eyes; one water wheel
// decides the water in both basins at once. This program hands game/ and
// screenshots/ to the grader and writes dossier.json with the kit's
// vendored buildDossier, refusing loudly if anything breaks a cap.
// Locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:  node serve.ts   then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

process.title = 'FLOATWORKS (stealth)';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: dossier text budget, screenshot count/size, and the
// game tree's file/byte/path limits. buildDossier enforces them; the
// report below names every violation at once instead of the first only.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function describeProblems(): string[] {
  const problems: string[] = [];
  const shotsDir = join(out, 'screenshots');
  const shots = existsSync(shotsDir) ? readdirSync(shotsDir) : [];
  if (shots.length > caps.screenshots.max) {
    problems.push(`screenshots/: ${shots.length} files, cap is ${caps.screenshots.max}`);
  }
  for (const name of shots) {
    const size = statSync(join(shotsDir, name)).size;
    if (size > caps.screenshots.max_bytes) {
      problems.push(`screenshots/${name}: ${size} bytes, cap is ${caps.screenshots.max_bytes}`);
    }
  }
  let files = 0, bytes = 0;
  const walk = (dir: string, rel: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      const relPath = `${rel}/${entry.name}`;
      if (Buffer.byteLength(relPath) > caps.game_path_max_bytes) {
        problems.push(`${relPath}: path over ${caps.game_path_max_bytes} bytes`);
      }
      if (entry.isDirectory()) walk(path, relPath);
      else { files += 1; bytes += lstatSync(path).size; }
    }
  };
  walk(join(out, 'game'), 'game');
  if (files > caps.game_max_files) problems.push(`game/: ${files} files, cap is ${caps.game_max_files}`);
  if (bytes > caps.game_max_bytes) problems.push(`game/: ${bytes} bytes, cap is ${caps.game_max_bytes}`);
  return problems;
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`FLOATWORKS: dossier.json written (${Buffer.byteLength(dossier)} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`dossier refused: ${err.message}`);
  for (const problem of describeProblems()) console.error(`  ${problem}`);
  process.exitCode = 1;
}
