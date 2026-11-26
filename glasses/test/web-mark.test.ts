// @vitest-environment happy-dom
/// <reference types="node" />
// The demo's mark (the bar's squirrel and the tab's icon) is the app's own idle pose, as the lens lights it: every pixel
// of the squirrel, at the art's own size (it is drawn in 2 by 2 blocks), in the lens's green for its grey, and nothing of
// the ground he stands on.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { GREY_GREEN } from '../src/mirror';
import { mountDemo } from '../src/web/page';

const here = (path: string): string => join(dirname(fileURLToPath(import.meta.url)), path);

/** An 8-bit grey PNG's pixels. */
function greys(png: Buffer): { w: number; h: number; px: Uint8Array } {
  let at = 8;
  let w = 0;
  let h = 0;
  const data: Buffer[] = [];
  while (at < png.length) {
    const n = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + n);
    if (type === 'IHDR') [w, h] = [body.readUInt32BE(0), body.readUInt32BE(4)];
    if (type === 'IDAT') data.push(body);
    at += 12 + n;
  }
  const raw = inflateSync(Buffer.concat(data));
  const px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (w + 1)];
    for (let x = 0; x < w; x++) {
      const a = x > 0 ? px[y * w + x - 1] : 0;
      const b = y > 0 ? px[(y - 1) * w + x] : 0;
      const c = x > 0 && y > 0 ? px[(y - 1) * w + x - 1] : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const add = [0, a, b, (a + b) >> 1, paeth][filter];
      px[y * w + x] = (raw[y * (w + 1) + 1 + x] + add) & 255;
    }
  }
  return { w, h, px };
}

/** The mark's pixels by "x,y", each with its fill. */
function marked(svg: string): { w: number; h: number; lit: Map<string, string> } {
  const [, w, h] = /viewBox="0 0 (\d+) (\d+)"/.exec(svg)!.map(Number);
  const lit = new Map<string, string>();
  for (const [, fill, d] of svg.matchAll(/<path fill="(#[0-9a-f]{6})" d="([^"]*)"\/>/g)) {
    for (const [, x, y, n] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) {
      for (let i = 0; i < Number(n); i++) lit.set(`${Number(x) + i},${y}`, fill);
    }
  }
  return { w, h, lit };
}

describe('the mark', () => {
  const svg = readFileSync(here('../src/tour-art/fidget.svg'), 'utf8');
  const pose = greys(readFileSync(here('../src/art/poses/idle-0-0.png')));
  const mark = marked(svg);
  // where the mark sits in the pose, in the art's own 2 by 2 pixels
  const LEFT = 66;

  it('is the idle pose\'s squirrel, pixel for pixel, in the lens\'s greens', () => {
    expect([mark.w, mark.h]).toEqual([29, 31]);
    for (let y = 0; y < mark.h; y++) {
      for (let x = 0; x < mark.w; x++) {
        const grey = pose.px[2 * y * pose.w + 2 * (LEFT + x)];
        const step = Math.round(grey / 17);
        expect([x, y, mark.lit.get(`${x},${y}`) ?? null]).toEqual([x, y, step === 0 ? null : GREY_GREEN[step]]);
      }
    }
  });

  it('leaves out the ground: the pose\'s last row of blocks lies under it', () => {
    expect(mark.h * 2).toBe(pose.h - 2);
  });

  it('stands in the bar at its own size, crisp', () => {
    const root = document.createElement('div');
    mountDemo(root);
    const img = root.querySelector<HTMLImageElement>('.w-bar img');
    // the build puts a file this small in the page itself
    const src = decodeURIComponent(img?.getAttribute('src') ?? '');
    expect(src.endsWith('/fidget.svg') || src.includes('viewBox="0 0 29 31"') || src.includes("viewBox='0 0 29 31'")).toBe(true);
    expect([img?.getAttribute('width'), img?.getAttribute('height'), img?.getAttribute('alt')]).toEqual(['29', '31', '']);
    const css = readFileSync(here('../src/web/web.css'), 'utf8');
    expect(/\.w-mark \{[^}]*height: 31px;[^}]*image-rendering: pixelated;/.exec(css)).not.toBeNull();
  });

  it('is the tab\'s icon', () => {
    const html = readFileSync(here('../web/index.html'), 'utf8');
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="../src/tour-art/fidget.svg" />');
  });
});
