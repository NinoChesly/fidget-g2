// A draft that leaves the lens while her newer message stands on it comes back with that message above it: after a question's
// answer has had its time, and after a swipe up whose next chat gave no draft; a "Send it." then is read in its light.
import { describe, expect, it } from 'vitest';
import { readMs, type ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import { systemFor } from '../src/writer/prompts';
import { NOW, fakeAnthropic, fakeClock, flush, jevFetch, recorder, recordingInbox, type JevScript, type RecordingInbox } from './fakes';

const HELLO = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki' };
const typed = (text: string) => JSON.stringify({ t: 'say', text });
const heard = (text: string) => JSON.stringify({ t: 'say', text, heard: true, who: 'self' });
const drafts = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'draft' ? [e] : []));
const shown = (events: ServerEvent[]) => drafts(events).map((d) => [d.id, d.text, d.newer?.map((m) => m.text) ?? null]);

const CLOSE = 'Actually they close at 7, can you make it by 6:30?';
const TWENTY = "I'm about twenty minutes away.";
const MEET = 'By the station clock, at 17:40.';
const MEET_MS = readMs([MEET]) + 1_000;   // the answer's time on the lens: its time to read, and the second the lens takes
const TELL: JevScript['judge'] = { for_fidget: 0.97, verb: 'tell', person: 's_mia' };
const JONAS_ASK: JevScript['judge'] = { for_fidget: 0.98, verb: 'ask', person: 's_jonas', sends: 0.05, drops: 0.05, edits: 0.05 };
const SENDS: JevScript['judge'] = { for_fidget: 0.9, verb: 'none', person: 'none', sends: 0.9 };

type Given = JevScript & { lines: { words: string[] }[]; confirm?: string; arrive: { chat: string; text: string; afterMs: number } };

async function rig(given: Given) {
  const script = { ...given };
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const anthropic = fakeAnthropic(script.lines, () => script.confirm);
  let inbox: RecordingInbox | null = null;
  let n = 0;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch: jevFetch(script), emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 1000, hedgeMs: 60_000, earlyCatch: false, jevAllowed: async () => true,
    makeInbox: () => { inbox = recordingInbox(clock.now, {}, { arrived: true, arrive: script.arrive }); return inbox; },
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
  };
  const session = new Session(deps);
  await session.onText(JSON.stringify(HELLO));
  const confirms = () => anthropic.calls.filter((c) => c.system === systemFor('confirm'));
  return { session, events, clock, script, confirms, get sends() { return inbox?.sends ?? []; } };
}

describe('a draft put away with her newer message on it comes back with it', () => {
  it('after a question\'s answer has had its time: the same draft, her message above it, and a "Send it." reads it', async () => {
    const s = await rig({
      judge: TELL, scan: { 'Meet by the station clock at 17:40': 0.95 },
      lines: [{ words: [`answers: 10\n${TWENTY}`] }, { words: [`from: 1\n${MEET}`] }],
      arrive: { chat: 's_mia', text: CLOSE, afterMs: 6_000 },
    });
    await s.session.onText(typed("Tell Mia I'm about twenty minutes away."));
    await s.clock.advance(6_000);
    expect(shown(s.events)).toEqual([['d1', TWENTY, null], ['d1', TWENTY, [CLOSE]]]);
    s.script.judge = JONAS_ASK;
    const mark = s.events.length;
    await s.session.onText(typed('What time did Jonas say to meet?'));
    await flush();
    expect(s.events.slice(mark).at(-1)).toMatchObject({ t: 'answer', text: MEET });
    await s.clock.advance(MEET_MS);
    const back = drafts(s.events.slice(mark));
    expect(back).toHaveLength(1);
    expect(back[0]).toMatchObject({ id: 'd1', text: TWENTY, answers: { text: 'Are you on your way?' }, newer: [{ text: CLOSE }] });
    expect(back[0].age).toBeGreaterThan(6_000);
    expect(s.events.some((e) => e.t === 'incoming')).toBe(false);
    s.script.judge = SENDS;
    s.script.confirm = 'Send.';
    await s.session.onText(heard('Send it.'));
    await flush();
    expect(JSON.stringify(s.confirms().at(-1)?.messages)).toContain(CLOSE);
    expect(s.events.filter((e) => e.t === 'sendit')).toEqual([{ t: 'sendit', id: 'd1' }]);
    await s.session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
    expect(s.sends).toEqual([{ chat: 's_mia', text: TWENTY, key: 'd1' }]);
  });

  it('after a swipe up whose next chat gave no draft: the same draft, her message above it, with its age', async () => {
    const KEY = 'The cabin key is under the blue pot by the door.';
    const s = await rig({
      judge: { for_fidget: 0.97, verb: 'tell', person: 'none' },
      lines: [{ words: ['answers: none\nRunning late, sorry!'] }, { words: ['Nothing to send.'] }],
      arrive: { chat: 's_sophia', text: KEY, afterMs: 3_000 },
    });
    await s.session.onText(heard('Tell Sofia I am late'));
    const [first] = drafts(s.events);
    expect(first.person).toMatchObject({ chat: 's_sophia', others: 1 });
    await s.clock.advance(3_000);
    expect(drafts(s.events).at(-1)).toMatchObject({ id: first.id, newer: [{ text: KEY }] });
    const mark = s.events.length;
    await s.session.onText('{"t":"other"}');
    const back = s.events.slice(mark).at(-1);
    expect(back).toMatchObject({ t: 'draft', id: first.id, text: 'Running late, sorry!', newer: [{ text: KEY }], age: 3_000 });
    await s.session.onText(JSON.stringify({ t: 'send', draft: first.id }));
    expect(s.sends).toEqual([{ chat: 's_sophia', text: 'Running late, sorry!', key: first.id }]);
  });
});
