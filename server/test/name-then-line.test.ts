// His name, a pause, then the line. Speech to text ends a line where the speaker pauses, and people pause after a name: "Fidget, ...
// how far away is the moon?" came as his name alone, which wakes him with who is waiting, and then a question he left dark. So his
// name alone waits a moment: when the wearer goes on, what they say is one line with it, said to him by name; when they do not, he
// wakes as before.

import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { NAME_ALONE_WAIT_MS, Session, type SessionDeps } from '../src/engine/session';
import { NOW, fakeAnthropic, fakeClock, flush, jevFetch, recorder, recordingInbox, type JevScript } from './fakes';

type Options = JevScript & { words?: string[] };

const HELLO = '{"t":"hello","v":1,"mode":"sample","listen":"always","zone":"Europe/Helsinki","picked":[]}';
const kinds = (events: ServerEvent[]) => events.map((e) => e.t);
const judgeCalls = (f: ReturnType<typeof jevFetch>) => f.jevCalls.filter((c) => 'verb' in c.questions);
const WORLD: JevScript = { judge: { named: 0.99, for_fidget: 0.3, verb: 'ask', person: 'none', about: 'world', answerable: 0.99 } };
const MOON = 'About 384,400 km.';

async function sample(given: Options) {
  const script = { ...given };
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const fetch = jevFetch(script);
  const anthropic = fakeAnthropic([{ words: script.words ?? [] }], () => undefined);
  let n = 0;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 100, hedgeMs: 60_000, earlyCatch: true, scores: false, jevAllowed: async () => true,
    makeInbox: () => recordingInbox(clock.now, {}),
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test',
    stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.3 },
  };
  const session = new Session(deps);
  await session.onText(HELLO);
  events.length = 0;   // what the hello brought is not what these tests are about
  return { session, events, clock, fetch, anthropic, script };
}

describe('his name, a pause, then the line', () => {
  it('is one line said to him by name: the question is answered in his card, and he never wakes with who is waiting', async () => {
    const s = await sample({ ...WORLD, words: [MOON] });
    await s.session.heard('Fidget,', true);
    await flush();
    expect(s.events).toEqual([]);                        // his name alone waits: nothing yet
    expect(s.anthropic.calls).toHaveLength(0);
    await s.clock.advance(200);
    await s.session.heard('How far', false);             // the wearer went on inside the wait
    await s.clock.advance(1_500);                        // far past the wait: it no longer runs
    expect(kinds(s.events)).not.toContain('wake');
    await s.session.heard('How far away is the moon?', true);
    await flush();
    expect(kinds(s.events)).not.toContain('wake');
    expect(judgeCalls(s.fetch).length).toBeGreaterThan(0);
    expect(String(judgeCalls(s.fetch).at(-1)!.state.line)).toBe('«Fidget. How far away is the moon?»');
    expect(s.events.find((e) => e.t === 'catch')).toBeDefined();   // his card, as for any line said to him by name
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: MOON });
  });

  it('is joined when the whole line comes inside the wait with no words of it before', async () => {
    const s = await sample({ ...WORLD, words: [MOON] });
    await s.session.heard('Hey Fidget.', true);
    await s.clock.advance(NAME_ALONE_WAIT_MS - 100);
    await s.session.heard('How far away is the moon?', true);
    await s.clock.advance(5_000);
    expect(kinds(s.events)).not.toContain('wake');
    expect(String(judgeCalls(s.fetch).at(-1)!.state.line)).toBe('«Hey Fidget. How far away is the moon?»');
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: MOON });
  });
});

describe('his name alone', () => {
  it('wakes him once the wait is over, with who is waiting, and no judge is asked', async () => {
    const s = await sample({ words: ['Mia is waiting on you.'] });
    await s.session.heard('Fidget.', true);
    await s.clock.advance(NAME_ALONE_WAIT_MS - 1);
    expect(s.events).toEqual([]);
    await s.clock.advance(1);
    expect(s.events[0]).toEqual({ t: 'wake' });
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: 'Mia is waiting on you.' });
    expect(judgeCalls(s.fetch)).toHaveLength(0);
  });

  it('wakes him too when all that follows is a fragment of one word', async () => {
    const s = await sample({ words: ['Mia is waiting on you.'] });
    await s.session.heard('Fidget.', true);
    await s.clock.advance(300);
    await s.session.heard('Uh', false);
    await s.session.heard('Uh.', true);
    await flush();
    expect(s.events[0]).toEqual({ t: 'wake' });
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: 'Mia is waiting on you.' });
  });

  it('is not joined to a line that starts after the wait: he woke, and that line is a line of its own', async () => {
    const s = await sample({ ...WORLD, words: ['Mia is waiting on you.'] });
    await s.session.heard('Fidget.', true);
    await s.clock.advance(NAME_ALONE_WAIT_MS);
    expect(s.events[0]).toEqual({ t: 'wake' });
    await s.session.heard('How far away is the moon?', true);
    await s.clock.advance(5_000);
    expect(s.fetch.jevCalls.some((c) => /fidget/i.test(String(c.state.line)))).toBe(false);
  });

  it('is not held back by another voice going on after it', async () => {
    const s = await sample({ words: ['Mia is waiting on you.'] });
    await s.session.heard('Fidget.', true);
    await s.clock.advance(200);
    await s.session.heard('So I told her', false, 'other');
    await s.clock.advance(NAME_ALONE_WAIT_MS);
    expect(s.events[0]).toEqual({ t: 'wake' });
  });

  it('that waited is forgotten when the line after it never ends in time: a later line is not said to him by name', async () => {
    const s = await sample({ ...WORLD, words: [MOON] });
    await s.session.heard('Fidget.', true);
    await s.clock.advance(200);
    await s.session.heard('So', false);                  // the wearer went on, and speech to text never ended that line
    await s.clock.advance(60_000);
    await s.session.heard('How far away is the moon?', true);
    await s.clock.advance(5_000);
    expect(s.fetch.jevCalls.length).toBeGreaterThan(0);
    expect(s.fetch.jevCalls.some((c) => /fidget/i.test(String(c.state.line)))).toBe(false);
    expect(kinds(s.events)).not.toContain('wake');
  });
});
