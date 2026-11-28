/// <reference types="node" />
// The built page: no em dash anywhere in what is served, none of the words the copy rules forbid, and every link that
// points inside the site lands on something that is there.

import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Window } from 'happy-dom';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const site = dirname(dirname(fileURLToPath(import.meta.url)));
let out = '';
let html = '';
let doc: Document;

/** Every file under a folder, as paths relative to it. */
function files(dir: string, under = ''): string[] {
  return readdirSync(join(dir, under)).flatMap((name) => {
    const path = join(under, name);
    return statSync(join(dir, path)).isDirectory() ? files(dir, path) : [path];
  });
}

beforeAll(async () => {
  out = mkdtempSync(join(tmpdir(), 'fidget-site-'));
  await build({ root: site, configFile: join(site, 'vite.config.ts'), logLevel: 'silent', build: { outDir: out, emptyOutDir: true } });
  html = readFileSync(join(out, 'index.html'), 'utf8');
  // read as a document, with nothing it names fetched or run
  const window = new Window({ settings: { disableCSSFileLoading: true, disableJavaScriptFileLoading: true, disableJavaScriptEvaluation: true } });
  doc = new window.DOMParser().parseFromString(html, 'text/html') as unknown as Document;
}, 60_000);

afterAll(() => {
  if (out !== '') rmSync(out, { recursive: true, force: true });
});

describe('the built site', () => {
  it('names the film\'s frame by a mark of its own, which the page itself does not carry', () => {
    // <html> carries data-film (whether this copy has the film), so the player must not be found by that name:
    // the video once landed under the footer.
    const frames = doc.querySelectorAll('[data-film-frame]');
    expect(frames.length).toBe(1);
    expect(frames[0].classList.contains('film-frame')).toBe(true);
    expect(frames[0].querySelector('.film-play')).not.toBeNull();
    expect(doc.documentElement.hasAttribute('data-film-frame')).toBe(false);
    const script = readFileSync(join(site, 'src', 'main.ts'), 'utf8');
    expect(script).toContain("querySelector<HTMLElement>('[data-film-frame]')");
    expect(script).not.toContain("querySelector<HTMLElement>('[data-film]')");
  });

  it('serves no em dash in any page, style or script', () => {
    const text = files(out).filter((f) => /\.(html|css|js|svg|txt)$/.test(f));
    expect(text.length).toBeGreaterThan(3);
    for (const f of text) expect(readFileSync(join(out, f), 'utf8').includes('\u2014'), f).toBe(false);
  });

  it('never says "the first" and never says AI, in what the page shows or tells a reader', () => {
    const shown = [
      doc.body.textContent ?? '',
      doc.title,
      ...[...doc.querySelectorAll('[alt], [aria-label], meta[content]')].map((el) => `${el.getAttribute('alt') ?? ''} ${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('content') ?? ''}`),
    ].join('\n');
    expect(shown).not.toMatch(/\bthe first\b/i);
    expect(shown).not.toMatch(/\bA\.?I\b/);
    expect(shown).not.toMatch(/artificial intelligence/i);
  });

  it('has one h1 and the hero line', () => {
    expect(doc.querySelectorAll('h1')).toHaveLength(1);
    expect(doc.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('No wake word. You just talk.');
    expect(doc.title).toBe('Fidget: no wake word. You just talk.');
  });

  it('lands every link inside the page on an element with that id', () => {
    const anchors = [...doc.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href') ?? '');
    expect(anchors.length).toBeGreaterThan(2);
    for (const href of anchors) expect(doc.getElementById(href.slice(1)), href).not.toBeNull();
  });

  it('lands every link and file inside the site on a built file, and sends the demo links to /app/', () => {
    const refs = [...doc.querySelectorAll('[href], [src]')]
      .map((el) => el.getAttribute('href') ?? el.getAttribute('src') ?? '')
      .filter((ref) => ref.startsWith('/'));
    expect(refs.length).toBeGreaterThan(5);
    const demo = refs.filter((ref) => ref.startsWith('/app/'));
    expect(demo.length).toBeGreaterThanOrEqual(6);
    for (const ref of demo) expect(ref, ref).toMatch(/^\/app\/(\?say=[^&#]+)?$/);
    for (const ref of refs.filter((r) => !r.startsWith('/app/') && r !== '/')) {
      const path = ref.split(/[?#]/)[0];
      expect(existsSync(join(out, path)), ref).toBe(true);
    }
    // the lines to try open the demo with the line ready
    const says = demo.filter((ref) => ref.includes('?say=')).map((ref) => decodeURIComponent(ref.split('?say=')[1]));
    expect(says).toEqual(["When is Leo's birthday?", "Tell Mia I'm ten minutes late.", 'Where did Jonas say to meet?', 'Do I need a jacket?']);
  });

  it('links out only to the repository, its documents, the Chesly API and chesly.app', () => {
    const outside = [...doc.querySelectorAll('a[href^="http"]')].map((a) => a.getAttribute('href') ?? '');
    const allowed = /^https:\/\/(github\.com\/NinoChesly\/fidget-g2(\/blob\/main\/(JUDGES\.md|docs\/(measured|safety|how-it-works)\.md(#[a-z-]+)?))?|agents\.chesly\.app|chesly\.app)$/;
    expect(outside.length).toBeGreaterThan(5);
    for (const href of outside) expect(href, href).toMatch(allowed);
  });

  it('names the social picture by a whole address, when this copy has one', () => {
    const image = doc.querySelector('meta[property="og:image"]')?.getAttribute('content');
    if (image === null || image === undefined) return;
    expect(image).toMatch(/^https:\/\/[^/]+\/media\/og\.png$/);
  });

  it('loads one stylesheet and one script before the lens, which comes later', () => {
    expect(doc.querySelectorAll('link[rel="stylesheet"]')).toHaveLength(1);
    expect(doc.querySelectorAll('script[type="module"]')).toHaveLength(1);
    // the film is never asked for by the page itself: no video, no source, nothing preloaded
    expect(doc.querySelectorAll('video, source, link[rel="preload"][as="video"]')).toHaveLength(0);
  });
});
