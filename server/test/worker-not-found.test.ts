/// <reference types="node" />
// A wrong address. A browser that opens one (a GET that accepts text/html) gets the site's own page for it, read from the
// static files and answered with status 404; every other request, and a server whose files have no such page, gets the
// plain words. The Worker's own paths answer as they always do.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/meter-do', () => ({ MeterDO: class {} }));
vi.mock('../src/session-do', () => ({ SessionDO: class {} }));
vi.mock('../src/memory/memory-do', () => ({ MemoryDO: class {} }));
vi.mock('../src/embedder-do', () => ({ Embedder: class {} }));

const worker = (await import('../src/worker')).default;
type Env = Parameters<typeof worker.fetch>[1];

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PAGE = '<!doctype html><title>Fidget: nothing here.</title><h1>Nothing here.</h1>';
const BROWSER = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8';

/** Static files that hold the given paths (each answered 200 with its text) and answer anything else as the real ones do. */
function assets(files: Record<string, string>): { fetch(request: Request): Promise<Response>; asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    fetch: async (request) => {
      const path = new URL(request.url).pathname;
      asked.push(`${request.method} ${path}`);
      const text = files[path];
      if (text === undefined) return new Response(null, { status: 404 });
      return new Response(text, { headers: { 'content-type': 'text/html; charset=utf-8', etag: '"page"' } });
    },
  };
}

const envWith = (files: { fetch(request: Request): Promise<Response> } | undefined): Env => ({ VERSION: 'abc1234', ASSETS: files }) as unknown as Env;
const ask = (env: Env, path: string, init: RequestInit = {}) => worker.fetch(new Request(`https://fidget.example${path}`, init), env);

describe('a wrong address, opened in a browser', () => {
  it('gets the site\'s page for it, with status 404, as a page', async () => {
    const files = assets({ '/404': PAGE });
    for (const path of ['/judges', '/demo', '/app/nope', '/film?x=1']) {
      const res = await ask(envWith(files), path, { headers: { accept: BROWSER } });
      expect([path, res.status, res.headers.get('content-type')]).toEqual([path, 404, 'text/html; charset=utf-8']);
      expect(await res.text()).toBe(PAGE);
    }
    // the page is asked for by its own path, never by the wrong one
    expect(new Set(files.asked)).toEqual(new Set(['GET /404']));
  });

  it('is never kept by a browser or a cache as that address\'s answer', async () => {
    const res = await ask(envWith(assets({ '/404': PAGE })), '/judges', { headers: { accept: BROWSER } });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('etag')).toBeNull();
  });

  it('finds the page under its file name too, where the static files serve it there', async () => {
    const files = assets({ '/404.html': PAGE });
    const res = await ask(envWith(files), '/judges', { headers: { accept: 'text/html' } });
    expect([res.status, await res.text()]).toEqual([404, PAGE]);
    expect(files.asked).toEqual(['GET /404', 'GET /404.html']);
  });
});

describe('every other request to a wrong address', () => {
  it('keeps the plain answer, and the static files are never asked', async () => {
    const files = assets({ '/404': PAGE });
    const env = envWith(files);
    const others: RequestInit[] = [
      {},
      { headers: { accept: '*/*' } },
      { headers: { accept: 'application/json' } },
      { headers: { accept: 'image/avif,image/webp,*/*' } },
      { method: 'POST', headers: { accept: BROWSER } },
      { method: 'HEAD', headers: { accept: BROWSER } },
    ];
    for (const init of others) {
      const res = await ask(env, '/judges', init);
      expect([JSON.stringify(init), res.status, res.headers.get('content-type')]).toEqual([JSON.stringify(init), 404, 'text/plain;charset=UTF-8']);
      if (init.method !== 'HEAD') expect(await res.text()).toBe('not found');
    }
    expect(files.asked).toEqual([]);
  });

  it('is plain for a browser too when the files hold no such page, cannot be read, or are not there at all', async () => {
    const broken = { fetch: async (): Promise<Response> => { throw new Error('no files'); } };
    for (const files of [assets({}), broken, undefined]) {
      const res = await ask(envWith(files), '/judges', { headers: { accept: BROWSER } });
      expect([res.status, await res.text()]).toEqual([404, 'not found']);
    }
  });
});

describe('the Worker\'s own paths', () => {
  it('answer a browser as they answer anything else', async () => {
    const files = assets({ '/404': PAGE });
    const health = await ask(envWith(files), '/health', { headers: { accept: BROWSER } });
    expect([health.status, await health.text()]).toEqual([200, 'ok abc1234']);
    const session = await ask(envWith(files), '/session', { headers: { accept: BROWSER } });
    expect([session.status, await session.text()]).toEqual([426, 'websocket only']);
    expect(files.asked).toEqual([]);
  });
});

describe('the site\'s page for a wrong address', () => {
  const html = readFileSync(join(ROOT, 'site', 'public', '404.html'), 'utf8');

  it('is a file of the site, served as it is, that stands alone', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<title>Fidget: nothing here.</title>');
    expect(html).toContain('<meta name="robots" content="noindex" />');
    // only files every copy of the site has: Fidget himself and the site's type
    const named = [...html.matchAll(/(?:src|href)="([^"]+)"|url\('([^']+)'\)/g)].map((m) => m[1] ?? m[2]);
    expect([...new Set(named)].sort()).toEqual(['/', '/app/', '/fidget.svg', '/fonts/geist.woff']);
    expect(html).not.toMatch(/<script/);
  });

  it('says there is nothing here and offers the demo and the way back, in plain words', () => {
    expect(html).toContain('<h1>Nothing here.</h1>');
    expect(html).toContain('<p>There is no page at this address.</p>');
    expect(html).toContain('<a class="pill" href="/app/">Try it in your browser</a>');
    expect(html).toContain('<a class="text-link" href="/">Back to Fidget</a>');
    expect(html.includes('\u2014')).toBe(false);
    expect(html).not.toMatch(/\bA\.?I\b|\bthe first\b/i);
  });
});
