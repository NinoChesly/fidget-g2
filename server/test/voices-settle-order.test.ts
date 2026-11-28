// Lines in another voice are embedded in parallel and settled in order: each is told against the voices as the lines that ended
// before it left them, and applied before the next is told, whenever the embedder's answers come back. A line told while another's
// change is still being written to the memory does not lose that change.
import { describe, expect, it } from 'vitest';
import type { KnownVoice } from '@fidget/shared';
import type { Memory } from '../src/memory/memory';
import type { Heard } from '../src/memory/notes';
import type { KeptVoice, Prints } from '../src/memory/prints';
import type { SocketLike } from '../src/stt/scribe';
import { fakeAnthropic, flush } from './fakes';
import { rig } from './session-rig';

const ME = 'AbCdEfGhIjKlMnOpQrStUv12';
const HELLO = JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [], arrived: true, me: ME });
const unit = (...xs: number[]) => Float32Array.from(xs).map((x) => x / Math.hypot(...xs));
const LEO: KnownVoice = { id: 'leo', name: 'Leo', about: 'Leo Salminen', at: '2026-11-30T17:05:00.000Z' };

/** A hand-held promise: its value is given when the test says so. */
function held<T>() {
  let give!: (v: T) => void;
  const p = new Promise<T>((r) => { give = r; });
  return { p, give };
}

async function start(o: { kept?: KeptVoice[]; slowAgain?: boolean } = {}) {
  const log = {
    heard: [] as { id: string; line: string; secs: number }[], again: [] as { id: string; line: string; secs: number | null }[],
    passes: [] as Heard[][],
  };
  const writes: { give: (v: void) => void }[] = [];
  const state: Prints = { on: true, known: [LEO], heard: [], kept: o.kept ?? [] };
  const open = (): Memory => ({
    seed: async () => {}, state: async () => ({ notes: [], on: true, name: null }),
    note: async (lines) => { log.passes.push(lines); return []; },
    recall: async () => [], about: async () => [], forget: async () => {}, remember: async () => {}, rename: async () => {},
    prints: async () => state, printsOn: async () => {},
    heardVoice: async (id, line, _at, print) => { log.heard.push({ id, line, secs: print.secs }); },
    again: async (id, line, _at, print) => {
      log.again.push({ id, line, secs: print?.secs ?? null });
      if (o.slowAgain) { const h = held<void>(); writes.push(h); await h.p; }
    },
    fold: async () => {},
  });
  // The embedder: each line's print waits for the test to give it.
  const asked: { give: (p: Float32Array | null) => void }[] = [];
  const quiet: SocketLike = { send() {}, close() {}, addEventListener() {} };
  const r = await rig({
    anthropic: fakeAnthropic([{ words: ['Skip.'] }]), hello: HELLO, jev: { judge: { for_fidget: 0.1, verb: 'none', person: 'none' } }, connect: async () => quiet,
    deps: { memory: open, keepAlive: () => {}, embed: () => { const h = held<Float32Array | null>(); asked.push(h); return h.p; } },
  });
  await flush();
  /** A line in another voice: this many seconds of its sound, then speech to text's whole line; its print is not given yet. */
  const speak = async (text: string, secs: number) => {
    await r.session.onText(JSON.stringify({ t: 'voice', who: 'other' }));
    for (let i = 0; i < secs * 10; i += 1) {
      const frame = new Uint8Array(3200);
      const v = new DataView(frame.buffer);
      for (let k = 0; k < 1600; k += 1) v.setInt16(k * 2, Math.round(5000 * Math.sin((i * 1600 + k) / 9)), true);
      r.session.onAudio(frame);
      await r.clock.advance(100);
    }
    void r.session.heard(text, true, 'other');
    for (let i = 0; i < 5; i += 1) await flush();
  };
  const settle = async () => { for (let i = 0; i < 20; i += 1) await flush(); };
  return { ...r, log, asked, writes, speak, settle };
}

describe('lines settled in the order they ended', () => {
  it('two first lines of one new voice, both embedded before either is settled: one held voice, the second joined to it, its print grown', async () => {
    const s = await start();
    await s.speak("Hi, I'm Leo.", 1.5);
    await s.speak('We just got back from the lake.', 2);
    expect(s.asked).toHaveLength(2);
    // Both prints come back, the second first.
    s.asked[1].give(unit(0.45, 0.893, 0));
    s.asked[0].give(unit(1, 0, 0));
    await s.settle();
    expect(s.log.heard.map((h) => h.line)).toEqual(["Hi, I'm Leo."]);
    expect(s.log.again).toHaveLength(1);
    expect(s.log.again[0]).toMatchObject({ id: s.log.heard[0].id, line: 'We just got back from the lake.' });
    expect(s.log.again[0].secs).toBeGreaterThan(3);
  });

  it('a line of voice A and one of voice B are settled in the order they ended, even when B\'s print comes back first', async () => {
    const s = await start();
    await s.speak("Hi, I'm Leo.", 1.5);
    await s.speak('This smells amazing.', 2);
    s.asked[1].give(unit(0, 0, 1));
    await s.settle();
    expect(s.log.heard).toEqual([]);
    s.asked[0].give(unit(1, 0, 0));
    await s.settle();
    expect(s.log.heard.map((h) => h.line)).toEqual(["Hi, I'm Leo.", 'This smells amazing.']);
  });

  it('a line told while another line\'s growth is still being written to the memory does not lose that change', async () => {
    const s = await start({ slowAgain: true });
    await s.speak("Hi, I'm Leo.", 1.5);
    s.asked[0].give(unit(1, 0, 0));
    await s.settle();
    await s.speak('We just got back from the lake.', 2);
    s.asked[1].give(unit(0.9, 0.436, 0));
    await s.settle();
    // The growth from the second line is still being written when the third is told.
    expect(s.log.again).toHaveLength(1);
    await s.speak('The drive took forever.', 2);
    s.asked[2].give(unit(0.9, 0, 0.436));
    await s.settle();
    for (const w of s.writes) w.give();
    await s.settle();
    for (const w of s.writes) w.give();
    await s.settle();
    expect(s.log.again).toHaveLength(2);
    // The third line's print joined the print the second had grown: all three lines' sound.
    expect(s.log.again[1].secs).toBeGreaterThan(s.log.again[0].secs! + 1.5);
  });
});
