// The voices he knows, by print, in a session: each line in another voice gets its print from the embedder and is matched against
// the kept voices' prints; a voice heard for the first time is kept with its line's print; a line surely a kept voice grows its
// print; an embedder that does not answer, or a line not clearly one voice, is someone's.
import { describe, expect, it } from 'vitest';
import type { KnownVoice } from '@fidget/shared';
import { NOTE_PAUSE_MS } from '../src/engine/session';
import type { Memory } from '../src/memory/memory';
import type { Heard } from '../src/memory/notes';
import type { KeptVoice, Prints } from '../src/memory/prints';
import type { SocketLike } from '../src/stt/scribe';
import { fakeAnthropic, flush } from './fakes';
import { rig } from './session-rig';

const ME = 'AbCdEfGhIjKlMnOpQrStUv12';
const HELLO = JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [], arrived: true, me: ME });
const unit = (...xs: number[]) => Float32Array.from(xs).map((x) => x / Math.hypot(...xs));
const LEO_PRINT = unit(1, 0, 0);
const LEO: KnownVoice = { id: 'leo', name: 'Leo', about: 'Leo Salminen', at: '2026-11-30T17:05:00.000Z' };

function memory(kept: KeptVoice[]) {
  const log = { passes: [] as Heard[][], heard: [] as { id: string; print: Float32Array | null; secs: number }[], again: [] as { id: string; print: Float32Array | null; secs: number }[], folds: [] as [string, string, number][] };
  const state: Prints = { on: true, known: [LEO], heard: [], kept };
  const open = (): Memory => ({
    seed: async () => {}, state: async () => ({ notes: [], on: true, name: null }),
    note: async (lines) => { log.passes.push(lines); return []; },
    recall: async () => [], about: async () => [], forget: async () => {}, remember: async () => {}, rename: async () => {},
    prints: async () => state, printsOn: async () => {},
    heardVoice: async (id, _line, _at, print) => { log.heard.push({ id, print: print.print, secs: print.secs }); },
    again: async (id, _line, _at, print) => { log.again.push({ id, print: print?.print ?? null, secs: print?.secs ?? 0 }); },
    fold: async (into, from, print) => { log.folds.push([into, from, print.secs]); },
  });
  return { open, log };
}

async function start(kept: KeptVoice[], prints: (Float32Array | null)[]) {
  const m = memory(kept);
  const queue = [...prints];
  const asked = { embed: 0 };
  const quiet: SocketLike = { send() {}, close() {}, addEventListener() {} };
  const r = await rig({
    anthropic: fakeAnthropic([{ words: ['Skip.'] }]), hello: HELLO, jev: { judge: { for_fidget: 0.1, verb: 'none', person: 'none' } }, connect: async () => quiet,
    deps: {
      memory: m.open, keepAlive: () => {},
      embed: async () => { asked.embed += 1; return queue.shift() ?? null; },
    },
  });
  await flush();
  const speak = async (text: string, secs = 2) => {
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
  return { ...r, ...m, asked, speak };
}

describe('voices by print, in a session', () => {
  it('a voice heard for the first time is kept with its line\'s print, and the pass is told the line was in it', async () => {
    const s = await start([], [unit(0, 1, 0)]);
    await s.speak("Hi, I'm Leo, it's so nice to finally meet you all.");
    expect(s.asked).toEqual({ embed: 1 });
    expect(s.log.heard).toHaveLength(1);
    expect([...s.log.heard[0].print!]).toEqual([...unit(0, 1, 0)]);
    expect(s.log.heard[0].secs).toBeGreaterThan(1.5);
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.passes[0][0].voice).toEqual({ id: s.log.heard[0].id, name: null });
  });

  it('a line just past the bar is that voice and leaves its print be; one surely it grows the print', async () => {
    const kept: KeptVoice = { id: 'leo', name: 'Leo', print: LEO_PRINT, secs: 3 };
    const s = await start([kept], [unit(0.57, 0.82, 0), unit(0.9, 0.436, 0)]);
    await s.speak('I will bring the board game.');
    await s.speak("Don't forget, my birthday's the fourteenth of December.");
    expect(s.log.again.map((a) => [a.id, a.print === null])).toEqual([['leo', true], ['leo', false]]);
    expect(s.log.again[1].secs).toBeGreaterThan(4.5);
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.passes[0].map((l) => l.voice)).toEqual([{ id: 'leo', name: 'Leo' }, { id: 'leo', name: 'Leo' }]);
  });

  it('a line under the bar of every kept voice is a voice not kept: someone, never a name', async () => {
    const kept: KeptVoice = { id: 'leo', name: 'Leo', print: LEO_PRINT, secs: 3 };
    const s = await start([kept], [unit(0.4, 0.917, 0)]);
    await s.speak('We should order another bottle.');
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.again).toEqual([]);
    expect(s.log.passes[0][0].voice).toMatchObject({ name: null });
  });

  it('an embedder that does not answer: someone, and no voice is made or grown', async () => {
    const kept: KeptVoice = { id: 'leo', name: 'Leo', print: LEO_PRINT, secs: 3 };
    const s = await start([kept], [null]);
    await s.speak("Don't forget, my birthday's the fourteenth of December.");
    expect(s.asked).toEqual({ embed: 1 });
    expect(s.log.again).toEqual([]);
    expect(s.log.heard).toEqual([]);
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.passes[0][0].voice).toBeUndefined();
  });

  it('a line past the bar of two kept voices but not clearly closer to one: someone, and no voice is made', async () => {
    const kept: KeptVoice[] = [{ id: 'leo', name: 'Leo', print: LEO_PRINT, secs: 3 }, { id: 'liam', name: 'Liam', print: unit(0.8, 0.6, 0), secs: 3 }];
    const s = await start(kept, [unit(0.95, 0.31, 0)]);
    await s.speak('We should order another bottle.');
    expect(s.log.again).toEqual([]);
    expect(s.log.heard).toEqual([]);
  });

  it('with no embedder at all, nothing is matched: every line is someone\'s', async () => {
    const m = memory([{ id: 'leo', name: 'Leo', print: LEO_PRINT, secs: 3 }]);
    const quiet: SocketLike = { send() {}, close() {}, addEventListener() {} };
    const r = await rig({ anthropic: fakeAnthropic([{ words: ['Skip.'] }]), hello: HELLO, jev: { judge: { for_fidget: 0.1, verb: 'none', person: 'none' } }, connect: async () => quiet, deps: { memory: m.open, keepAlive: () => {} } });
    await flush();
    await r.session.onText(JSON.stringify({ t: 'say', text: 'I will bring the board game.', heard: true, who: 'other' }));
    await r.clock.advance(NOTE_PAUSE_MS);
    expect(m.log.heard).toEqual([]);
    expect(m.log.passes[0][0].voice).toBeUndefined();
  });
  it('within the conversation a short first line gathers the next lines of its voice, by the bar of the conversation', async () => {
    const s = await start([], [unit(1, 0, 0), unit(0, 0, 1), unit(0.45, 0.893, 0)]);
    await s.speak("Hi, I'm Leo.", 1.5);
    await s.speak('This smells amazing, what are we having?', 2);
    await s.speak("We just got back from the lake, the drive took forever.", 3);
    expect(s.log.heard).toHaveLength(2);
    const leo = s.log.heard[0].id;
    expect(s.log.again.map((a) => [a.id, a.secs > 4])).toEqual([[leo, true]]);
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.passes[0].map((l) => l.voice?.id)).toEqual([leo, s.log.heard[1].id, leo]);
  });

  it('a voice of the conversation that grows takes in another it now matches: one voice that was split, and its lines are the one voice\'s', async () => {
    const s = await start([], [unit(1, 0, 0), unit(0.35, 0.937, 0), unit(0.8, 0.395, 0.452)]);
    await s.speak("Hi, I'm Leo.", 1);
    await s.speak('Honestly, this lasagne is perfect.', 1.5);
    await s.speak('We just got back from the lake, the drive took forever, and the road was closed twice.', 6);
    const [first, second] = s.log.heard.map((h) => h.id);
    expect(s.log.folds.map(([into, from]) => [into, from])).toEqual([[first, second]]);
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.passes[0].map((l) => l.voice?.id)).toEqual([first, first, first]);
  });
  it('a session that knows voices wakes the embedder as it starts, once; one with voices off does not', async () => {
    for (const on of [true, false]) {
      const m = memory([]);
      const open = (): Memory => { const mem = m.open(); return { ...mem, prints: async () => ({ on, known: [], heard: [], kept: [] }) }; };
      let woken = 0;
      const quiet: SocketLike = { send() {}, close() {}, addEventListener() {} };
      const r = await rig({ anthropic: fakeAnthropic([{ words: ['Skip.'] }]), hello: HELLO, connect: async () => quiet, deps: { memory: open, keepAlive: () => {}, embed: async () => null, wakeEmbedder: () => { woken += 1; } } });
      await flush();
      await r.clock.advance(NOTE_PAUSE_MS);
      expect(woken).toBe(on ? 1 : 0);
    }
  });
});
