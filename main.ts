/**
 * Starfall Survey — make.fun entry build script.
 *
 * Run with Node 22+ (type-stripping):  node main.ts
 * Copies the static game (game/) into out/ and writes a build
 * manifest. The game itself is plain HTML/CSS/JS with zero
 * network requests and zero dependencies.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.join(root, 'game');
const outDir = path.join(root, 'out');

function listFiles(dir: string, base: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p, base));
    else out.push(path.relative(base, p));
  }
  return out.sort();
}

function main(): void {
  if (!existsSync(path.join(gameDir, 'index.html'))) {
    console.error('ERROR: game/index.html not found — nothing to build.');
    process.exit(1);
  }
  mkdirSync(outDir, { recursive: true });
  cpSync(gameDir, outDir, { recursive: true });
  const files = listFiles(outDir, outDir);
  const manifest = {
    name: 'Starfall Survey',
    bounty: 'best-space-exploration-game-20261204-1200',
    builtAt: new Date().toISOString(),
    entry: 'index.html',
    files,
  };
  writeFileSync(path.join(outDir, 'build-info.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('Starfall Survey build OK');
  console.log('  out/: ' + files.length + ' files');
  for (const f of files) console.log('    - ' + f);
  console.log('  open out/index.html in a desktop browser to play (fully offline).');
}

main();
