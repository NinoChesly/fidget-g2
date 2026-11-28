// His name, a pause, then the line. Speech to text ends a line where the speaker pauses, and people pause after a name: "Fidget, ...
// how far away is the moon?" came as his name alone, which woke him with who is waiting, and then a question he left dark. The
// wearer's next line that ends soon after his name alone is one line with it, said to him by name; and his name alone wakes him
// only once the wearer has been quiet after it, so the question is answered with no card of who is waiting before it.

import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { NAME_ALONE_WAIT_MS, NAME_NEXT_MS, NAME_QUIET_MS, NAME_WAKE_MAX_MS, Session, type SessionDeps } from '../src/engine/session';
import type { SocketLike } from '../src/stt/scribe';
import { NOW, fakeAnthropic, fakeClock, flush, jevFetch, recorder, recordingInbox, type JevScript } from './fakes';

type Options = JevScript & { lines?: { words: string[] }[] };

const HELLO = '{"t":"hello","v":1,"mode":"sample","listen":"always","zone":"Europe/Helsinki","picked":[]}';
const kinds = (events: ServerEvent[]) => events.map((e) => e.t);
const WORLD: JevScript = { judge: { named: 0.99, for_fidget: 0.3, verb: 'ask', person: 'none', about: 'world', answerable: 0.99 } };
const MOON = 'About 384,400 km.';
const WAITING = 'Mia is waiting on you.';
const NAMED = '«Fidget. How far away is the moon?»';

/** 100 ms of sound, 16 kHz and 16-bit: speech at a level far over the bar, or silence. */
function frame(loud: boolean): Uint8Array {
  const pcm = new Uint8Array(3200);
  const view = new DataView(pcm.buffer);
  if (loud) for (let i = 0; i < 1600; i += 1) view.setInt16(i * 2, i % 2 === 0 ? 4000 : -4000, true);
  return pcm;
}

function silentSocket(): SocketLike {
  return { send() {}, close() {}, addEventListener() {} };
}

async function sample(given: Options) {
  const script = { ...given };
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const fetch = jevFetch(script);
  const anthropic = fakeAnthropic(script.lines ?? [], () => undefined);
  let n = 0;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 100, hedgeMs: 60_000, earlyCatch: true, scores: false, jevAllowed: async () => true,
    makeInbox: () => recordingInbox(clock.now, {}),
    connect: async () => silentSocket(), sttKey: 'ek_test',
    stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.3 },
  };
  const session = new Session(deps);
  await session.onText(HELLO);
  events.length = 0;   // what the hello brought is not what these tests are about
  /** The wearer's sound for this long, in frames of 100 ms, the clock moving with it. */
  const sound = async (ms: number, loud: boolean) => {
    for (let at = 0; at < ms; at += 100) {
      session.onAudio(frame(loud));
      await clock.advance(100);
    }
  };
  const lines = () => fetch.jevCalls.map((c) => String(c.state.line));
  return { session, events, clock, fetch, anthropic, script, sound, lines };
}

describe('his name, a pause, then the line', () => {
  it('is one line said to him by name, and he never wakes with who is waiting: the wearer was speaking again when his name ended its line', async () => {
    const s = await sample({ ...WORLD, lines: [{ words: [MOON] }] });
    await s.sound(500, true);                            // "Fidget,"
    await s.sound(300, false);                           // the pause that ends a line
    await s.sound(200, true);                            // "How far ..." has begun when his name comes back as a line
    await s.session.heard('Fidget.', true);
    await s.sound(1_300, true);                          // "... away is the moon?"
    expect(s.events).toEqual([]);                        // nothing while the wearer speaks: no wake, far past the wait
    await s.sound(600, false);
    await s.session.heard('How far away is the moon?', true);
    await s.clock.advance(5_000);
    expect(kinds(s.events)).not.toContain('wake');
    expect(s.lines()).toContain(NAMED);
    expect(s.events.find((e) => e.t === 'catch')).toBeDefined();   // his card, as for any line said to him by name
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: MOON });
    expect(s.anthropic.calls).toHaveLength(1);           // who is waiting was never written
  });

  it('is joined, with no wake, when the wearer goes on inside the wait after a longer pause', async () => {
    const s = await sample({ ...WORLD, lines: [{ words: [MOON] }] });
    await s.sound(500, true);
    await s.sound(600, false);
    await s.session.heard('Fidget.', true);              // the wearer is still quiet: the short wait starts
    await s.sound(NAME_ALONE_WAIT_MS - 200, false);
    await s.sound(1_500, true);                          // they go on just before it is over
    expect(s.events).toEqual([]);
    await s.sound(700, false);
    await s.session.heard('How far away is the moon?', true);
    await s.clock.advance(5_000);
    expect(kinds(s.events)).not.toContain('wake');
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: MOON });
  });

  it('is joined after he woke too: the line takes the lens over, said to him by name', async () => {
    const s = await sample({ ...WORLD, lines: [{ words: [WAITING] }, { words: [MOON] }] });
    await s.session.heard('Fidget.', true);
    await s.clock.advance(NAME_ALONE_WAIT_MS);           // a long pause: he woke
    expect(s.events[0]).toEqual({ t: 'wake' });
    await s.clock.advance(2_000);
    await s.session.heard('How far away is the moon?', true);
    await s.clock.advance(5_000);
    expect(s.lines()).toContain(NAMED);
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: MOON });
  });

  it('is not joined once the time for it is over: that line is a line of its own', async () => {
    const s = await sample({ ...WORLD, lines: [{ words: [WAITING] }, { words: [MOON] }] });
    await s.session.heard('Fidget.', true);
    await s.clock.advance(NAME_NEXT_MS + 1);
    void s.session.heard('How far away is the moon?', true);   // not waited for: it may wait for his card to leave
    await s.clock.advance(5_000);
    expect(s.lines()).toContain('«How far away is the moon?»');
    expect(s.lines().some((l) => /fidget/i.test(l))).toBe(false);
  });
});

describe('his name alone', () => {
  it('wakes him once the wearer has been quiet for the wait, with who is waiting, and no judge is asked', async () => {
    const s = await sample({ lines: [{ words: [WAITING] }] });
    await s.sound(500, true);
    await s.sound(500, false);
    await s.session.heard('Fidget.', true);
    await s.sound(NAME_ALONE_WAIT_MS - 100, false);
    expect(s.events).toEqual([]);
    await s.sound(100, false);
    expect(s.events[0]).toEqual({ t: 'wake' });
    await s.clock.advance(1_000);
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: WAITING });
    expect(s.fetch.jevCalls).toHaveLength(0);
  });

  it('wakes him too when what follows is a fragment of one word, and the fragment is dropped', async () => {
    const s = await sample({ lines: [{ words: [WAITING] }] });
    await s.session.heard('Fidget.', true);
    await s.clock.advance(300);
    await s.session.heard('Uh.', true);
    await s.clock.advance(1_000);
    expect(s.events.filter((e) => e.t === 'wake')).toHaveLength(1);
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: WAITING });
    expect(s.fetch.jevCalls).toHaveLength(0);
  });

  it('said twice wakes him once', async () => {
    const s = await sample({ lines: [{ words: [WAITING] }] });
    await s.session.heard('Fidget.', true);
    await s.clock.advance(300);
    await s.session.heard('Fidget?', true);
    await s.clock.advance(3_000);
    expect(s.events.filter((e) => e.t === 'wake')).toHaveLength(1);
    expect(s.anthropic.calls).toHaveLength(1);
  });

  it('waits no longer than its longest wait while sound that is no line goes on', async () => {
    const s = await sample({ lines: [{ words: [WAITING] }] });
    await s.session.heard('Fidget.', true);
    await s.sound(NAME_WAKE_MAX_MS - 100, true);         // a loud room, and speech to text hears no line in it
    expect(s.events).toEqual([]);
    await s.sound(100, true);
    expect(s.events[0]).toEqual({ t: 'wake' });
  });

  it('wakes him once the wearer has been quiet long enough for their line to have come, when it never comes', async () => {
    const s = await sample({ lines: [{ words: [WAITING] }] });
    await s.session.heard('Fidget.', true);
    await s.sound(300, true);                            // a cough: its last frame is the moment the quiet starts
    await s.sound(NAME_QUIET_MS - 200, false);
    expect(s.events).toEqual([]);
    await s.sound(100, false);
    expect(s.events[0]).toEqual({ t: 'wake' });
  });

  it('is not held back, and not joined, by another voice going on after it', async () => {
    const s = await sample({ ...WORLD, lines: [{ words: [WAITING] }] });
    await s.session.heard('Fidget.', true);
    await s.clock.advance(200);
    await s.session.heard('So I told her to come along', false, 'other');
    await s.clock.advance(NAME_ALONE_WAIT_MS);
    expect(s.events[0]).toEqual({ t: 'wake' });
    await s.session.heard('So I told her to come along.', true, 'other');
    await s.clock.advance(3_000);
    expect(s.lines().some((l) => /fidget/i.test(l))).toBe(false);
  });
});
