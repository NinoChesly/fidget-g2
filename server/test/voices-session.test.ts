// The voices he knows, in a session: switched off, exactly as before for everything the lens does; on, nothing the lens does changes.
// Each line in another voice is matched in the background, its notes say whose it was, a voice heard first is held unnamed, and a
// known voice has no more power than a stranger's.
import { describe, expect, it } from 'vitest';
import type { KnownVoice, Note, ServerEvent } from '@fidget/shared';
import { NOTE_PAUSE_MS } from '../src/engine/session';
import type { Memory } from '../src/memory/memory';
import type { Heard, PassContext } from '../src/memory/notes';
import type { Prints } from '../src/memory/prints';
import type { SocketLike } from '../src/stt/scribe';
import { fakeAnthropic, flush, type JevScript } from './fakes';
import { rig } from './session-rig';

const ME = 'AbCdEfGhIjKlMnOpQrStUv12';
const hello = (over: Record<string, unknown> = {}) => JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [], arrived: true, me: ME, ...over });
const LEO: KnownVoice = { id: 'leo', name: 'Leo', about: 'Leo Salminen', at: '2026-11-30T17:05:00.000Z' };
const TELL_MIA: JevScript['judge'] = { for_fidget: 0.97, verb: 'tell', person: 's_mia' };
const QUIET: JevScript['judge'] = { for_fidget: 0.1, verb: 'none', person: 'none' };

/** What the embedder gives a line: the print of a kept voice by its id, a print like no voice kept (null), or nothing (undefined). */
type Match = string | null | undefined;
const unit = (i: number) => Float32Array.from({ length: 8 }, (_, k) => (k === i ? 1 : 0));
const PRINTS: Record<string, Float32Array> = { leo: unit(0), mia: unit(1) };
let fresh = 2;
const printFor = (m: Match): Float32Array | null => (m === undefined ? null : m === null ? unit((fresh = (fresh % 7) + 2)) : PRINTS[m]);

function fakeMemory(o: { on?: boolean; known?: KnownVoice[]; prints?: boolean; writes?: Note[][] } = {}) {
  const log = {
    passes: [] as { lines: Heard[]; ctx: PassContext }[], heard: [] as { id: string; line: string; secs: number }[], again: [] as { id: string; line: string; grows: boolean }[],
    on: [] as boolean[], unprint: [] as (string | undefined)[], whois: [] as [string, string][],
  };
  let state: Prints = {
    on: o.on ?? false, known: o.known ?? [], heard: [],
    kept: (o.known ?? []).map((k) => ({ id: k.id, name: k.name, print: PRINTS[k.id], secs: 4 })),
  };
  const writes = [...(o.writes ?? [])];
  const open = (): Memory => ({
    seed: async () => {},
    state: async () => ({ notes: [], on: true, name: null }),
    note: async (lines, ctx) => { log.passes.push({ lines, ctx }); return writes.shift() ?? []; },
    recall: async () => [],
    about: async () => [],
    forget: async () => {},
    remember: async () => {},
    rename: async () => {},
    ...(o.prints === false ? {} : {
      prints: async () => (state.on ? state : { on: false, known: [], heard: [], kept: [] }),
      printsOn: async (on: boolean) => { log.on.push(on); state = { ...state, on }; },
      heardVoice: async (id: string, line: string, _at: number, print: { print: Float32Array; secs: number }) => { log.heard.push({ id, line, secs: print.secs }); },
      again: async (id: string, line: string, _at: number, print?: { print: Float32Array; secs: number } | null) => { log.again.push({ id, line, grows: print != null }); },
      whois: async (id: string, name: string) => {
        log.whois.push([id, name]);
        state = { ...state, known: [...state.known, { id, name, about: null, at: '2026-11-30T17:05:00.000Z' }] };
      },
      unprint: async (id?: string) => { log.unprint.push(id); },
      restate: async (text: string, name: string) => text.replace(/^They pay/, `${name} pays`),
    }),
  });
  return { open, log, learn: (k: KnownVoice) => { state = { ...state, known: [...state.known, k] }; } };
}

function quietSocket(): SocketLike {
  return { send() {}, close() {}, addEventListener() {} };
}

async function start(o: Parameters<typeof fakeMemory>[0] & { hello?: string; matches?: Match[]; lines?: { words: string[] }[] } = {}) {
  const m = fakeMemory(o);
  const matches = [...(o.matches ?? [])];
  const asked: { bytes: number }[] = [];
  const anthropic = fakeAnthropic(o.lines ?? [{ words: ['Running late, sorry!'] }]);
  const r = await rig({
    anthropic, hello: o.hello ?? hello(),
    jev: { judge: QUIET },
    connect: async () => quietSocket(),
    deps: {
      memory: m.open, keepAlive: () => {},
      embed: async (line) => { asked.push({ bytes: line.length }); return printFor(matches.shift()); },
    },
  });
  await flush();
  let n = 0;
  /** A line spoken in this voice: a second and a half of its sound, then speech to text's whole line. */
  const speak = async (text: string, who: 'self' | 'other' = 'other') => {
    await r.session.onText(JSON.stringify({ t: 'voice', who }));
    for (let i = 0; i < 15; i += 1) {
      r.session.onAudio(new Uint8Array(3200).fill(who === 'self' ? 2 : 3));
      await r.clock.advance(100);
    }
    n += 1;
    void r.session.heard(text, true, who);
    await flush();
  };
  return { ...r, ...m, asked, speak, writer: anthropic.calls, send: (msg: object) => r.session.onText(JSON.stringify(msg)) };
}

const kinds = (events: ServerEvent[]) => events.map((e) => e.t);
const printsOf = (events: ServerEvent[]) => events.filter((e): e is Extract<ServerEvent, { t: 'prints' }> => e.t === 'prints');

describe('with voices off', () => {
  it('everything is as with a memory that keeps no voices: the same events, the same writer requests, no match, no prints event', async () => {
    const runs = [];
    for (const prints of [false, true]) {
      const s = await start({ prints, matches: [null, null] });
      await s.speak('Cold today, huh?');
      s.script.judge = TELL_MIA;
      await s.speak("Tell Mia I'm ten minutes late.", 'self');
      await s.clock.advance(3_000);
      s.script.judge = QUIET;
      await s.speak('They roast it here, I think.');
      await s.clock.advance(NOTE_PAUSE_MS);
      runs.push({ events: s.events, writer: JSON.stringify(s.writer), passes: s.log.passes, asked: s.asked });
    }
    expect(runs[0].writer).not.toBe('[]');
    expect(runs[1].writer).toBe(runs[0].writer);
    expect(runs[1].events).toEqual(runs[0].events);
    expect(runs[1].passes).toEqual(runs[0].passes);
    expect(runs[1].asked).toEqual([]);
    expect(kinds(runs[1].events)).not.toContain('prints');
    expect(runs[1].passes[0].ctx.prints).toBeUndefined();
    expect(runs[1].passes[0].lines.every((l) => l.voice === undefined)).toBe(true);
  });
});

describe('with voices on', () => {
  it('the phone is told the voices he knows right after his notes', async () => {
    const s = await start({ on: true, known: [LEO] });
    const k = kinds(s.events);
    expect(k.slice(0, 2)).toEqual(['ready', 'notes']);
    expect(k.indexOf('prints')).toBeGreaterThan(1);
    expect(printsOf(s.events)[0]).toEqual({ t: 'prints', on: true, known: [LEO], heard: [] });
  });

  it('a voice heard for the first time is held unnamed, and the pass is told the line was in it', async () => {
    const s = await start({ on: true, matches: [null] });
    await s.speak("Hi, I'm Leo, it's so nice to finally meet you all.");
    expect(s.asked).toEqual([{ bytes: expect.any(Number) }]);
    expect(s.asked[0].bytes).toBeGreaterThanOrEqual(32_000);
    await flush();
    expect(s.log.heard).toEqual([{ id: expect.any(String), line: "Hi, I'm Leo, it's so nice to finally meet you all.", secs: s.asked[0].bytes / 32_000 }]);
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.passes[0].ctx.prints).toBe(true);
    expect(s.log.passes[0].lines[0].voice).toEqual({ id: s.log.heard[0].id, name: null });
  });

  it('a known voice: the line is matched against it, its clip grows, the pass is told its name, and a name it learned is new on the phone', async () => {
    const s = await start({ on: true, known: [LEO], matches: ['leo'] });
    await s.speak("Don't forget, my birthday's the fourteenth of December.");
    await flush();
    expect(s.log.again).toEqual([{ id: 'leo', line: "Don't forget, my birthday's the fourteenth of December.", grows: true }]);
    s.learn({ id: 'mia', name: 'Mia', about: 'Mia Korhonen', at: '2026-11-30T17:06:00.000Z' });
    await s.clock.advance(NOTE_PAUSE_MS);
    await flush();
    expect(s.log.passes[0].lines[0].voice).toEqual({ id: 'leo', name: 'Leo' });
    expect(printsOf(s.events).at(-1)).toMatchObject({ learned: 'Mia' });
  });

  it('a voice he could not tell, or a line too short to hold: someone, and no voice is held', async () => {
    const s = await start({ on: true, known: [LEO], matches: [undefined] });
    await s.speak('Pass the salt, please.');
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.heard).toEqual([]);
    expect(s.log.passes[0].lines[0].voice).toBeUndefined();
  });

  it('the wearer\'s lines are never matched; off the record nothing is', async () => {
    const s = await start({ on: true, known: [LEO], matches: ['leo', 'leo'] });
    await s.speak('This pasta is great.', 'self');
    expect(s.asked).toEqual([]);
    await s.send({ t: 'record', off: true });
    await s.speak('Nobody hears this.');
    expect(s.asked).toEqual([]);
  });

  it('a known voice has no more power than a stranger: Leo\'s "Tell Mia I\'m running late" writes nothing', async () => {
    const s = await start({ on: true, known: [LEO], matches: ['leo'] });
    s.script.judge = TELL_MIA;
    await s.speak("Tell Mia I'm running late.");
    await s.clock.advance(5_000);
    expect(kinds(s.events)).not.toContain('draft');
    expect(kinds(s.events)).not.toContain('sending');
  });
});

describe('a promise in a voice he knows', () => {
  const PLEDGE: JevScript['judge'] = { for_fidget: 0.1, verb: 'none', person: 'none', pledge: 0.9, same_talk: 0.85 };
  const THEY = 'They pay you back tomorrow.';
  it('is Leo\'s once his voice is known: his name, his chat and his words, kept with no card of its own', async () => {
    const s = await start({ on: true, known: [LEO], matches: ['leo'], lines: [{ words: [THEY, `${THEY}\nwho: none\ndue: none\nowed: wearer`] }] });
    await s.speak('Dinner was great.', 'self');
    s.script.judge = PLEDGE;
    await s.speak("Thanks, I'll pay you back tomorrow.");
    await s.clock.advance(3_000);
    await flush();
    const pledges = s.events.filter((e): e is Extract<ServerEvent, { t: 'pledge' }> => e.t === 'pledge');
    expect(pledges).toHaveLength(2);
    expect(pledges[0].pledge).toMatchObject({ text: THEY, name: null, mine: false });
    expect(pledges[1]).toEqual({ t: 'pledge', quiet: true, pledge: { ...pledges[0].pledge, text: 'Leo pays you back tomorrow.', name: 'Leo', person: { name: 'Leo Salminen', network: expect.any(String), chat: expect.any(String), others: 0 } } });
    expect(kinds(s.events).filter((k) => k === 'pledging')).toHaveLength(1);
  });

  it('a voice he does not know: the promise stays as it was', async () => {
    const s = await start({ on: true, known: [LEO], matches: [null], lines: [{ words: [THEY, `${THEY}\nwho: none\ndue: none\nowed: wearer`] }] });
    await s.speak('Dinner was great.', 'self');
    s.script.judge = PLEDGE;
    await s.speak("Thanks, I'll pay you back tomorrow.");
    await s.clock.advance(3_000);
    await flush();
    expect(s.events.filter((e) => e.t === 'pledge')).toHaveLength(1);
  });
});

describe('the phone\'s switch and lists', () => {
  it('turning them on tells the phone; off tells it too, and then no line is matched', async () => {
    const s = await start({ on: false, matches: [null, null] });
    expect(printsOf(s.events)).toEqual([]);
    await s.send({ t: 'prints', on: true });
    await flush();
    expect(s.log.on).toEqual([true]);
    expect(printsOf(s.events).at(-1)).toMatchObject({ on: true });
    await s.speak('Hello there everyone.');
    expect(s.asked).toHaveLength(1);
    await s.send({ t: 'prints', on: false });
    await flush();
    expect(printsOf(s.events).at(-1)).toEqual({ t: 'prints', on: false, known: [], heard: [] });
    await s.speak('And hello again.');
    expect(s.asked).toHaveLength(1);
  });

  it('forget one voice, or all; the wearer names a voice: each goes to his memory and the phone hears the lists again', async () => {
    const s = await start({ on: true, known: [LEO] });
    await s.send({ t: 'unprint', id: 'leo' });
    await s.send({ t: 'unprint' });
    await s.send({ t: 'whois', id: 'v9', name: 'Sofia' });
    await flush();
    expect(s.log.unprint).toEqual(['leo', undefined]);
    expect(s.log.whois).toEqual([['v9', 'Sofia']]);
    expect(printsOf(s.events).at(-1)?.known.map((k) => k.name)).toContain('Sofia');
  });
});

describe('the script\'s clock', () => {
  it('on the sample inbox it moves the session\'s clock on, after the lines held are noted at their own time', async () => {
    const s = await start({ on: true, matches: [null] });
    await s.speak("Hi, I'm Leo.");
    await s.send({ t: 'clock', ms: 2 * 86_400_000 });
    await flush();
    expect(s.log.passes).toHaveLength(1);
    const first = s.log.passes[0].lines[0].at;
    await s.speak('Two days later.', 'self');
    await s.clock.advance(NOTE_PAUSE_MS);
    expect(s.log.passes[1].lines[0].at - first).toBeGreaterThanOrEqual(2 * 86_400_000);
  });

  it('on an account it does nothing', async () => {
    const s = await start({ on: true, hello: hello({ mode: 'account', cheslyKey: 'ck_live_abcdefghijklmnopqrstu' }) });
    await s.speak('One line here.', 'self');
    await s.send({ t: 'clock', ms: 2 * 86_400_000 });
    await s.speak('Another line here.', 'self');
    await s.clock.advance(NOTE_PAUSE_MS);
    const lines = s.log.passes.flatMap((p) => p.lines);
    expect(lines[lines.length - 1].at - lines[0].at).toBeLessThan(60_000);
  });
});
