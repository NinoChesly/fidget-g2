// @vitest-environment happy-dom
// The live demo's page: its bar, the lens, the controls in the phone page's words, the microphone's one plain line, the
// gallery's lens alone, and the session's address on the page's own server.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { COPY, mountDemo, mountGallery } from '../src/web/page';
import { sessionUrl } from '../src/web/url';

describe('the demo page', () => {
  it('has the bar, the lens and the controls, labelled as the phone page labels them', () => {
    const root = document.createElement('div');
    const page = mountDemo(root);
    const bar = root.querySelector('.w-bar');
    expect(bar?.querySelector('a')?.getAttribute('href')).toBe('/');
    expect(bar?.textContent).toBe('FidgetSample inbox. Nothing is sent anywhere.');
    expect(page.lens.getAttribute('role')).toBe('button');
    expect([page.tap, page.up, page.down, page.hold, page.talk].map((b) => b.textContent)).toEqual(['Tap', 'Swipe up', 'Swipe down', 'Hold to talk', 'Talk to him']);
    expect(root.contains(page.phone) && root.contains(page.tour) && page.lens.contains(page.lensSlot)).toBe(true);
  });

  it('says what the microphone is doing, and a refusal in one plain line', () => {
    const root = document.createElement('div');
    const page = mountDemo(root);
    const note = root.querySelector<HTMLElement>('.w-note');
    expect(note?.hidden).toBe(true);
    page.mic('starting');
    expect(page.talk.disabled).toBe(true);
    page.mic('on');
    expect([page.talk.textContent, page.talk.getAttribute('aria-pressed'), page.talk.disabled]).toEqual(['Stop listening', 'true', false]);
    page.mic('refused');
    expect([page.talk.textContent, note?.hidden, note?.textContent]).toEqual(['Talk to him', false, COPY.refused]);
    page.mic('off');
    expect(note?.hidden).toBe(true);
  });

  it('in the gallery is the lens alone', () => {
    const root = document.createElement('div');
    const slot = mountGallery(root);
    expect(root.children.length).toBe(1);
    expect(root.firstElementChild).toBe(slot);
    expect(root.querySelector('.w-bar, button')).toBeNull();
  });

  it('has no em dash, never names the model and never says AI', () => {
    const css = readFileSync(fileURLToPath(import.meta.url).replace(/test\/web-page\.test\.ts$/, 'src/web/web.css'), 'utf8');
    for (const text of [...Object.values(COPY), css]) {
      expect(text).not.toContain('\u2014');
      expect(text).not.toMatch(/\bAI\b|Claude/);
    }
  });
});

describe('the session\'s address', () => {
  it('is the page\'s own server, over TLS where the page is', () => {
    expect(sessionUrl({ protocol: 'https:', host: 'fidget-g2.fidget-server.workers.dev' }, undefined)).toBe('wss://fidget-g2.fidget-server.workers.dev/session');
    expect(sessionUrl({ protocol: 'http:', host: '127.0.0.1:8931' }, '')).toBe('ws://127.0.0.1:8931/session');
  });

  it('is the one the build names, when it names one', () => {
    expect(sessionUrl({ protocol: 'https:', host: 'example.org' }, 'ws://127.0.0.1:8787/session')).toBe('ws://127.0.0.1:8787/session');
  });
});
