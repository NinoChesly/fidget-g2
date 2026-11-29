import { crc32, deflateSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { art } from '../src/art';
import { tourArt } from '../src/tour-art';
import type { Dim } from '../src/types';
import {
  BODY,
  GROUND,
  SPOT,
  TOUR_FRAMES,
  YARD,
  composeYard,
  createYard,
  decodePng,
  encodeGrey,
  type YardFrame,
} from '../src/yard';

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const LADDER = [255, 85, 34, 17, 0];

interface Chunk { type: string; data: Uint8Array; crc: number }

function chunks(png: Uint8Array): Chunk[] {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const out: Chunk[] = [];
  for (let at = 8; at < png.length; ) {
    const n = view.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    out.push({ type, data: png.subarray(at + 8, at + 8 + n), crc: view.getUint32(at + 8 + n) });
    at += 12 + n;
  }
  return out;
}

/** A PNG of any kind, written by the test with Node's own zlib, every row unfiltered. */
function makePng(w: number, h: number, depth: number, colour: number, rows: Uint8Array[], extra: [string, Uint8Array][] = [], interlace = 0): Uint8Array {
  const chunk = (type: string, data: Uint8Array) => {
    const head = new Uint8Array(8);
    new DataView(head.buffer).setUint32(0, data.length);
    head.set([...type].map((c) => c.charCodeAt(0)), 4);
    const crc = new Uint8Array(4);
    new DataView(crc.buffer).setUint32(0, crc32(Buffer.concat([head.subarray(4), data])));
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, w);
  v.setUint32(4, h);
  ihdr.set([depth, colour, 0, 0, interlace], 8);
  const raw = Buffer.concat(rows.map((r) => Buffer.concat([Buffer.from([0]), r])));
  return new Uint8Array(Buffer.concat([
    Buffer.from(SIGNATURE),
    chunk('IHDR', ihdr),
    ...extra.map(([t, d]) => chunk(t, d)),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', new Uint8Array(0)),
  ]));
}

/** Pack samples of `depth` bits into a row, high bits first. */
function pack(samples: number[], depth: number): Uint8Array {
  if (depth === 8) return Uint8Array.from(samples);
  if (depth === 16) return Uint8Array.from(samples.flatMap((s) => [s >> 8, s & 255]));
  const out = new Uint8Array(Math.ceil((samples.length * depth) / 8));
  samples.forEach((s, i) => {
    const bit = i * depth;
    out[bit >> 3] |= s << (8 - depth - (bit & 7));
  });
  return out;
}

async function grey(png: Uint8Array) {
  return decodePng(png);
}

/** A sprite file's pixels, 192 x 80. */
async function sprite(name: 'stand' | 'bound' | 'point' | 'talk' | 'raise', frame: number) {
  const d = await grey(tourArt.sprite(name, frame));
  expect([d.w, d.h]).toEqual([192, 80]);
  return d.grey;
}

const at = (pixels: Uint8Array, x: number, y: number) => pixels[(y - YARD.y) * YARD.w + (x - YARD.x)];   // by lens x, y

function stepDown(v: number, dim: number): number {
  if (dim === 0 || v === 0) return v;
  let rung = LADDER.length - 1;
  while (rung > 0 && LADDER[rung - 1] < v) rung--;
  if (LADDER[rung] < v) rung--;
  return LADDER[Math.min(rung + dim, LADDER.length - 1)];
}

const frame = (f: Partial<YardFrame> & Pick<YardFrame, 'who'>): YardFrame => ({ frame: 0, dim: 0, x: SPOT.home, feet: SPOT.feet, faces: 'text', ...f });

afterEach(() => vi.unstubAllGlobals());

describe('the PNG codec', () => {
  it('encodes an 8-bit greyscale PNG with one IDAT and right CRCs, and reads it back', async () => {
    const pixels = new Uint8Array(YARD.w * YARD.h);
    for (let i = 0; i < pixels.length; i++) pixels[i] = (i * 37) % 7 === 0 ? 255 : (i % 5) * 17;
    const png = await encodeGrey(YARD.w, YARD.h, pixels);
    expect([...png.subarray(0, 8)]).toEqual(SIGNATURE);
    const list = chunks(png);
    expect(list.map((c) => c.type)).toEqual(['IHDR', 'IDAT', 'IEND']);
    for (const c of list) expect(c.crc, c.type).toBe(crc32(Buffer.concat([Buffer.from(c.type), c.data])));
    const ihdr = new DataView(list[0].data.buffer, list[0].data.byteOffset);
    expect([ihdr.getUint32(0), ihdr.getUint32(4), ...list[0].data.subarray(8)]).toEqual([288, 144, 8, 0, 0, 0, 0]);
    const back = await decodePng(png);
    expect([back.w, back.h]).toEqual([288, 144]);
    expect(back.grey).toEqual(pixels);
  });

  it('reads the header instead of assuming: 1, 2 and 4 bit greys, 16 bit, palette, alpha and colour', async () => {
    const w = 11;
    for (const depth of [1, 2, 4, 8, 16]) {
      const max = 2 ** depth - 1;
      const samples = Array.from({ length: w }, (_, i) => (i * 3) % (max + 1));
      const d = await decodePng(makePng(w, 2, depth, 0, [pack(samples, depth), pack(samples.slice().reverse(), depth)]));
      expect([...d.grey.subarray(0, w)], `depth ${depth}`).toEqual(samples.map((s) => Math.round((s * 255) / max)));
      expect([...d.grey.subarray(w)], `depth ${depth}`).toEqual(samples.slice().reverse().map((s) => Math.round((s * 255) / max)));
    }
    // A palette of 4 colours at 2 bits, the last one see-through.
    const plte = Uint8Array.from([0, 0, 0, 255, 255, 255, 255, 0, 0, 0, 255, 0]);
    const pal = await decodePng(makePng(4, 1, 2, 3, [pack([0, 1, 2, 3], 2)], [['PLTE', plte], ['tRNS', Uint8Array.from([255, 255, 255, 0])]]));
    expect([...pal.grey]).toEqual([0, 255, 76, 0]);
    // Colour, grey with alpha, colour with alpha: laid over black.
    const rgb = await decodePng(makePng(2, 1, 8, 2, [Uint8Array.from([255, 255, 255, 0, 0, 255])]));
    expect([...rgb.grey]).toEqual([255, 29]);
    const ga = await decodePng(makePng(2, 1, 8, 4, [Uint8Array.from([200, 255, 200, 0])]));
    expect([...ga.grey]).toEqual([200, 0]);
    const rgba = await decodePng(makePng(1, 1, 8, 6, [Uint8Array.from([255, 255, 255, 51])]));
    expect([...rgba.grey]).toEqual([51]);
  });

  it('reads an interlaced picture', async () => {
    const w = 10, h = 9;
    const full = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (x * 23 + y * 11) % 256));
    const passes: [number, number, number, number][] = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];
    const rows: Uint8Array[] = [];
    for (const [x0, y0, dx, dy] of passes) {
      for (let y = y0; y < h; y += dy) {
        const row: number[] = [];
        for (let x = x0; x < w; x += dx) row.push(full[y][x]);
        if (row.length) rows.push(Uint8Array.from(row));
      }
    }
    const d = await decodePng(makePng(w, h, 8, 0, rows, [], 1));
    expect([...d.grey]).toEqual(full.flat());
  });

  it('refuses what is not a PNG', async () => {
    await expect(decodePng(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9]))).rejects.toThrow(/fidget:yard/);
  });
});

describe('where Fidget stands in the yard', () => {
  it('is the bottom right quarter of the lens', () => {
    expect(YARD).toEqual({ id: 23, name: 'yard', x: 288, y: 144, w: 288, h: 144 });   // 22 is the meter's
  });

  it('puts one of the app poses where the app puts it, whatever x and feet say', async () => {
    const pose = await decodePng(art.pose('hears', 1, 0));
    for (const where of [{}, { x: 300, feet: 200 }]) {
      const pixels = await composeYard(art, frame({ who: 'hears', frame: 1, ...where }));
      for (let y = YARD.y; y < YARD.y + YARD.h; y++) {
        for (let x = YARD.x; x < YARD.x + YARD.w; x++) {
          const inside = x >= 376 && x < 376 + 192 && y >= 218 && y < 218 + 64;
          expect(at(pixels, x, y)).toBe(inside ? pose.grey[(y - 218) * 192 + (x - 376)] : 0);
        }
      }
    }
  });

  it('places a sprite by the middle of his body and his feet: the bottom row on the ground', async () => {
    const s = await sprite('talk', 1);
    const pixels = await composeYard(art, frame({ who: 'talk', frame: 1, x: SPOT.hello }));
    let lit = 0;
    for (let r = 0; r < 80; r++) {
      for (let c = 0; c < 192; c++) {
        const x = SPOT.hello - BODY + c, y = SPOT.feet - GROUND + r;
        if (x >= YARD.x && x < YARD.x + YARD.w && y >= YARD.y) expect(at(pixels, x, y)).toBe(s[r * 192 + c]);
      }
    }
    for (const v of pixels) if (v) lit++;
    expect(lit).toBe(s.filter((v) => v > 0).length);
    // a bound's leap lifts his feet to the top of the bound
    const hop = await composeYard(art, frame({ who: 'bound', frame: 1, x: 490, feet: SPOT.hop }));
    const b = await sprite('bound', 1);
    for (let r = 0; r < 80; r++) for (let c = 0; c < 192; c++) {
      const x = 490 - BODY + c, y = SPOT.hop - GROUND + r;
      if (x >= YARD.x && x < YARD.x + YARD.w && y >= YARD.y) expect(at(hop, x, y)).toBe(b[r * 192 + c]);
    }
  });

  it('mirrors him about the middle of his body when he faces away', async () => {
    const s = await sprite('bound', 0);
    const pixels = await composeYard(art, frame({ who: 'bound', x: SPOT.hello, faces: 'away' }));
    let lit = 0;
    for (let r = 0; r < 80; r++) {
      for (let c = 0; c < 192; c++) {
        const x = SPOT.hello + BODY - 1 - c, y = SPOT.feet - GROUND + r;   // column c and the line x mirrored
        expect(at(pixels, x, y)).toBe(s[r * 192 + c]);
      }
    }
    for (const v of pixels) if (v) lit++;
    expect(lit).toBe(s.filter((v) => v > 0).length);
  });

  it('cuts him off at the yard edge, never wrapping him round', async () => {
    const s = await sprite('bound', 1);
    const pixels = await composeYard(art, frame({ who: 'bound', frame: 1, x: SPOT.off, feet: SPOT.hop }));
    let want = 0;
    for (let r = 0; r < 80; r++) for (let c = 0; c < 192; c++) {
      const x = SPOT.off - BODY + c;
      if (s[r * 192 + c] && x < YARD.x + YARD.w) {
        want++;
        expect(at(pixels, x, SPOT.hop - GROUND + r)).toBe(s[r * 192 + c]);
      }
    }
    expect(want).toBeGreaterThan(0);
    expect(pixels.filter((v) => v > 0).length).toBe(want);
    // all the way off is the empty yard
    const gone = await composeYard(art, frame({ who: 'bound', frame: 1, x: 700, feet: SPOT.hop, faces: 'away' }));
    expect(gone.every((v) => v === 0)).toBe(true);
  });

  it('draws the twig under a sprite at home, and only at home', async () => {
    const twig = (await decodePng(tourArt.twig())).grey;
    const s = await sprite('stand', 0);
    const home = await composeYard(art, frame({ who: 'stand' }));
    for (let r = 0; r < 4; r++) for (let c = 0; c < 192; c++) {
      const x = 376 + c, y = SPOT.feet - 4 + r;
      const him = s[(y - (SPOT.feet - GROUND)) * 192 + c];
      expect(at(home, x, y)).toBe(him || twig[r * 192 + c]);
    }
    expect(twig.some((v) => v > 0)).toBe(true);
    // the same twig as the app's own pose carries, in the same place
    const idle = await composeYard(art, frame({ who: 'idle' }));
    for (let x = 480; x < 576; x++) expect(at(home, x, 281), `x ${x}`).toBe(at(idle, x, 281));
    // away from home there is no twig
    const away = await composeYard(art, frame({ who: 'stand', x: SPOT.hello }));
    for (let x = 400; x < 576; x++) for (const y of [278, 279, 280, 281]) {
      const c = x - (SPOT.hello - BODY);
      expect(at(away, x, y)).toBe(c >= 0 && c < 192 ? s[(y - (SPOT.feet - GROUND)) * 192 + c] : 0);
    }
  });

  it('dims a sprite down the lens ladder, and takes the app poses dimmed from the Art', async () => {
    const s = await sprite('point', 0);
    for (const dim of [1, 2, 3] as Dim[]) {
      const pixels = await composeYard(art, frame({ who: 'point', x: SPOT.point, dim }));
      for (let r = 0; r < 80; r++) for (let c = 0; c < 192; c++) {
        const x = SPOT.point - BODY + c;
        if (x >= YARD.x && x < YARD.x + YARD.w) expect(at(pixels, x, SPOT.feet - GROUND + r)).toBe(stepDown(s[r * 192 + c], dim));
      }
    }
    expect([255, 85, 51, 34, 17].map((v) => [1, 2, 3].map((d) => stepDown(v, d)))).toEqual([[85, 34, 17], [34, 17, 0], [34, 17, 0], [17, 0, 0], [0, 0, 0]]);
    const dimmed = await decodePng(art.pose('wave', 0, 2));
    const pose = await composeYard(art, frame({ who: 'wave', dim: 2 }));
    expect(at(pose, 376 + 150, 218 + 30)).toBe(dimmed.grey[30 * 192 + 150]);
    expect(pose).not.toEqual(await composeYard(art, frame({ who: 'wave' })));
  });
});

describe('the yard', () => {
  it('makes the whole yard as a 288 x 144 grey PNG, and null as the empty yard', async () => {
    const yard = createYard(art);
    const png = await yard.png(frame({ who: 'talk', x: SPOT.hello }));
    const back = await decodePng(png);
    expect([back.w, back.h]).toEqual([288, 144]);
    expect(back.grey).toEqual(await composeYard(art, frame({ who: 'talk', x: SPOT.hello })));
    const empty = await decodePng(await yard.png(null));
    expect(empty.grey.every((v) => v === 0)).toBe(true);
  });

  it('makes each picture once, and ready never encodes', async () => {
    let made = 0;
    const Real = globalThis.CompressionStream;
    vi.stubGlobal('CompressionStream', class extends Real {
      constructor(format: CompressionFormat) {
        super(format);
        made++;
      }
    });
    const yard = createYard(art);
    const f = frame({ who: 'stand', frame: 2 });
    expect(yard.ready(f)).toBeNull();
    expect(yard.ready(null)).toBeNull();
    expect(made).toBe(0);
    const [a, b] = await Promise.all([yard.png(f), yard.png({ ...f })]);
    expect(a).toBe(b);
    const once = made;
    expect(once).toBeGreaterThan(0);
    expect(yard.ready({ ...f })).toBe(a);
    expect(await yard.png(f)).toBe(a);
    expect(made).toBe(once);
    // a frame number past the end is the same frame wrapped round
    expect(await yard.png({ ...f, frame: 5 })).toBe(a);
    // the app poses do not care where x and feet are
    const pose = await yard.png(frame({ who: 'idle' }));
    expect(yard.ready(frame({ who: 'idle', x: 1, feet: 2 }))).toBe(pose);
    expect(yard.ready(frame({ who: 'stand', frame: 2, x: SPOT.hello }))).toBeNull();
  });

  it('gives the splash pictures as they are', () => {
    const yard = createYard(art);
    expect(yard.splash('fidget')).toBe(tourArt.splash('fidget'));
    expect(yard.splash('name')).toBe(tourArt.splash('name'));
    expect(yard.splash('fidget').length).toBe(472);
    expect(yard.splash('name').length).toBe(285);
  });

  it('keeps every picture small: about 120 bytes empty, under 530 with Fidget in it', async () => {
    const yard = createYard(art);
    expect((await yard.png(null)).length).toBeLessThanOrEqual(125);
    for (const [name, frames] of Object.entries(TOUR_FRAMES)) {
      for (const [i, f] of frames.entries()) {
        if (f === null) continue;
        const n = (await yard.png(f)).length;
        expect(n, `${name}[${i}]`).toBeLessThanOrEqual(530);
      }
    }
  });
});

describe('the tour frames', () => {
  it('name every frame the steps use, about 45 of them', () => {
    const all = Object.values(TOUR_FRAMES).flat();
    const unique = new Set(all.map((f) => JSON.stringify(f)));
    expect(unique.size).toBeGreaterThanOrEqual(30);
    expect(unique.size).toBeLessThanOrEqual(60);
    expect(TOUR_FRAMES.helloIn).toEqual([
      { who: 'bound', frame: 1, dim: 0, x: 600, feet: 262, faces: 'text' },
      { who: 'bound', frame: 2, dim: 0, x: 540, feet: 282, faces: 'text' },
      { who: 'bound', frame: 0, dim: 0, x: 540, feet: 282, faces: 'text' },
      { who: 'bound', frame: 1, dim: 0, x: 500, feet: 262, faces: 'text' },
      { who: 'bound', frame: 2, dim: 0, x: 440, feet: 282, faces: 'text' },
    ]);
    expect(TOUR_FRAMES.hopOut.map((f) => f && f.x)).toEqual([536, 488, 441, 441, 393, 346]);
    expect(TOUR_FRAMES.hopOut.map((f) => f && f.feet)).toEqual([282, 285, 282, 282, 285, 282]);
    expect(TOUR_FRAMES.hopHome.map((f) => f && f.x)).toEqual([346, 393, 441, 441, 488, 536]);
    // to a waiting draft's hint and back he takes shorter bounds, and stops right of the hint's end
    expect(TOUR_FRAMES.hopOutDraft.map((f) => f && f.x)).toEqual([536, 498, 460, 460, 422, 384]);
    expect(TOUR_FRAMES.hopOutDraft.map((f) => f && f.feet)).toEqual([282, 285, 282, 282, 285, 282]);
    expect(TOUR_FRAMES.hopHomeDraft.map((f) => f && f.x)).toEqual([384, 422, 460, 460, 498, 536]);
    expect(TOUR_FRAMES.pointDraft.map((f) => f && [f.who, f.x])).toEqual([['point', 384], ['point', 384]]);
    // he leaves in two bounds; a third, wholly past the edge, would only repeat the empty yard
    expect(TOUR_FRAMES.leave).toEqual([
      { who: 'bound', frame: 0, dim: 0, x: 440, feet: 282, faces: 'away' },
      { who: 'bound', frame: 1, dim: 0, x: 540, feet: 262, faces: 'away' },
      null,
    ]);
    expect(TOUR_FRAMES.peek).toEqual([{ who: 'stand', frame: 0, dim: 1, x: 566, feet: 282, faces: 'text' }]);
    // G13: he lifts the Chesly mark at home, in two frames
    expect(TOUR_FRAMES.raise).toEqual([
      { who: 'raise', frame: 0, dim: 0, x: 536, feet: 282, faces: 'text' },
      { who: 'raise', frame: 1, dim: 0, x: 536, feet: 282, faces: 'text' },
    ]);
  });

  it('draws the Chesly mark in his paws: a ring open to the right with a dot in it, lifted seven art cells between the two frames', async () => {
    const box = async (frame: number) => {
      const g = await sprite('raise', frame);
      // the mark is the ink left of his body: columns 96 to 131 of the sprite
      let top = 80, bottom = -1, left = 192, right = -1;
      for (let y = 0; y < 80; y++) for (let x = 96; x < 132; x++) if (g[y * 192 + x] === 255 && y < 54) { top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x); }
      return { top, bottom, left, right };
    };
    const low = await box(0), high = await box(1);
    expect([low.top, high.top]).toEqual([26, 14]);
    expect(high.top).toBeGreaterThanOrEqual(10);   // below the speech box in his corner, which ends 9 px into the sprite
    for (const frame of [0, 1]) expect(new Set(await sprite('raise', frame))).toEqual(new Set([0, 17, 51, 255]));
  });

  it('keep his ink below the speech box in its corner (y 146 to 210, from x 315) in every frame shown under it', async () => {
    const under = [...TOUR_FRAMES.hopOut, ...TOUR_FRAMES.point, ...TOUR_FRAMES.hopHome, ...TOUR_FRAMES.idle, ...TOUR_FRAMES.hears,
      ...TOUR_FRAMES.read, ...TOUR_FRAMES.sent, ...TOUR_FRAMES.idea, ...TOUR_FRAMES.bye, ...TOUR_FRAMES.woke, ...TOUR_FRAMES.raise, ...TOUR_FRAMES.lost];
    for (const f of under) {
      const pixels = await composeYard(art, f);
      for (let y = YARD.y; y <= 210; y++) {
        for (let x = 315; x < YARD.x + YARD.w; x++) expect(at(pixels, x, y), `${JSON.stringify(f)} at ${x}, ${y}`).toBe(0);
      }
    }
  });

  it('are all made by prewarm: each encodes, reads back to the same pixels, and is kept', async () => {
    const yard = createYard(art);
    const all = Object.values(TOUR_FRAMES).flat();
    await yard.prewarm(all);
    for (const f of all) {
      const png = yard.ready(f);
      expect(png, JSON.stringify(f)).not.toBeNull();
      const back = await decodePng(png!);
      expect(back.grey, JSON.stringify(f)).toEqual(await composeYard(art, f));
    }
  });
});
