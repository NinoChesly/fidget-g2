import { tourArt } from './tour-art';
import type { Art, Dim, PoseName } from './types';

// The yard: during the tour one picture, the bottom right quarter of the lens, in place of the app's
// 192 x 64 Fidget. He is drawn into it wherever he stands, so moving him is one picture write.

export const YARD = { id: 23, name: 'yard', x: 288, y: 144, w: 288, h: 144 } as const;   // the bottom right quarter of the lens; its place and size are these constants and nothing else
// lens x of the middle of his body; feet: lens y of his feet on the ground; hop: of his feet at the top of a bound; low: of a
// bound under the speech box in its corner, whose mid-air sprite then keeps its ink below the box (from y 211); draft: where
// he points at a waiting draft's hint from, right of its end (the hint ends at lens x 329, and his pointing arm reaches 44 px
// left of his middle)
export const SPOT = { home: 536, hello: 440, point: 346, draft: 384, off: 600, feet: 282, hop: 262, low: 285 } as const;
export type Sprite = 'stand' | 'bound' | 'point' | 'talk' | 'raise';
export interface YardFrame { who: PoseName | Sprite; frame: number; dim: Dim; x: number; feet: number; faces: 'text' | 'away' }
export interface Yard {
  png(frame: YardFrame | null): Promise<Uint8Array>;     // the whole yard as a 288 x 144 8-bit greyscale PNG; null is the empty yard; made once, then kept
  ready(frame: YardFrame | null): Uint8Array | null;      // the same picture only if it is already made: it never encodes
  prewarm(frames: (YardFrame | null)[]): Promise<void>;   // make them all now, away from the lane
  splash(part: 'fidget' | 'name'): Uint8Array;            // the splash's two pictures, as they are
}

/** In a sprite file, the line between columns 159 and 160 is the middle of his body (the app's corner Fidget, 192 x 64 at lens x 376, has it at 536). */
export const BODY = 160;
/** A sprite is this many rows high, and its bottom row stands on the ground: his feet are at the bottom edge. */
export const GROUND = 80;
/** Where the app's own Fidget stands, on the lens: a pose is pasted here whatever x and feet say. */
export const POSE_AT = { x: 376, y: 218, w: 192, h: 64 } as const;
/** The lens's ladder of greys a sprite steps down when it dims (and then black). */
export const LADDER = [255, 85, 34, 17] as const;

const SPRITES: readonly string[] = ['stand', 'bound', 'point', 'talk', 'raise'] satisfies Sprite[];
const isSprite = (who: string): who is Sprite => SPRITES.includes(who);

// --- PNG ---------------------------------------------------------------------------------------

export interface Grey { w: number; h: number; grey: Uint8Array }   // one byte a pixel, rows top to bottom

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc(bytes: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

function fail(why: string): never {
  throw new Error(`fidget:yard ${why}`);
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Undo one row's filter in place; `prev` is the row above, unfiltered (zeros for the first). */
function unfilter(type: number, row: Uint8Array, prev: Uint8Array, bpp: number): void {
  for (let i = 0; i < row.length; i++) {
    const a = i >= bpp ? row[i - bpp] : 0;
    const b = prev[i];
    const c = i >= bpp ? prev[i - bpp] : 0;
    switch (type) {
      case 0: break;
      case 1: row[i] = (row[i] + a) & 255; break;
      case 2: row[i] = (row[i] + b) & 255; break;
      case 3: row[i] = (row[i] + ((a + b) >> 1)) & 255; break;
      case 4: row[i] = (row[i] + paeth(a, b, c)) & 255; break;
      default: fail(`bad filter ${type}`);
    }
  }
}

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const ADAM7: [number, number, number, number][] = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];

const luma = (r: number, g: number, b: number) => Math.round(0.299 * r + 0.587 * g + 0.114 * b);

/**
 * Any PNG to one grey byte a pixel, read from its own header: bit depths 1 to 16, grey, colour,
 * palette, with alpha or tRNS (laid over black, the lens's ground), plain or interlaced.
 */
export async function decodePng(png: Uint8Array): Promise<Grey> {
  if (png.length < 33 || SIGNATURE.some((b, i) => png[i] !== b)) fail('not a PNG');
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let w = 0, h = 0, depth = 0, colour = 0, interlace = 0;
  let palette: Uint8Array | null = null, trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  for (let at = 8; at + 12 <= png.length; ) {
    const n = view.getUint32(at);
    const type = String.fromCharCode(png[at + 4], png[at + 5], png[at + 6], png[at + 7]);
    const data = png.subarray(at + 8, at + 8 + n);
    if (type === 'IHDR') {
      w = view.getUint32(at + 8);
      h = view.getUint32(at + 12);
      [depth, colour] = [png[at + 16], png[at + 17]];
      interlace = png[at + 20];
    } else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    at += 12 + n;
  }
  const channels = CHANNELS[colour];
  if (!w || !h || channels === undefined || ![1, 2, 4, 8, 16].includes(depth) || idat.length === 0) fail('unreadable header');
  if (colour === 3 && !palette) fail('no palette');
  const joined = new Uint8Array(idat.reduce((n, d) => n + d.length, 0));
  idat.reduce((at, d) => (joined.set(d, at), at + d.length), 0);
  const raw = await through(joined, new DecompressionStream('deflate'));

  const bits = channels * depth;
  const bpp = Math.max(1, bits >> 3);
  const max = 2 ** depth - 1;
  const out = new Uint8Array(w * h);
  const key = trns && colour !== 3 ? Array.from({ length: trns.length >> 1 }, (_, i) => (trns[2 * i] << 8) | trns[2 * i + 1]) : null;

  // One sample of a row: the 8-bit value, or the raw value for a palette index or a colour key.
  const sample = (row: Uint8Array, x: number, ch: number): number => {
    if (depth === 8) return row[x * channels + ch];
    if (depth === 16) return (row[2 * (x * channels + ch)] << 8) | row[2 * (x * channels + ch) + 1];
    const bit = (x * channels + ch) * depth;
    return (row[bit >> 3] >> (8 - depth - (bit & 7))) & max;
  };
  const to8 = (v: number) => (depth === 16 ? Math.round(v / 257) : depth === 8 ? v : Math.round((v * 255) / max));

  const pixel = (row: Uint8Array, x: number): number => {
    if (colour === 3) {
      const i = sample(row, x, 0);
      const p = palette!;
      const g = luma(p[3 * i] ?? 0, p[3 * i + 1] ?? 0, p[3 * i + 2] ?? 0);
      const alpha = trns && i < trns.length ? trns[i] : 255;
      return Math.round((g * alpha) / 255);
    }
    const s = Array.from({ length: channels }, (_, ch) => sample(row, x, ch));
    if (key && (channels === 1 ? s[0] === key[0] : s[0] === key[0] && s[1] === key[1] && s[2] === key[2])) return 0;
    const g = channels >= 3 ? luma(to8(s[0]), to8(s[1]), to8(s[2])) : to8(s[0]);
    const alpha = colour === 4 ? to8(s[1]) : colour === 6 ? to8(s[3]) : 255;
    return alpha === 255 ? g : Math.round((g * alpha) / 255);
  };

  let at = 0;
  const passes: [number, number, number, number][] = interlace === 1 ? ADAM7 : [[0, 0, 1, 1]];
  for (const [x0, y0, dx, dy] of passes) {
    const pw = Math.ceil((w - x0) / dx), ph = Math.ceil((h - y0) / dy);
    if (pw <= 0 || ph <= 0) continue;
    const stride = Math.ceil((pw * bits) / 8);
    let prev = new Uint8Array(stride);
    for (let py = 0; py < ph; py++) {
      if (at + 1 + stride > raw.length) fail('short image data');
      const row = raw.slice(at + 1, at + 1 + stride);
      unfilter(raw[at], row, prev, bpp);
      at += 1 + stride;
      for (let px = 0; px < pw; px++) out[(y0 + py * dy) * w + x0 + px * dx] = pixel(row, px);
      prev = row;
    }
  }
  return { w, h, grey: out };
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc(out, 4, 8 + data.length));
  return out;
}

/** Filter every row: one filter for all of them (0 to 4), or 5 for the best of the five a row (the least sum of signed bytes). */
function filtered(w: number, h: number, pixels: Uint8Array, choice: number): Uint8Array {
  const out = new Uint8Array(h * (w + 1));
  const zero = new Uint8Array(w);
  const trial = new Uint8Array(w);
  for (let y = 0; y < h; y++) {
    const row = pixels.subarray(y * w, y * w + w);
    const prev = y > 0 ? pixels.subarray((y - 1) * w, y * w) : zero;
    const run = (type: number, into: Uint8Array) => {
      for (let i = 0; i < w; i++) {
        const a = i > 0 ? row[i - 1] : 0, b = prev[i], c = i > 0 ? prev[i - 1] : 0;
        const p = type === 0 ? 0 : type === 1 ? a : type === 2 ? b : type === 3 ? (a + b) >> 1 : paeth(a, b, c);
        into[i] = (row[i] - p) & 255;
      }
    };
    let type = choice;
    if (choice === 5) {
      let best = Infinity;
      for (let t = 0; t < 5; t++) {
        run(t, trial);
        let sum = 0;
        for (const v of trial) sum += v < 128 ? v : 256 - v;
        if (sum < best) [best, type] = [sum, t];
      }
    }
    out[y * (w + 1)] = type;
    run(type, out.subarray(y * (w + 1) + 1, (y + 1) * (w + 1)));
  }
  return out;
}

/** An 8-bit greyscale PNG with one IDAT; every way of filtering the rows is tried and the smallest kept. */
export async function encodeGrey(w: number, h: number, pixels: Uint8Array): Promise<Uint8Array> {
  if (pixels.length !== w * h) fail(`expected ${w * h} pixels, got ${pixels.length}`);
  const tries = await Promise.all([0, 1, 2, 3, 4, 5].map((c) => through(filtered(w, h, pixels, c), new CompressionStream('deflate'))));
  const idat = tries.reduce((best, t) => (t.length < best.length ? t : best));
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, w);
  view.setUint32(4, h);
  ihdr.set([8, 0, 0, 0, 0], 8);
  const parts = [Uint8Array.from(SIGNATURE), chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((at, p) => (out.set(p, at), at + p.length), 0);
  return out;
}

// --- The yard ----------------------------------------------------------------------------------

/** One grey stepped `dim` rungs down the ladder: from the lowest rung at or above it, then black past the last. */
function stepDown(v: number, dim: Dim): number {
  if (dim === 0 || v === 0) return v;
  let rung = 0;
  while (rung + 1 < LADDER.length && LADDER[rung + 1] >= v) rung++;
  return LADDER[rung + dim] ?? 0;
}

function wrap(frame: number, n: number): number {
  return ((Math.trunc(frame) % n) + n) % n;
}

/** The cache's name of a frame: a pose is only its pose, frame and dim; a sprite is everything. */
function keyOf(art: Art, f: YardFrame | null): string {
  if (f === null) return 'empty';
  if (isSprite(f.who)) return `${f.who} ${wrap(f.frame, tourArt.frames(f.who))} ${f.dim} ${f.x} ${f.feet} ${f.faces}`;
  return `${f.who} ${wrap(f.frame, art.frames(f.who))} ${f.dim}`;
}

const decoded = new WeakMap<Uint8Array, Promise<Grey>>();
function read(png: Uint8Array): Promise<Grey> {
  let got = decoded.get(png);
  if (!got) decoded.set(png, (got = decodePng(png)));
  return got;
}

/**
 * The yard's pixels for a frame, 288 x 144, one byte a pixel, black where he is not.
 * A pose is pasted whole where the app's own Fidget stands; a sprite by the middle of his body
 * and his feet, mirrored about that middle when he faces away, over the twig when at home, cut at the edges.
 */
export async function composeYard(art: Art, f: YardFrame | null): Promise<Uint8Array> {
  const out = new Uint8Array(YARD.w * YARD.h);
  if (f === null) return out;
  const put = (x: number, y: number, v: number) => {
    const X = x - YARD.x, Y = y - YARD.y;
    if (X >= 0 && X < YARD.w && Y >= 0 && Y < YARD.h) out[Y * YARD.w + X] = v;
  };
  if (!isSprite(f.who)) {
    const pose = await read(art.pose(f.who, f.frame, f.dim));
    for (let r = 0; r < pose.h; r++) for (let c = 0; c < pose.w; c++) put(POSE_AT.x + c, POSE_AT.y + r, pose.grey[r * pose.w + c]);
    return out;
  }
  const sprite = await read(tourArt.sprite(f.who, f.frame));
  if (f.x === SPOT.home) {
    const twig = await read(tourArt.twig());
    const left = SPOT.home - BODY, top = SPOT.feet - twig.h;
    for (let r = 0; r < twig.h; r++) for (let c = 0; c < twig.w; c++) {
      const v = twig.grey[r * twig.w + c];
      if (v) put(left + c, top + r, stepDown(v, f.dim));
    }
  }
  const top = f.feet - sprite.h;
  for (let r = 0; r < sprite.h; r++) {
    for (let c = 0; c < sprite.w; c++) {
      const v = sprite.grey[r * sprite.w + c];
      if (!v) continue;
      const x = f.faces === 'away' ? f.x + BODY - 1 - c : f.x - BODY + c;
      put(x, top + r, stepDown(v, f.dim));
    }
  }
  return out;
}

export function createYard(art: Art): Yard {
  const made = new Map<string, Uint8Array>();
  const making = new Map<string, Promise<Uint8Array>>();

  const png = (f: YardFrame | null): Promise<Uint8Array> => {
    const key = keyOf(art, f);
    const done = made.get(key);
    if (done) return Promise.resolve(done);
    let job = making.get(key);
    if (!job) {
      job = composeYard(art, f)
        .then((pixels) => encodeGrey(YARD.w, YARD.h, pixels))
        .then((bytes) => (made.set(key, bytes), bytes))
        .finally(() => making.delete(key));
      making.set(key, job);
    }
    return job;
  };

  return {
    png,
    ready: (f) => made.get(keyOf(art, f)) ?? null,
    prewarm: async (frames) => {
      for (const f of frames) await png(f);   // one at a time: the phone's web view stays free for the lane
    },
    splash: (part) => tourArt.splash(part),
  };
}

// --- The tour's frames, by name, step by step --------------------------------------------------

const s = (who: Sprite, frame: number, x: number, more: { feet?: number; faces?: 'text' | 'away'; dim?: Dim } = {}): YardFrame =>
  ({ who, frame, dim: more.dim ?? 0, x, feet: more.feet ?? SPOT.feet, faces: more.faces ?? 'text' });
const p = (who: PoseName, frame: number, dim: Dim = 0): YardFrame => ({ who, frame, dim, x: SPOT.home, feet: SPOT.feet, faces: 'text' });
const away = { faces: 'away' } as const;
const up = { feet: SPOT.hop } as const;
const low = { feet: SPOT.low } as const;

/** Every frame of the tour's steps, in the order each step shows them. */
export const TOUR_FRAMES = {
  /** G1, and G8's Fidget at home: idle, a blink. */
  idle: [p('idle', 0), p('idle', 1), p('idle', 2)],
  /** G1's 300 ms fade before G2. */
  idleFade: [p('idle', 0, 2)],
  /** G2: he bounds in from the right edge to the hello spot, 170 ms a frame. */
  helloIn: [s('bound', 1, SPOT.off, up), s('bound', 2, 540), s('bound', 0, 540), s('bound', 1, 500, up), s('bound', 2, SPOT.hello)],
  /** G2 and G3: talking at the hello spot, alternate them (six frames, 260 ms each); between lines he rests on the first,
   * which is the same picture as standing there (talk-0 and stand-0 are one file). */
  helloTalk: [s('talk', 0, SPOT.hello), s('talk', 1, SPOT.hello)],
  /** G3: he bounds off to the right; the last is the empty yard (a bound wholly past the edge would only repeat it). */
  leave: [s('bound', 0, SPOT.hello, away), s('bound', 1, 540, { ...away, ...up }), null],
  /** G3, at 6 s on the dark lens: he peeks in at the right edge. */
  peek: [s('stand', 0, 566, { dim: 1 })],
  /** G4: he lands home with a nut. */
  woke: [p('catch', 2), p('idle', 0)],
  /** G5, G9 and G12's prompt: he hears (0, 1, 2, then 1 held). */
  hears: [p('hears', 0), p('hears', 1), p('hears', 2)],
  /** G6, G8b (while the draft is typed) and G11: he reads. */
  read: [p('read', 0), p('read', 1)],
  /** G10: from home to the point spot, about 1 s. */
  hopOut: [s('bound', 0, 536), s('bound', 1, 488, low), s('bound', 2, 441), s('bound', 0, 441), s('bound', 1, 393, low), s('bound', 2, SPOT.point)],
  /** G10: he points at the hint line (three passes, then point-0 held). */
  point: [s('point', 0, SPOT.point), s('point', 1, SPOT.point)],
  /** G11: back home, facing away until he lands. */
  hopHome: [s('bound', 0, SPOT.point, away), s('bound', 1, 393, { ...away, ...low }), s('bound', 2, 441, away), s('bound', 0, 441, away), s('bound', 1, 488, { ...away, ...low }), s('bound', 2, 536, away)],
  /** G6 and G8b: from home to the draft spot, right of the end of the draft's long hint, about 1 s. */
  hopOutDraft: [s('bound', 0, 536), s('bound', 1, 498, low), s('bound', 2, 460), s('bound', 0, 460), s('bound', 1, 422, low), s('bound', 2, SPOT.draft)],
  /** G6 and G8b: he points at the draft's hint line from there (three passes, then point-0 held). */
  pointDraft: [s('point', 0, SPOT.draft), s('point', 1, SPOT.draft)],
  /** G6 and G8b (during the window): back home from there, facing away until he lands. */
  hopHomeDraft: [s('bound', 0, SPOT.draft, away), s('bound', 1, 422, { ...away, ...low }), s('bound', 2, 460, away), s('bound', 0, 460, away), s('bound', 1, 498, { ...away, ...low }), s('bound', 2, 536, away)],
  /** G4b: the reading was not heard. */
  lost: [p('lost', 0), p('lost', 1)],
  /** G7: the message went. */
  sent: [p('done', 1), p('done', 2)],
  /** G12: the whisper, frames 0 then 1, once. */
  idea: [p('idea', 0), p('idea', 1)],
  /** G13: at home he holds the Chesly mark out, then lifts it (three passes, then held up). */
  raise: [s('raise', 0, SPOT.home), s('raise', 1, SPOT.home)],
  /** G14: he waves, three passes. */
  bye: [p('wave', 0), p('wave', 1)],
  /** G14 at 3 s: he dims away, then the lens goes dark. */
  byeFade: [p('wave', 0, 1), p('wave', 0, 2), p('wave', 0, 3)],
  /** The empty yard. */
  empty: [null],
} as const satisfies Record<string, readonly (YardFrame | null)[]>;
