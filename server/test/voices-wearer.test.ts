// The wearer's own print: made from the voice he taught (known by a hash of the clip, never by the clip), grown from his lines, and
// forgotten with his voice. A line counted as another voice's that is his is his; one counted as his that is clearly not his is, for
// learning and the notes only, another voice's line. What a line does, and who may write or send, never moves.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { NOTE_PAUSE_MS } from '../src/engine/session';
import type { Memory } from '../src/memory/memory';
import type { Heard } from '../src/memory/notes';
import type { Prints } from '../src/memory/prints';
import type { SocketLike } from '../src/stt/scribe';
import { fakeAnthropic, flush, type JevScript } from './fakes';
import { rig } from './session-rig';

const ME = 'AbCdEfGhIjKlMnOpQrStUv12';
const HELLO = JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [], arrived: true, me: ME });
const CLIP = `${'AQEB'.repeat(85_333)}AQ==`;    // eight seconds
const CLIP2 = `${'AgIC'.repeat(85_333)}Ag==`;   // another eight seconds
const unit = (...xs: number[]) => Float32Array.from(xs).map((x) => x / Math.hypot(...xs));
const HIM = unit(1, 0, 0);
const TELL_MIA: JevScript['judge'] = { for_fidget: 0.97, verb: 'tell', person: 's_mia' };
const QUIET: JevScript['judge'] = { for_fidget: 0.1, verb: 'none', person: 'none' };

interface Given { wearer?: { print: Float32Array; secs: number; hash: string } | null; on?: boolean; prints?: (Float32Array | null)[]; embed?: boolean; judge?: JevScript['judge'] }

async function start(g: Given = {}) {
  const log = {
    taught: [] as [string, number][], grown: [] as number[], forgot: 0, heard: [] as { id: string; line: string }[], again: [] as string[],
    passes: [] as Heard[][],
  };
  const state: Prints = { on: g.on ?? true, known: [], heard: [], kept: [], wearer: g.wearer ?? null };
  const open = (): Memory => ({
    seed: async () => {}, state: async () => ({ notes: [], on: true, name: null }),
    note: async (lines) => { log.passes.push(lines); return []; },
    recall: async () => [], about: async () => [], forget: async () => {}, remember: async () => {}, rename: async () => {},
    prints: async () => state, printsOn: async () => {},
    heardVoice: async (id, line) => { log.heard.push({ id, line }); },
    again: async (id) => { log.again.push(id); },
    fold: async () => {},
    teachWearer: async (hash, _print, secs) => { log.taught.push([hash, secs]); },
    growWearer: async (_print, secs) => { log.grown.push(secs); },
    forgetWearer: async () => { log.forgot += 1; },
  });
  const queue = [...(g.prints ?? [])];
  let embedded = 0;
  const anthropic = fakeAnthropic([{ words: ['Running late, sorry!'] }]);
  const quiet: SocketLike = { send() {}, close() {}, addEventListener() {} };
  const r = await rig({
    anthropic, hello: HELLO, jev: { judge: g.judge ?? QUIET }, connect: async () => quiet,
    deps: { memory: open, keepAlive: () => {}, ...(g.embed === false ? {} : { embed: async () => { embedded += 1; return queue.shift() ?? null; } }) },
  });
  await flush();
  const settle = async () => { for (let i = 0; i < 20; i += 1) await flush(); };
  const speak = async (text: string, who: 'self' | 'other', secs = 2) => {
    await r.session.onText(JSON.stringify({ t: 'voice', who }));
    for (let i = 0; i < secs * 10; i += 1) {
      const frame = new Uint8Array(3200);
      const v = new DataView(frame.buffer);
      for (let k = 0; k < 1600; k += 1) v.setInt16(k * 2, Math.round(5000 * Math.sin((i * 1600 + k) / 9)), true);
      r.session.onAudio(frame);
      await r.clock.advance(100);
    }
    void r.session.heard(text, true, who);
    await settle();
  };
  return { ...r, log, speak, settle, writer: anthropic.calls, embedded: () => embedded, teach: async (clip: string | null) => { await r.session.onText(JSON.stringify(clip === null ? { t: 'clip' } : { t: 'clip', pcm: clip })); await settle(); } };
}

const LONG = { print: HIM, secs: 8, hash: 'h' };

describe('his print from the voice he taught', () => {
  it('a clip makes his print, kept by a hash of the clip, once: the same clip again makes nothing, another makes a new one, none forgets it', async () => {
    const s = await start({ prints: [HIM, unit(0, 1, 0)] });
    await s.teach(CLIP);
    expect(s.log.taught).toHaveLength(1);
    const [hash, secs] = s.log.taught[0];
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(secs).toBeCloseTo(8, 0);
    await s.teach(CLIP);
    expect(s.log.taught).toHaveLength(1);
    await s.teach(CLIP2);
    expect(s.log.taught).toHaveLength(2);
    expect(s.log.taught[1][0]).not.toBe(hash);
    await s.teach(null);
    expect(s.log.forgot).toBe(1);
  });

  it('a memory that has his print of this clip already makes none again', async () => {
    const first = await start({ prints: [HIM] });
    await first.teach(CLIP);
    const hash = first.log.taught[0][0];
    const s = await start({ wearer: { print: HIM, secs: 8, hash }, prints: [HIM] });
    await s.teach(CLIP);
    expect(s.log.taught).toEqual([]);
    expect(s.embedded()).toBe(0);
  });
});

describe('his lines', () => {
  it('a line counted as his and surely him grows his print; nothing else is made of it', async () => {
    const s = await start({ wearer: LONG, prints: [HIM, unit(0.9, 0.436, 0)] });
    await s.teach(CLIP);
    await s.speak('I finally booked the flights for March.', 'self');
    expect(s.log.grown).toHaveLength(1);
    expect(s.log.grown[0]).toBeGreaterThan(9);
    expect(s.log.heard).toEqual([]);
  });

  it('a line counted as his and clearly not his (a host that tags no voice) is, for learning and notes, another voice\'s line', async () => {
    const s = await start({ wearer: LONG, prints: [HIM, unit(0.2, 0, 0.98)] });
    await s.teach(CLIP);
    await s.speak("Hi, I'm Leo, it's so nice to finally meet you.", 'self', 3);
    expect(s.log.heard.map((h) => h.line)).toEqual(["Hi, I'm Leo, it's so nice to finally meet you."]);
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.passes[0][0]).toMatchObject({ who: 'other', voice: { id: s.log.heard[0].id, name: null } });
  });

  it('not when the line is short, his print thin, or the line only somewhat unlike him: then it stays his', async () => {
    for (const g of [{ wearer: LONG, secs: 1.2, p: unit(0.2, 0, 0.98) }, { wearer: { ...LONG, secs: 5 }, secs: 3, p: unit(0.2, 0, 0.98) }, { wearer: LONG, secs: 3, p: unit(0.4, 0, 0.917) }]) {
      const s = await start({ wearer: g.wearer, prints: [g.wearer.secs >= 6 ? HIM : null, g.p] });
      await s.teach(CLIP);
      await s.speak('This pasta is great, thank you.', 'self', g.secs);
      await s.clock.advance(NOTE_PAUSE_MS);
      expect(s.log.heard).toEqual([]);
      expect(s.log.passes[0][0]).toEqual(expect.objectContaining({ who: 'self' }));
      expect(s.log.passes[0][0].voice).toBeUndefined();
    }
  });

  it('a line counted as another voice\'s that reaches his bar is his: no voice is made of it, and the pass has it as his', async () => {
    const s = await start({ wearer: LONG, prints: [HIM, unit(0.9, 0.436, 0)] });
    await s.teach(CLIP);
    await s.speak('Lisbon, and then the train up to Porto.', 'other');
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.heard).toEqual([]);
    expect(s.log.again).toEqual([]);
    expect(s.log.passes[0][0]).toEqual({ who: 'self', text: 'Lisbon, and then the train up to Porto.', at: expect.any(Number) });
  });
});

describe('what never moves', () => {
  it('a line of his, and one clearly not his, do the same with his print as without: the same events and the same writer requests', async () => {
    for (const [p, text] of [[unit(0.9, 0.436, 0), "Tell Mia I'm ten minutes late."], [unit(0.2, 0, 0.98), "Tell Mia I'm running late, would you?"]] as const) {
      const runs: { events: ServerEvent[]; writer: string }[] = [];
      for (const wearer of [null, LONG]) {
        // Without: the clip gives no print. With: his print, from the clip.
        const s = await start({ wearer, prints: [wearer === null ? null : HIM, p], judge: TELL_MIA });
        await s.teach(CLIP);
        await s.speak(text, 'self', 2);
        await s.clock.advance(3_000);
        runs.push({ events: s.events.filter((e) => e.t !== 'prints'), writer: JSON.stringify(s.writer) });
      }
      expect(runs[1].writer).toBe(runs[0].writer);
      expect(runs[1].events).toEqual(runs[0].events);
      expect(runs[0].events.map((e) => e.t)).toContain('draft');
    }
  });

  it('with no voice taught, with voices off, or with no embedder: no line of his is embedded', async () => {
    const none = await start({ wearer: LONG });
    await none.speak('I finally booked the flights for March.', 'self');
    expect(none.embedded()).toBe(0);
    const off = await start({ wearer: LONG, on: false, prints: [HIM] });
    await off.teach(CLIP);
    await off.speak('I finally booked the flights for March.', 'self');
    expect(off.embedded()).toBe(0);
    const nothing = await start({ wearer: LONG, embed: false });
    await nothing.teach(CLIP);
    await nothing.speak('I finally booked the flights for March.', 'self');
    expect(nothing.log.grown).toEqual([]);
  });
});
