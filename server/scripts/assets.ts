/// <reference types="node" />
// Assembles the Worker's static files in server/assets/: the site's build (site/dist/) at /, when it was built, the app
// in a browser (glasses/dist-web/) at /app/, and the scripts' recordings (bench/fixtures/*.wav) at /fixtures/, so a script that
// plays recorded speech plays in the hosted browser demo too, and the app packed for real glasses (fidget.ehpk at the repository's
// root) at /fidget.ehpk, when it was packed. Nothing in it may answer /session or /health, which are the Worker's: the
// Worker's config sends them to it first, and any such file is left out here too. With --build, the app in a browser is
// built first, the site when the repository has one with a build script, and the package for the glasses.
//
//   node scripts/assets.ts [--build]

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The Worker's own paths: no file may stand at them. */
export const WORKER_PATHS = ['session', 'health'] as const;

/** The app packed for real glasses, as `npm run pack -w @fidget/glasses` writes it to the repository's root. */
export const PACKAGE = 'fidget.ehpk';

export interface Assembled { app: number; site: number; fixtures?: number; pack?: true }

/** Every file under a folder, as paths relative to it. */
export function filesUnder(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1));
}

/** Builds the assets folder `out` from the repository at `root`. Throws when the app in a browser has not been built. */
export function assemble(root: string, out: string): Assembled {
  const app = join(root, 'glasses', 'dist-web');
  const site = join(root, 'site', 'dist');
  if (!existsSync(join(app, 'index.html'))) throw new Error('no glasses/dist-web/index.html: run npm run build:web -w @fidget/glasses first');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const hasSite = existsSync(join(site, 'index.html'));
  if (hasSite) {
    cpSync(site, out, { recursive: true });
    // /app/ is the app's alone.
    rmSync(join(out, 'app'), { recursive: true, force: true });
  }
  cpSync(app, join(out, 'app'), { recursive: true });
  const recorded = join(root, 'bench', 'fixtures');
  const wavs = existsSync(recorded) ? readdirSync(recorded).filter((name) => name.endsWith('.wav')) : [];
  rmSync(join(out, 'fixtures'), { recursive: true, force: true });
  for (const name of wavs) cpSync(join(recorded, name), join(out, 'fixtures', name));
  // The package for real glasses, when it was packed: one file at the root, for whoever has a pair to try it on.
  rmSync(join(out, PACKAGE), { force: true });
  const packed = existsSync(join(root, PACKAGE));
  if (packed) cpSync(join(root, PACKAGE), join(out, PACKAGE));
  for (const name of WORKER_PATHS) {
    for (const path of [name, `${name}.html`]) rmSync(join(out, path), { recursive: true, force: true });
  }
  const files = filesUnder(out);
  const counted = { app: files.filter((f) => f.startsWith('app/')).length, site: files.filter((f) => !f.startsWith('app/') && !f.startsWith('fixtures/') && f !== PACKAGE).length };
  return { ...counted, ...(wavs.length === 0 ? {} : { fixtures: wavs.length }), ...(packed ? { pack: true as const } : {}) };
}

/** The site's workspace name, when the repository has a site with a build script. */
export function siteWorkspace(root: string): string | null {
  const manifest = join(root, 'site', 'package.json');
  if (!existsSync(manifest)) return null;
  const pkg = JSON.parse(readFileSync(manifest, 'utf8')) as { name?: string; scripts?: Record<string, string> };
  return typeof pkg.name === 'string' && typeof pkg.scripts?.build === 'string' ? pkg.name : null;
}

function main(): void {
  const server = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const root = resolve(server, '..');
  if (process.argv.includes('--build')) {
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    execFileSync(npm, ['run', 'build:web', '-w', '@fidget/glasses'], { cwd: root, stdio: 'inherit' });
    const site = siteWorkspace(root);
    if (site !== null) execFileSync(npm, ['run', 'build', '-w', site], { cwd: root, stdio: 'inherit' });
    execFileSync(npm, ['run', 'pack', '-w', '@fidget/glasses'], { cwd: root, stdio: 'inherit' });
  }
  const done = assemble(root, join(server, 'assets'));
  console.log(`server/assets: the app (${done.app} files) at /app/, ${done.site > 0 ? `the site (${done.site} files) at /` : 'no site built'}, ${done.pack ? `the package for the glasses at /${PACKAGE}` : 'no package for the glasses'}`);
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
