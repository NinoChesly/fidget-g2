/// <reference types="node" />
// The Worker's static files: the app in a browser at /app/, the site at / when it was built, and never a file at the
// Worker's own paths. The config sends /session and /health to the Worker first, and a path with no file reaches the
// Worker, which answers it with a plain 404.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assemble, filesUnder, PACKAGE, siteWorkspace, WORKER_PATHS } from '../scripts/assets';

vi.mock('../src/meter-do', () => ({ MeterDO: class {} }));
vi.mock('../src/session-do', () => ({ SessionDO: class {} }));
vi.mock('../src/memory/memory-do', () => ({ MemoryDO: class {} }));
vi.mock('../src/embedder-do', () => ({ Embedder: class {} }));

const SERVER = join(dirname(fileURLToPath(import.meta.url)), '..');
const made: string[] = [];

/** A repository with the given files in it. */
function repo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'fidget-assets-'));
  made.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

afterEach(() => {
  for (const root of made.splice(0)) rmSync(root, { recursive: true, force: true });
});

const APP = { 'glasses/dist-web/index.html': '<app>', 'glasses/dist-web/assets/index-1.js': 'js', 'glasses/dist-web/assets/index-1.css': 'css' };

describe('the assets folder', () => {
  it('holds the app packed for real glasses at its root when it was packed, counted as neither the app nor the site', () => {
    const packed = repo({ ...APP, 'site/dist/index.html': '<site>', [PACKAGE]: 'ehpk' });
    const out = join(packed, 'out');
    expect(assemble(packed, out)).toEqual({ app: 3, site: 1, pack: true });
    expect(readFileSync(join(out, PACKAGE), 'utf8')).toBe('ehpk');
    expect(PACKAGE).toBe('fidget.ehpk');
    // Not packed: no such file, and an older one from a build before does not stay.
    const bare = repo({ ...APP });
    mkdirSync(join(bare, 'out'), { recursive: true });
    writeFileSync(join(bare, 'out', PACKAGE), 'old');
    expect(assemble(bare, join(bare, 'out'))).toEqual({ app: 3, site: 0 });
    expect(filesUnder(join(bare, 'out'))).not.toContain(PACKAGE);
  });

  it('holds the app under app/, and no site when none was built', () => {
    const root = repo(APP);
    const out = join(root, 'server', 'assets');
    expect(assemble(root, out)).toEqual({ app: 3, site: 0 });
    expect(filesUnder(out).sort()).toEqual(['app/assets/index-1.css', 'app/assets/index-1.js', 'app/index.html']);
    expect(readFileSync(join(out, 'app', 'index.html'), 'utf8')).toBe('<app>');
  });

  it('holds the site at its root when it was built, and the app\'s own files at /app/ whatever the site has there', () => {
    const root = repo({ ...APP, 'site/dist/index.html': '<site>', 'site/dist/assets/site.css': 'css', 'site/dist/app/index.html': '<not the app>' });
    const out = join(root, 'server', 'assets');
    expect(assemble(root, out)).toEqual({ app: 3, site: 2 });
    expect(readFileSync(join(out, 'index.html'), 'utf8')).toBe('<site>');
    expect(readFileSync(join(out, 'app', 'index.html'), 'utf8')).toBe('<app>');
  });

  it('never holds a file at the Worker\'s own paths, and starts afresh each time', () => {
    const root = repo({
      ...APP, 'site/dist/index.html': '<site>', 'site/dist/session': 'stale', 'site/dist/session.html': 'x', 'site/dist/health.html': 'x', 'site/dist/health/index.html': 'x',
    });
    const out = join(root, 'server', 'assets');
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'old.txt'), 'left from before');
    assemble(root, out);
    expect(WORKER_PATHS).toEqual(['session', 'health']);
    expect(filesUnder(out).filter((f) => /^(session|health)(\.html|\/|$)/.test(f))).toEqual([]);
    expect(filesUnder(out)).not.toContain('old.txt');
  });

  it('is not made without the app\'s build', () => {
    const root = repo({ 'site/dist/index.html': '<site>' });
    expect(() => assemble(root, join(root, 'server', 'assets'))).toThrow('npm run build:web');
  });

  it('builds the site too, when the repository has one with a build script', () => {
    expect(siteWorkspace(repo({}))).toBeNull();
    expect(siteWorkspace(repo({ 'site/package.json': JSON.stringify({ name: '@fidget/site', scripts: { build: 'vite build' } }) }))).toBe('@fidget/site');
    expect(siteWorkspace(repo({ 'site/package.json': JSON.stringify({ name: '@fidget/site', scripts: {} }) }))).toBeNull();
  });
});

describe('the Worker\'s config', () => {
  // wrangler.jsonc holds whole-line comments only
  const config = JSON.parse(readFileSync(join(SERVER, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, '')) as {
    main: string; assets: { directory: string; binding: string; run_worker_first: string[]; not_found_handling: string };
  };

  it('serves the assembled folder, which git leaves out', () => {
    expect(config.assets.directory).toBe('./assets');
    expect(readFileSync(join(SERVER, '..', '.gitignore'), 'utf8').split('\n')).toContain('server/assets/');
  });

  it('sends /session and /health to the Worker before any file, and a path with no file to the Worker too', () => {
    // the film too: the Worker answers it in parts, which the static files do not (see film.test.ts), and reads it through the binding
    expect(config.assets.run_worker_first).toEqual(['/session', '/health', '/media/film.mp4']);
    expect(config.assets.binding).toBe('ASSETS');
    expect(config.assets.not_found_handling).toBe('none');
  });

  it('runs the assembly before a deploy and before the local server', () => {
    const scripts = (JSON.parse(readFileSync(join(SERVER, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts;
    expect(scripts.deploy).toMatch(/^node scripts\/assets\.ts --build && wrangler deploy /);
    expect(scripts.dev).toBe('node scripts/assets.ts --build && wrangler dev');
  });
});

describe('the Worker', () => {
  it('answers /health itself, and a path with no file with a plain 404', async () => {
    const worker = (await import('../src/worker')).default;
    const env = { VERSION: 'abc1234' } as Parameters<typeof worker.fetch>[1];
    const health = await worker.fetch(new Request('https://fidget.example/health'), env);
    expect([health.status, await health.text()]).toEqual([200, 'ok abc1234']);
    for (const path of ['/nothing', '/app/missing.js', '/session/x']) {
      const res = await worker.fetch(new Request(`https://fidget.example${path}`), env);
      expect([path, res.status, await res.text()]).toEqual([path, 404, 'not found']);
    }
    const plain = await worker.fetch(new Request('https://fidget.example/session'), env);
    expect([plain.status, await plain.text()]).toEqual([426, 'websocket only']);
  });
});
