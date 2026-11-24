import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { art } from '../src/art';
import type { Dim, Level, PoseName } from '../src/types';

const POSES = Object.keys({
  idle: 0, hears: 0, catch: 0, idea: 0, todo: 0, done: 0, now: 0, dig: 0,
  read: 0, crack: 0, back: 0, pause: 0, sleep: 0, lost: 0, wave: 0, toss: 0,
} satisfies Record<PoseName, 0>) as PoseName[];
const DIMS: Dim[] = [0, 1, 2, 3];
const LEVELS: Level[] = [0, 1, 2, 3, 4];
const MARKS = ['bubble', 'sent', 'bulb'] as const;
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// Width, height, bit depth and colour type, from the PNG's IHDR chunk.
function header(png: Uint8Array) {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { w: view.getUint32(16), h: view.getUint32(20), depth: png[24], colour: png[25] };
}

describe('art', () => {
  it('has every pose, 35 frames in all', () => {
    expect(POSES).toHaveLength(16);
    for (const pose of POSES) expect(art.frames(pose), pose).toBeGreaterThanOrEqual(1);
    expect(POSES.reduce((sum, pose) => sum + art.frames(pose), 0)).toBe(35);
  });

  it('gives every frame at every dim as a small 192 x 64 greyscale PNG', () => {
    for (const pose of POSES) {
      for (let frame = 0; frame < art.frames(pose); frame++) {
        for (const dim of DIMS) {
          const png = art.pose(pose, frame, dim);
          const name = `${pose} ${frame} ${dim}`;
          expect([...png.subarray(0, 8)], name).toEqual(SIGNATURE);
          expect(png.length, name).toBeLessThan(3000);
          expect(header(png), name).toEqual({ w: 192, h: 64, depth: 8, colour: 0 });
        }
      }
    }
  });

  it('wraps frames around', () => {
    for (const pose of POSES) {
      expect(art.pose(pose, art.frames(pose), 0), pose).toEqual(art.pose(pose, 0, 0));
      expect(art.pose(pose, -1, 0), pose).toEqual(art.pose(pose, art.frames(pose) - 1, 0));
    }
  });

  it('dims a pose in four distinct steps', () => {
    const steps = DIMS.map((dim) => art.pose('idle', 0, dim));
    for (let i = 1; i < steps.length; i++) expect(steps[i]).not.toEqual(steps[i - 1]);
  });

  it('has every mark at levels 0 to 4, as 20 x 20 greyscale PNGs', () => {
    for (const mark of MARKS) {
      const seen: Uint8Array[] = [];
      for (const level of LEVELS) {
        const png = art.mark(mark, level);
        expect([...png.subarray(0, 8)], `${mark} ${level}`).toEqual(SIGNATURE);
        expect(header(png), `${mark} ${level}`).toEqual({ w: 20, h: 20, depth: 8, colour: 0 });
        for (const other of seen) expect(png).not.toEqual(other);
        seen.push(png);
      }
    }
  });

  it('keeps nothing in its folder but PNGs, index.ts and README.md', () => {
    const root = fileURLToPath(new URL('../src/art/', import.meta.url));
    const files = readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => `${entry.parentPath.slice(root.length)}/${entry.name}`.replace(/^\/+/, ''));
    const strays = files.filter((file) => !/^((poses|marks)\/[a-z]+-\d+(-\d)?|meter\/[1-5]{3}|blank\/(mark|meter))\.png$/.test(file) && file !== 'index.ts' && file !== 'README.md');
    expect(strays).toEqual([]);
    expect(files.filter((file) => file.startsWith('poses/'))).toHaveLength(35 * 4);
    expect(files.filter((file) => file.startsWith('marks/'))).toHaveLength(3 * 5);
    expect(files.filter((file) => file.startsWith('meter/'))).toHaveLength(125);
  });

  it('has the meter at every three levels, as small 40 x 20 greyscale PNGs', () => {
    for (const frame of ['111', '135', '555', '521']) {
      const png = art.meter(frame);
      expect(header(png), frame).toEqual({ w: 40, h: 20, depth: 8, colour: 0 });
      expect(png.length, frame).toBeLessThan(120);
    }
    expect(art.meter('111')).not.toEqual(art.meter('112'));
    expect(() => art.meter('116')).toThrow();
  });

  it('has the mark and the meter blank, all black', () => {
    expect(header(art.blank('mark'))).toEqual({ w: 20, h: 20, depth: 8, colour: 0 });
    expect(header(art.blank('meter'))).toEqual({ w: 40, h: 20, depth: 8, colour: 0 });
  });
});
