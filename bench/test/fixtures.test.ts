import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINES, NAMED, RUN_ON, THINKING, WORLD_LINES } from '../lines.ts';
import { cutAt, wavOf } from '../make-fixtures.ts';

const file = (id: string) => new URL(`../fixtures/${id}.wav`, import.meta.url);

/** The samples of a recording, after checking it is PCM, 16 kHz, 16-bit, mono. */
function samples(id: string): Uint8Array {
  const wav = readFileSync(file(id));
  expect(wav.toString('ascii', 0, 4), id).toBe('RIFF');
  expect(wav.toString('ascii', 8, 12), id).toBe('WAVE');
  expect(wav.toString('ascii', 12, 16), id).toBe('fmt ');
  expect([wav.readUInt16LE(20), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt16LE(34)], id).toEqual([1, 1, 16_000, 16]);
  expect(wav.toString('ascii', 36, 40), id).toBe('data');
  expect(wav.readUInt32LE(40), id).toBe(wav.length - 44);
  return new Uint8Array(wav.buffer, wav.byteOffset + 44, wav.length - 44);
}

describe('the recorded lines', () => {
  it('has one recording for every line, each longer than half a second', () => {
    const ids = [...LINES, ...NAMED, ...THINKING, ...WORLD_LINES, ...RUN_ON].map((line) => line.id);
    for (const id of ids) {
      expect(existsSync(file(id)), id).toBe(true);
      expect(samples(id).length, id).toBeGreaterThan(16_000);
    }
  });

  it('has, for a run-on line, the question alone as the opening of that same recording', () => {
    for (const line of RUN_ON) {
      const whole = samples(line.id);
      const question = samples(`${line.id}-q`);
      expect(question.length, line.id).toBeGreaterThan(16_000);
      expect(question.length, line.id).toBeLessThan(whole.length);
      expect(Buffer.compare(question, whole.subarray(0, question.length)), line.id).toBe(0);
    }
  });
});

describe('writing a recording', () => {
  it('wraps samples in a 44-byte header that says PCM, 16 kHz, 16-bit, mono', () => {
    const wav = Buffer.from(wavOf(new Uint8Array([1, 0, 2, 0, 3, 0])));
    expect(wav.length).toBe(50);
    expect(wav.toString('ascii', 0, 4) + wav.toString('ascii', 8, 16) + wav.toString('ascii', 36, 40)).toBe('RIFFWAVEfmt data');
    expect([wav.readUInt32LE(4), wav.readUInt32LE(16), wav.readUInt16LE(20), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt32LE(28), wav.readUInt16LE(32), wav.readUInt16LE(34), wav.readUInt32LE(40)]).toEqual([42, 16, 1, 1, 16_000, 32_000, 2, 16, 6]);
    expect([...wav.subarray(44)]).toEqual([1, 0, 2, 0, 3, 0]);
  });

  it('cuts at a whole sample, never past the end and never before the start', () => {
    expect(cutAt(1, 100_000)).toBe(32_000);
    expect(cutAt(0.00001, 100_000)).toBe(2);
    expect(cutAt(1.00003, 100_000)).toBe(32_002);
    expect(cutAt(9, 100_001)).toBe(100_000);
    expect(cutAt(-1, 100_000)).toBe(0);
  });
});
