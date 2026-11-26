// The picture of the live demo in "Try him now": taken from the app in a browser at twice its size, so it is sharp on a
// dense screen, in the slot of 1440 by 900 the page gives it, and light enough to load with the page.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');

/** A WebP file's width and height, from its first chunk (lossy, lossless or extended). */
function webpSize(b: Buffer): { w: number; h: number } {
  expect(b.toString('ascii', 0, 4)).toBe('RIFF');
  expect(b.toString('ascii', 8, 12)).toBe('WEBP');
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (kind === 'VP8X') return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
  throw new Error(`not a WebP picture: ${kind}`);
}

describe('the picture of the live demo', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const tag = /<img src="\/demo\.webp"[^>]*>/.exec(html)?.[0] ?? '';

  it('fills the page\'s slot of 1440 by 900 at twice its size', () => {
    expect(tag).toContain('width="1440" height="900"');
    expect(webpSize(readFileSync(join(root, 'public/demo.webp')))).toEqual({ w: 2880, h: 1800 });
  });

  it('says what it shows: a draft to Mia on the lens, not sent, with the phone page beside it', () => {
    expect(tag).toMatch(/alt="[^"]*draft to Mia[^"]*not sent yet[^"]*phone page[^"]*"/);
  });

  it('stays light: under 200 KB, loaded lazily', () => {
    expect(readFileSync(join(root, 'public/demo.webp')).length).toBeLessThan(200_000);
    expect(tag).toContain('loading="lazy"');
  });
});
