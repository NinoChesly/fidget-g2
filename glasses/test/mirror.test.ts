// @vitest-environment happy-dom
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMirror, GREY_GREEN, LEVEL_GREEN, mirroring } from '../src/mirror';
import type { Measure } from '../src/renderer';
import type { Bridge, Level, Page, TextBox } from '../src/types';

// 8 px a character; the mirror breaks lines itself, from widths alone
const measure: Measure = {
  width: (text) => [...text].length * 8,
  lines: (text, width) => Math.max(1, Math.ceil(([...text].length * 8) / width)),
};

const css = readFileSync(fileURLToPath(import.meta.url).replace(/test\/mirror\.test\.ts$/, 'src/mirror.css'), 'utf8');

/** A PNG's signature and IHDR, enough for its size to be read: w x h, 8-bit grey. */
function png(w: number, h: number): Uint8Array {
  const out = new Uint8Array(33);
  out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(out.buffer);
  view.setUint32(16, w);
  view.setUint32(20, h);
  out[24] = 8;
  return out;
}

const text = (over: Partial<TextBox> & { id: number }): TextBox => ({ name: `t${over.id}`, x: 0, y: 0, w: 200, h: 30, text: '', level: 4, z: 0, ...over });

function page(texts: TextBox[], pictures: Page['pictures'] = []): Page {
  return { texts, pictures, menu: [] };
}

const svgOf = (el: HTMLElement) => el.querySelector('svg') as SVGSVGElement;
const boxOf = (el: HTMLElement, id: number) => el.querySelector(`[data-id="${id}"]`) as SVGGElement | null;
const words = (g: Element) => [...g.querySelectorAll('text')];
/** The lines of a text box: each line's words joined by the spaces between them as the lens measures them. */
function lines(g: Element): { y: number; text: string }[] {
  const out = new Map<number, string[]>();
  for (const t of words(g)) {
    const y = Number(t.getAttribute('y'));
    out.set(y, [...(out.get(y) ?? []), t.textContent ?? '']);
  }
  return [...out.entries()].map(([y, w]) => ({ y, text: w.join(' ') }));
}
const num = (e: Element, a: string) => Number(e.getAttribute(a));

beforeEach(() => {
  document.head.innerHTML = `<style>${css}</style>`;
  document.body.innerHTML = '';
});

describe('the lens copy', () => {
  it('is one SVG in the lens\'s own coordinates, black, in a block that keeps 2 to 1', () => {
    const m = createMirror(measure);
    document.body.append(m.el);
    const svg = svgOf(m.el);
    expect(svg.getAttribute('viewBox')).toBe('0 0 576 288');
    expect(m.el.classList.contains('fm')).toBe(true);
    expect(css).toMatch(/\.fm\s*\{[^}]*aspect-ratio:\s*2\s*\/\s*1/);
    expect(css).toMatch(/\.fm\s*\{[^}]*background:\s*#000/);
    expect(css).toMatch(/image-rendering:\s*pixelated/);
    expect(m.el.querySelectorAll('[data-id]')).toHaveLength(0);
  });

  it('sets a text box\'s lines 27 px apart from its top, each word at the place and width the lens measures', () => {
    const m = createMirror(measure);
    m.page(page([text({ id: 3, x: 8, y: 44, w: 560, h: 111, text: 'Hi there\n  two', level: 4 })]));
    const g = boxOf(m.el, 3)!;
    expect(lines(g)).toEqual([{ y: 44 + 22, text: 'Hi there' }, { y: 44 + 27 + 22, text: 'two' }]);
    const [hi, there, two] = words(g);
    expect([num(hi, 'x'), num(hi, 'textLength')]).toEqual([8, 16 - 2]);   // its ink ends where the lens's does, 2 px inside the advance
    expect([num(there, 'x'), num(there, 'textLength')]).toEqual([8 + 24, 40 - 2]);
    expect([num(two, 'x'), num(two, 'textLength')]).toEqual([8 + 16, 24 - 2]);   // the two leading spaces are room, not ink
    for (const w of words(g)) expect(w.getAttribute('lengthAdjust')).toBe('spacingAndGlyphs');
    expect(hi.getAttribute('fill')).toBe(LEVEL_GREEN[4]);
  });

  it('keeps every space a line holds, so a label pushed right with spaces ends where the lens ends it', () => {
    const m = createMirror(measure);
    m.page(page([text({ id: 7, x: 8, y: 258, w: 360, h: 30, text: 'tap: send  ·  swipe: drop it', level: 1 })]));
    const g = boxOf(m.el, 7)!;
    const xs = words(g).map((w) => [w.textContent, num(w, 'x')]);
    expect(xs).toEqual([['tap:', 8], ['send', 8 + 40], ['·', 8 + 8 * 11], ['swipe:', 8 + 8 * 14], ['drop', 8 + 8 * 21], ['it', 8 + 8 * 26]]);
    expect(words(g)[0].getAttribute('fill')).toBe(LEVEL_GREEN[1]);
  });

  it('breaks a line wider than the box at a space, and a word wider than a line at a letter', () => {
    const m = createMirror(measure);
    // inner width 80: ten characters
    m.page(page([
      text({ id: 1, w: 80, h: 200, text: 'aaa bbb ccc ddd' }),
      text({ id: 2, y: 100, w: 80, h: 200, text: 'abcdefghijklm no' }),
    ]));
    expect(lines(boxOf(m.el, 1)!).map((l) => l.text)).toEqual(['aaa bbb', 'ccc ddd']);
    expect(lines(boxOf(m.el, 2)!).map((l) => l.text)).toEqual(['abcdefghij', 'klm no']);
  });

  it('shows less rather than a line cut in half: a row that does not fit the box whole is left out', () => {
    const m = createMirror(measure);
    m.page(page([text({ id: 1, w: 200, h: 64, text: 'one\ntwo\nthree', border: { width: 1, color: 6, radius: 6, padding: 4 } })]));
    expect(lines(boxOf(m.el, 1)!).map((l) => l.text)).toEqual(['one', 'two']);
  });

  it('lays a bordered box out inside its border and padding, and draws the border in its grey lit green', () => {
    const m = createMirror(measure);
    m.page(page([text({ id: 12, x: 315, y: 146, w: 253, h: 64, text: '  Say it out loud.\n  Now.', level: 4, border: { width: 1, color: 6, radius: 6, padding: 4 } })]));
    const g = boxOf(m.el, 12)!;
    const rect = g.querySelector('rect')!;
    expect([num(rect, 'x'), num(rect, 'y'), num(rect, 'width'), num(rect, 'height')]).toEqual([315.5, 146.5, 252, 63]);
    expect(num(rect, 'rx')).toBe(5.5);
    expect(rect.getAttribute('stroke')).toBe(GREY_GREEN[6]);
    expect(num(rect, 'stroke-width')).toBe(1);
    expect(rect.getAttribute('fill')).toBe('none');
    expect(lines(g)[0].y).toBe(146 + 5 + 22);
    expect(num(words(g)[0], 'x')).toBe(315 + 5 + 16);
  });

  it('draws no border of width 0 or of colour 0, and a box with no border sets its text from its corner', () => {
    const m = createMirror(measure);
    m.page(page([
      text({ id: 1, text: 'a', border: { width: 0, color: 15, radius: 0, padding: 0 } }),
      text({ id: 2, h: 40, text: 'b', border: { width: 2, color: 0, radius: 0, padding: 0 } }),
    ]));
    expect(boxOf(m.el, 1)!.querySelector('rect')).toBeNull();
    expect(boxOf(m.el, 2)!.querySelector('rect')).toBeNull();
    expect(lines(boxOf(m.el, 2)!)[0].y).toBe(2 + 22);   // the invisible border still takes its room
  });

  it('does not draw a text at level 0, nor an empty one, but keeps its border', () => {
    const m = createMirror(measure);
    m.page(page([
      text({ id: 1, text: 'hidden', level: 0, border: { width: 1, color: 15, radius: 6, padding: 4 } }),
      text({ id: 2, text: ' ' }),
    ]));
    expect(words(boxOf(m.el, 1)!)).toHaveLength(0);
    expect(boxOf(m.el, 1)!.querySelector('rect')).not.toBeNull();
    expect(words(boxOf(m.el, 2)!)).toHaveLength(0);
  });

  it('stacks the boxes by z, and a picture under a text of the same z', () => {
    const m = createMirror(measure);
    m.page(page(
      [text({ id: 1, z: 5, text: 'top' }), text({ id: 3, z: 1, text: 'low' })],
      [{ id: 20, name: 'fidget', x: 376, y: 218, w: 192, h: 64, z: 1 }, { id: 21, name: 'mark', x: 8, y: 9, w: 20, h: 20, z: 0 }],
    ));
    const ids = [...m.el.querySelectorAll('[data-id]')].map((e) => Number(e.getAttribute('data-id')));
    expect(ids).toEqual([21, 20, 3, 1]);
  });

  it('a text write changes that box\'s words and level, and nothing else', () => {
    const m = createMirror(measure);
    m.page(page([text({ id: 1, text: 'one' }), text({ id: 2, y: 40, text: 'two', level: 2 })]));
    m.text(1, 'uno', 3);
    expect(lines(boxOf(m.el, 1)!).map((l) => l.text)).toEqual(['uno']);
    expect(words(boxOf(m.el, 1)!)[0].getAttribute('fill')).toBe(LEVEL_GREEN[3]);
    expect(lines(boxOf(m.el, 2)!).map((l) => l.text)).toEqual(['two']);
    m.text(1, 'quiet', 0);
    expect(words(boxOf(m.el, 1)!)).toHaveLength(0);
    m.text(99, 'nowhere', 4);   // a box the page does not have: the glasses ignore it, and so does the copy
    expect(m.el.querySelector('[data-id="99"]')).toBeNull();
  });

  it('a picture is empty on a new page, and a write puts the PNG at its box\'s corner, at its own size, hard pixels lit green', () => {
    const m = createMirror(measure);
    const box = { id: 20, name: 'fidget', x: 376, y: 218, w: 192, h: 64, z: 0 };
    m.page(page([], [box]));
    const g = boxOf(m.el, 20)!;
    expect(g.querySelector('image')).toBeNull();
    m.picture(20, png(192, 64));
    const frame = g.querySelector('svg')!;
    expect([num(frame, 'x'), num(frame, 'y'), num(frame, 'width'), num(frame, 'height')]).toEqual([376, 218, 192, 64]);
    const image = g.querySelector('image')!;
    expect([num(image, 'width'), num(image, 'height')]).toEqual([192, 64]);
    expect(image.getAttribute('href')).toMatch(/^data:image\/png;base64,iVBORw0KGgo/);
    expect(image.getAttribute('filter')).toMatch(/^url\(#fm-green-\d+\)$/);
    const filter = m.el.querySelector(image.getAttribute('filter')!.slice(4, -1))!;
    expect(filter.getAttribute('color-interpolation-filters')).toBe('sRGB');
    // One entry for every 8-bit grey, each lit as the step nearest it: the yard's darkest greys, 17 and 34, light up as
    // the simulator shows them (green 96 and 131), however the browser rounds a grey to its entry.
    const table = filter.querySelector('feFuncG')!.getAttribute('tableValues')!.split(' ').map(Number);
    expect(table).toHaveLength(256);
    const green = (grey: number) => Math.round(table[grey] * 255);
    expect([0, 16, 17, 18, 33, 34, 35, 51, 85, 255].map(green)).toEqual([0, 96, 96, 96, 131, 131, 131, 157, 197, 255]);

    m.picture(20, png(100, 30));   // a smaller picture: its own size, from the corner
    expect([num(g.querySelector('image')!, 'width'), num(g.querySelector('image')!, 'height')]).toEqual([100, 30]);

    m.page(page([], [box]));
    expect(boxOf(m.el, 20)!.querySelector('image')).toBeNull();
    m.picture(42, png(10, 10));
    expect(m.el.querySelectorAll('image')).toHaveLength(0);
  });

  it('a new page lays every box out anew, every text as given', () => {
    const m = createMirror(measure);
    m.page(page([text({ id: 1, text: 'old' }), text({ id: 2, text: 'gone' })]));
    m.text(1, 'written', 4);
    m.page(page([text({ id: 1, x: 100, y: 100, text: 'new' })]));
    expect(boxOf(m.el, 2)).toBeNull();
    expect(lines(boxOf(m.el, 1)!)).toEqual([{ y: 122, text: 'new' }]);
    expect(num(words(boxOf(m.el, 1)!)[0], 'x')).toBe(100);
  });

  it('a page passed in is never changed, and later changes to it do not reach the copy', () => {
    const m = createMirror(measure);
    const p = page([text({ id: 1, text: 'mine' })]);
    const before = JSON.stringify(p);
    m.page(p);
    m.text(1, 'changed', 2);
    expect(JSON.stringify(p)).toBe(before);
    p.texts[0].x = 300;
    m.text(1, 'again', 4);
    expect(num(words(boxOf(m.el, 1)!)[0], 'x')).toBe(0);
  });

  it('dark() leaves nothing on it, and writes after it wait for a page', () => {
    const m = createMirror(measure);
    m.page(page([text({ id: 1, text: 'one' })], [{ id: 20, name: 'f', x: 0, y: 0, w: 10, h: 10, z: 0 }]));
    m.picture(20, png(10, 10));
    m.dark();
    expect(m.el.querySelectorAll('[data-id]')).toHaveLength(0);
    m.text(1, 'late', 4);
    expect(m.el.querySelectorAll('text')).toHaveLength(0);
    m.page(page([text({ id: 1, text: 'back' })]));
    expect(lines(boxOf(m.el, 1)!).map((l) => l.text)).toEqual(['back']);
  });

  it('two copies on one page each have their own green', () => {
    const a = createMirror(measure);
    const b = createMirror(measure);
    document.body.append(a.el, b.el);
    const ids = [...document.querySelectorAll('filter')].map((f) => f.id);
    expect(new Set(ids).size).toBe(2);
  });

  it('the greens are the simulator\'s own', () => {
    expect(LEVEL_GREEN).toEqual(['#000000', '#00b300', '#00c500', '#00e600', '#00ff00']);
    expect(GREY_GREEN.slice(0, 8)).toEqual(['#000000', '#006000', '#008300', '#009d00', '#00b300', '#00c500', '#00d600', '#00e600']);
    expect(GREY_GREEN[15]).toBe('#00ff00');
  });
});

describe('mirroring', () => {
  function fakeBridge() {
    const calls: unknown[][] = [];
    const bridge: Bridge = {
      page: vi.fn(async (p: Page) => void calls.push(['page', p])),
      text: vi.fn(async (id: number, name: string, t: string, level: Level) => void calls.push(['text', id, name, t, level])),
      picture: vi.fn(async (id: number, name: string, bytes: Uint8Array) => void calls.push(['picture', id, name, bytes])),
      mic: vi.fn(async () => true),
      get: vi.fn(async (key: string) => `v:${key}`),
      set: vi.fn(async () => undefined),
      exit: vi.fn(async () => undefined),
      onInput: vi.fn(),
      onAudio: vi.fn(),
    };
    return { bridge, calls };
  }

  it('passes every call to the bridge unchanged and returns what the bridge returns', async () => {
    const { bridge, calls } = fakeBridge();
    const m = createMirror(measure);
    const shown: string[] = [];
    const real = { page: m.page, text: m.text, picture: m.picture };
    m.page = (p) => { shown.push('page'); real.page(p); };
    m.text = (id, t, l) => { shown.push(`text ${id} ${t} ${l}`); real.text(id, t, l); };
    m.picture = (id, b) => { shown.push(`picture ${id}`); real.picture(id, b); };
    const b = mirroring(bridge, m);

    const p = page([text({ id: 1, text: 'hi' })], [{ id: 20, name: 'fidget', x: 0, y: 0, w: 10, h: 10, z: 0 }]);
    const bytes = png(10, 10);
    const results = [b.page(p), b.text(1, 'title', 'yo', 3), b.picture(20, 'fidget', bytes)];
    expect(shown).toEqual(['page', 'text 1 yo 3', 'picture 20']);   // shown as they are sent, in that order
    await Promise.all(results);
    expect(calls).toEqual([['page', p], ['text', 1, 'title', 'yo', 3], ['picture', 20, 'fidget', bytes]]);
    expect((calls[0][1])).toBe(p);
    expect((calls[2][3])).toBe(bytes);

    const pageResult = Promise.resolve();
    (bridge.page as ReturnType<typeof vi.fn>).mockReturnValueOnce(pageResult);
    expect(b.page(p)).toBe(pageResult);

    expect(await b.mic(true)).toBe(true);
    expect(bridge.mic).toHaveBeenCalledWith(true);
    expect(await b.get('k')).toBe('v:k');
    await b.set('k', 'v');
    expect(bridge.set).toHaveBeenCalledWith('k', 'v');
    await b.exit();
    expect(bridge.exit).toHaveBeenCalled();
    const onInput = () => undefined;
    const onAudio = () => undefined;
    b.onInput(onInput);
    b.onAudio(onAudio);
    expect(bridge.onInput).toHaveBeenCalledWith(onInput);
    expect(bridge.onAudio).toHaveBeenCalledWith(onAudio);
  });

  it('shows on the copy exactly what the glasses are sent', async () => {
    const { bridge } = fakeBridge();
    const m = createMirror(measure);
    const b = mirroring(bridge, m);
    await b.page(page([text({ id: 1, text: 'first' })]));
    await b.text(1, 'title', 'second', 2);
    expect(lines(boxOf(m.el, 1)!).map((l) => l.text)).toEqual(['second']);
  });
});
