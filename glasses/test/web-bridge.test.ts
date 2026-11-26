// @vitest-environment happy-dom
// The browser's stand-in for Even's bridge: what the glasses would be sent is drawn on the page's copy of the lens, what
// the app keeps goes to the browser's storage, and the page's gestures and microphone frames reach the app as the
// glasses' would.

import { describe, expect, it } from 'vitest';
import { createMirror } from '../src/mirror';
import type { Measure } from '../src/renderer';
import type { Input, Page } from '../src/types';
import { webBridge, type StorageLike } from '../src/web/bridge';

const measure: Measure = {
  width: (text) => [...text].length * 8,
  lines: (text, width) => Math.max(1, Math.ceil(([...text].length * 8) / width)),
};

const PAGE: Page = {
  texts: [{ id: 1, name: 'words', x: 0, y: 0, w: 400, h: 60, text: 'Hello Mia', level: 4, z: 1 }],
  pictures: [{ id: 2, name: 'fidget', x: 384, y: 224, w: 192, h: 64, z: 0 }],
  menu: [],
};

/** A PNG's signature and IHDR: enough for the mirror to read its size. */
function png(w: number, h: number): Uint8Array {
  const out = new Uint8Array(33);
  out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(out.buffer);
  view.setUint32(16, w);
  view.setUint32(20, h);
  return out;
}

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const words = (el: HTMLElement): string => [...el.querySelectorAll('text')].map((t) => t.textContent).join(' ');

describe('the stand-in bridge', () => {
  it('draws a page, a text and a picture on the lens copy, as the glasses would show them', async () => {
    const mirror = createMirror(measure);
    const bridge = webBridge({ mirror, storage: null });
    await bridge.page(PAGE);
    expect(words(mirror.el)).toBe('Hello Mia');
    await bridge.text(1, 'words', 'On my way', 3);
    expect(words(mirror.el)).toBe('On my way');
    await bridge.picture(2, 'fidget', png(192, 64));
    const image = mirror.el.querySelector('[data-id="2"] image');
    expect(image?.getAttribute('href')).toMatch(/^data:image\/png;base64,/);
    expect(image?.getAttribute('width')).toBe('192');
  });

  it('keeps what the app keeps in the browser\'s storage, and reads it back on the next visit', async () => {
    const storage = memoryStorage();
    const first = webBridge({ mirror: createMirror(measure), storage });
    expect(await first.get('fidget.tour')).toBe('');
    await first.set('fidget.tour', 'done');
    expect(storage.data.get('fidget.tour')).toBe('done');
    const again = webBridge({ mirror: createMirror(measure), storage });
    expect(await again.get('fidget.tour')).toBe('done');
  });

  it('keeps it for the page alone where the browser refuses its storage', async () => {
    const refusing: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const bridge = webBridge({ mirror: createMirror(measure), storage: refusing });
    await bridge.set('fidget.listen', 'hold');
    expect(await bridge.get('fidget.listen')).toBe('hold');
    expect(await webBridge({ mirror: createMirror(measure), storage: null }).get('fidget.listen')).toBe('');
  });

  it('passes the page\'s gestures on as the glasses\' inputs, and its microphone frames with no voice tag', () => {
    const bridge = webBridge({ mirror: createMirror(measure), storage: null });
    const inputs: Input[] = [];
    const frames: [number, string][] = [];
    bridge.onInput((i) => inputs.push(i));
    bridge.onAudio((pcm, role) => frames.push([pcm.length, role]));
    bridge.input({ t: 'tap' });
    bridge.input({ t: 'hold', on: true });
    bridge.audio(new Uint8Array(640));
    expect(inputs).toEqual([{ t: 'tap' }, { t: 'hold', on: true }]);
    expect(frames).toEqual([[640, 'unknown']]);
  });

  it('always grants the microphone and closes nothing, as the simulator does', async () => {
    const bridge = webBridge({ mirror: createMirror(measure), storage: null });
    expect(await bridge.mic(true)).toBe(true);
    expect(await bridge.mic(false)).toBe(true);
    await expect(bridge.exit()).resolves.toBeUndefined();
  });
});
