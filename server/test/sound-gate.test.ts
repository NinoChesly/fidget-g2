// One socket's bound on its sound: twice real time with a burst of a few seconds, set in wrangler.jsonc. Sound sent as the
// bench and the lens send it fits; a flood is dropped, frame by frame, and the socket's binary frames go through the bound.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SoundGate } from '../src/meter';

const server = join(import.meta.dirname, '..');
// wrangler.jsonc holds whole-line comments only
const vars = (JSON.parse(readFileSync(join(server, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, '')) as { vars: Record<string, string> }).vars;
const RATE = Number(vars.AUDIO_BYTES_PER_SECOND);
const BURST = Number(vars.AUDIO_BURST_SECS);
const REAL_TIME = 16_000 * 2;   // 16 kHz, 16-bit, mono
// The lens's chunk, read from glasses/src/ears.ts (its own package, built for the browser).
const CHUNK_BYTES = Number(/export const CHUNK_BYTES = (\d+);/.exec(readFileSync(join(server, '../glasses/src/ears.ts'), 'utf8'))?.[1]);

/** Sends `count` frames of `bytes`, one every `everyMs` from `fromMs`, and counts those let through. */
function stream(gate: SoundGate, bytes: number, everyMs: number, count: number, fromMs = 0): number {
  let passed = 0;
  for (let i = 0; i < count; i++) if (gate.allow(bytes, fromMs + i * everyMs)) passed += 1;
  return passed;
}

describe('a socket\'s bound on its sound', () => {
  it('is twice real time with a burst of four seconds, in wrangler.jsonc', () => {
    expect(RATE).toBe(2 * REAL_TIME);
    expect(BURST).toBe(4);
  });

  it('lets through ten minutes of the bench\'s audio runs: 100 ms frames of 3,200 bytes, at real time', () => {
    expect(stream(new SoundGate(RATE, BURST), 3_200, 100, 6_000)).toBe(6_000);
  });

  it('lets through the lens\'s chunks at real time (3,200 bytes each), and the few seconds a stalled phone sends late in one go', () => {
    expect(CHUNK_BYTES).toBe(3_200);
    const gate = new SoundGate(RATE, BURST);
    const chunkMs = (CHUNK_BYTES / REAL_TIME) * 1_000;
    expect(stream(gate, CHUNK_BYTES, chunkMs, 600)).toBe(600);
    // The phone stalls for five seconds, then sends those fifty chunks at once, and goes on at real time.
    const back = 600 * chunkMs + 5_000;
    let late = 0;
    for (let i = 0; i < 50; i++) if (gate.allow(CHUNK_BYTES, back)) late += 1;
    expect(late).toBe(50);
    expect(stream(gate, CHUNK_BYTES, chunkMs, 600, back + chunkMs)).toBe(600);
  });

  it('lets through the browser\'s 20 ms frames of 640 bytes, and sound at twice real time for as long as it lasts', () => {
    expect(stream(new SoundGate(RATE, BURST), 640, 20, 30_000)).toBe(30_000);
    expect(stream(new SoundGate(RATE, BURST), 6_400, 100, 3_000)).toBe(3_000);
  });

  it('drops what is over: at four times real time, about half after the burst; a flood at once, all past the burst', () => {
    const fast = new SoundGate(RATE, BURST);
    const passed = stream(fast, 12_800, 100, 600);   // a minute at four times real time
    const allowed = Math.floor((RATE * 60 + RATE * BURST) / 12_800);
    expect(passed).toBeLessThanOrEqual(allowed + 1);
    expect(passed).toBeGreaterThan(allowed - 2);
    const flood = new SoundGate(RATE, BURST);
    expect(stream(flood, 3_200, 0, 1_000)).toBe((RATE * BURST) / 3_200);
    // A frame larger than what is left is dropped whole, and one that fits still goes.
    expect(flood.allow(1, 0)).toBe(false);
    expect(flood.allow(3_200, 50)).toBe(true);
  });

  it('is what the socket puts every binary frame through, from the value wrangler.jsonc sets, beside the text frames\' bound', () => {
    const source = readFileSync(join(server, 'src/session-do.ts'), 'utf8');
    expect(source).toContain('new SoundGate(numberVar(env.AUDIO_BYTES_PER_SECOND, 64_000), numberVar(env.AUDIO_BURST_SECS, 4))');
    expect(source).toContain('if (!pcm || !sound.allow(pcm.byteLength, Date.now())) return;');
    expect(source.indexOf('sound.allow(')).toBeLessThan(source.indexOf('session.onAudio('));
  });
});
