// A copy of the lens for the phone: fed exactly what the glasses are sent, drawn as one SVG in the lens's own pixels.

import './mirror.css';
import type { Measure } from './renderer';
import type { Border, Bridge, Level, Page, PictureBox, TextBox } from './types';

export interface Mirror {
  el: HTMLElement;                                      // a block that keeps the lens's 2 to 1 shape at any width it is given
  page(page: Page): void;                               // as bridge.page: the boxes are laid out anew, every text as given, every picture empty
  text(id: number, text: string, level: Level): void;   // as bridge.text
  picture(id: number, png: Uint8Array): void;           // as bridge.picture
  dark(): void;                                         // nothing on it
}

const SVG = 'http://www.w3.org/2000/svg';
const LENS = { w: 576, h: 288 };
const LINE = 27;       // every line on the lens is 27 px tall
const BASELINE = 22;   // from a line's top: capitals stand on rows 6 to 21, so the baseline is at 22
// The lens's glyphs stand about 3 px inside their advance (a word's ink ends 3 px before the next space), the phone
// face's about 1: each word is set 2 px short of its advance, so its ink ends where the lens's does and words never touch.
const INSIDE = 2;
// The lens's measure gives some spaces less than their 5 px (2 less after an r, 1 less after a t or before an f), where its
// own glyphs leave room beside them. The phone face's letters fill their width, so there two words would read as one: a
// word is set shorter by what its ink would stand closer than this to the next word. No word moves.
const GAP = 6;

/** The simulator's green for each of the sixteen grey steps (a 4-bit grey, or a border's colour): 96 * step ^ 0.448, at most 255. */
const STEPS = [0, 96, 131, 157, 179, 197, 214, 230, 244, 255, 255, 255, 255, 255, 255, 255];
const hex = (g: number): string => `#00${g.toString(16).padStart(2, '0')}00`;

/** A border's colour, 0 to 15, as the lens lights it. */
export const GREY_GREEN: readonly string[] = STEPS.map(hex);
/** A text's level, 0 to 4, as the lens lights it: the grey steps 0, 4, 5, 7 and 15. */
export const LEVEL_GREEN: readonly string[] = [0, 179, 197, 230, 255].map(hex);

let made = 0;

function node<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** A PNG's own width and height from its IHDR, or null when the bytes are not a PNG. */
function pngSize(png: Uint8Array): { w: number; h: number } | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.length < 24 || signature.some((b, i) => png[i] !== b)) return null;
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { w: view.getUint32(16), h: view.getUint32(20) };
}

function base64(bytes: Uint8Array): string {
  let raw = '';
  for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(raw);
}

/**
 * A text box's lines as the lens sets them: its own line breaks first, then a line wider than the box breaks at the
 * last space that lets it fit (the spaces at the break are dropped), and a word wider than a whole line breaks at a letter.
 */
function linesOf(measure: Measure, text: string, width: number): string[] {
  const out: string[] = [];
  // a line too wide for the box (one long word) gives up whole lines at a letter; what is left goes on
  const settle = (line: string): string => {
    let rest = line;
    while (measure.width(rest) > width) {
      const letters = Array.from(rest);
      let n = letters.length - 1;
      while (n > 1 && measure.width(letters.slice(0, n).join('')) > width) n--;
      out.push(letters.slice(0, n).join(''));
      rest = letters.slice(n).join('').trimStart();
      if (rest === '') break;
    }
    return rest;
  };
  for (const paragraph of text.split('\n')) {
    let line = '';
    let ink = false;
    for (const m of paragraph.matchAll(/(\s*)(\S+)/gu)) {
      const next = line + m[1] + m[2];
      if (ink && m[1] !== '' && measure.width(next) > width) {
        out.push(line);
        line = settle(m[2]);
      } else {
        line = settle(next);
      }
      ink = line.trim() !== '';
    }
    out.push(line);
  }
  return out;
}

const ROOM = (border: Border | undefined): number => (border?.width ?? 0) + (border?.padding ?? 0);

interface TextOn { kind: 'text'; box: TextBox; text: string; level: Level; g: SVGGElement }
interface PictureOn { kind: 'picture'; box: PictureBox; g: SVGGElement }

export function createMirror(measure: Measure): Mirror {
  const id = `fm-green-${++made}`;
  const el = document.createElement('div');
  el.className = 'fm';
  const svg = node('svg', { viewBox: `0 0 ${LENS.w} ${LENS.h}`, preserveAspectRatio: 'xMidYMid meet', 'aria-hidden': 'true', focusable: 'false' });
  // A picture's greys, lit as the lens lights them: the grey into the green channel, then each grey to the green of the
  // 4-bit step nearest it. The table has an entry for every 8-bit grey, so a grey that sits exactly on a step (17, 34)
  // never falls into the step below it however the browser rounds C * n.
  const filter = node('filter', { id, x: 0, y: 0, width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' });
  filter.append(
    node('feColorMatrix', { type: 'matrix', values: '0 0 0 0 0  1 0 0 0 0  0 0 0 0 0  0 0 0 1 0' }),
    (() => {
      const transfer = node('feComponentTransfer');
      const table = Array.from({ length: 256 }, (_, grey) => +(STEPS[Math.round(grey / 17)] / 255).toFixed(4));
      transfer.append(node('feFuncG', { type: 'discrete', tableValues: table.join(' ') }));
      return transfer;
    })(),
  );
  const defs = node('defs');
  defs.append(filter);
  const layer = node('g', { class: 'fm-boxes' });
  svg.append(defs, layer);
  el.append(svg);

  let boxes = new Map<number, TextOn | PictureOn>();

  function drawText(on: TextOn): void {
    const { box, g } = on;
    g.replaceChildren();
    const border = box.border;
    if (border !== undefined && border.width > 0 && border.color > 0) {
      const half = border.width / 2;
      g.append(node('rect', {
        x: box.x + half, y: box.y + half, width: Math.max(0, box.w - border.width), height: Math.max(0, box.h - border.width),
        rx: Math.max(0, border.radius - half), fill: 'none', stroke: GREY_GREEN[Math.min(15, border.color)], 'stroke-width': border.width,
      }));
    }
    if (on.level === 0 || on.text.trim() === '') return;
    const room = ROOM(border);
    const x = box.x + room;
    const top = box.y + room;
    const width = box.w - 2 * room;
    const rows = Math.floor((box.h - 2 * room) / LINE);   // only rows that fit whole: less, never half a line
    const fill = LEVEL_GREEN[on.level];
    linesOf(measure, on.text, width).slice(0, rows).forEach((line, row) => {
      const words = [...line.matchAll(/\S+/gu)].map((m) => ({ text: m[0], at: x + measure.width(line.slice(0, m.index)), length: measure.width(m[0]) - INSIDE }));
      words.forEach(({ text, at, length: whole }, i) => {
        if (whole <= 0) return;
        const room = i + 1 < words.length ? words[i + 1].at - at - GAP : whole;
        const length = room > 0 ? Math.min(whole, room) : whole;
        const word = node('text', { x: at, y: top + row * LINE + BASELINE, textLength: length, lengthAdjust: 'spacingAndGlyphs', fill });
        word.textContent = text;
        g.append(word);
      });
    });
  }

  return {
    el,

    page(page) {
      boxes = new Map();
      const all: (TextOn | PictureOn)[] = [
        ...page.pictures.map((box): PictureOn => ({ kind: 'picture', box: { ...box }, g: node('g') })),
        ...page.texts.map((box): TextOn => ({ kind: 'text', box: { ...box, ...(box.border ? { border: { ...box.border } } : {}) }, text: box.text, level: box.level, g: node('g') })),
      ];
      // by z; on the same z a picture lies under a text, so words always win
      const stacked = all.map((on, i) => ({ on, i })).sort((a, b) => a.on.box.z - b.on.box.z || a.i - b.i).map(({ on }) => on);
      for (const on of stacked) {
        on.g.setAttribute('data-id', String(on.box.id));
        on.g.setAttribute('class', on.kind === 'text' ? 'fm-text' : 'fm-picture');
        boxes.set(on.box.id, on);
        if (on.kind === 'text') drawText(on);
      }
      layer.replaceChildren(...stacked.map((on) => on.g));
    },

    text(boxId, text, level) {
      const on = boxes.get(boxId);
      if (on?.kind !== 'text') return;
      on.text = text;
      on.level = level;
      drawText(on);
    },

    picture(boxId, png) {
      const on = boxes.get(boxId);
      if (on?.kind !== 'picture') return;
      const { box } = on;
      const size = pngSize(png) ?? { w: box.w, h: box.h };
      // the box clips the picture, which stands at its own size from the box's corner
      const frame = node('svg', { x: box.x, y: box.y, width: box.w, height: box.h, overflow: 'hidden' });
      frame.append(node('image', { width: size.w, height: size.h, href: `data:image/png;base64,${base64(png)}`, filter: `url(#${id})`, preserveAspectRatio: 'none' }));
      on.g.replaceChildren(frame);
    },

    dark() {
      boxes = new Map();
      layer.replaceChildren();
    },
  };
}

/** The same bridge, with every page, text and picture write also shown on the mirror, in the order they are sent. */
export function mirroring(bridge: Bridge, mirror: Mirror): Bridge {
  return {
    page(page) {
      mirror.page(page);
      return bridge.page(page);
    },
    text(id, name, text, level) {
      mirror.text(id, text, level);
      return bridge.text(id, name, text, level);
    },
    picture(id, name, png) {
      mirror.picture(id, png);
      return bridge.picture(id, name, png);
    },
    mic: (on) => bridge.mic(on),
    get: (key) => bridge.get(key),
    set: (key, value) => bridge.set(key, value),
    exit: () => bridge.exit(),
    onInput: (fn) => bridge.onInput(fn),
    onAudio: (fn) => bridge.onAudio(fn),
  };
}
