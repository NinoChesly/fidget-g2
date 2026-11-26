// Promises in a session: the open ones the phone keeps (in memory only), a promise heard, in a message sent and in one that
// came in, no doubles, the answers about them, and a nudge that is a draft like any other: only a tap sends it.

import { describe, expect, it } from 'vitest';
import type { Pledge, ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import { SAMPLE_CHATS } from '../src/inbox/sample-data';
import { NOW, fakeAnthropic, fakeClock, jevFetch, recorder, recordingInbox, type JevScript, type RecordingInbox } from './fakes';

type Line = { words: string[]; hold?: boolean };
type Options = JevScript & { lines?: Line[]; hello?: Record<string, unknown> };

const HELLO = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [] };
const heard = (text: string, who: 'self' | 'other' = 'self') => JSON.stringify({ t: 'say', text, heard: true, who });
const typed = (text: string) => JSON.stringify({ t: 'say', text });
const of = <T extends ServerEvent['t']>(events: ServerEvent[], t: T) => events.flatMap((e) => (e.t === t ? [e as Extract<ServerEvent, { t: T }>] : []));
const kinds = (events: ServerEvent[]) => events.map((e) => e.t);
// The writer's four lines, as streamed: the first, then all of them. owed: whose it is, the writer's own reading (last-rules).
const THREE = (first: string, who: string, due: string, owed: 'wearer' | 'them' = 'them') => [first, `${first}\nwho: ${who}\ndue: ${due}\nowed: ${owed}`];

async function rig(given: Options = {}) {
  const script = { ...given };
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const fetch = jevFetch(script);
  const anthropic = fakeAnthropic(script.lines ?? [{ words: ['Skip.'] }]);
  let n = 0;
  let inbox: RecordingInbox | null = null;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 1000, hedgeMs: 60_000, jevAllowed: async () => true, earlyCatch: false,
    makeInbox: () => { inbox = recordingInbox(clock.now); return inbox; },
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test',
    stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
  };
  const session = new Session(deps);
  await session.onText(JSON.stringify({ ...HELLO, ...script.hello }));
  return { session, events, clock, anthropic, script: Object.assign(script, { calls: () => fetch.jevCalls }), get sends() { return inbox?.sends ?? []; } };
}

const PLEDGE_JUDGE = { for_fidget: 0.1, verb: 'none' as const, person: 'none', pledge: 0.9 };
const ANNA = { name: 'Anna Virtanen', network: 'telegram', chat: 's_anna', others: 0 };
const OWED: Pledge = { id: 'p1', text: 'Anna brings your charger back tomorrow.', mine: false, name: 'Anna', person: ANNA, due: '2026-11-25T09:00:00+02:00', at: '2026-11-24T17:00:00+02:00', from: 'message' };
const MINE: Pledge = { id: 'p2', text: 'Send Leo the deck by Friday.', mine: true, name: 'Leo', person: null, due: '2026-11-24T12:00:00+02:00', at: '2026-11-24T10:00:00+02:00', from: 'talk' };
const userText = (call: Record<string, unknown>) => ((call.messages as { content: string }[])[0]).content;

describe('a promise heard', () => {
  it('goes out as pledging, its words and the promise, and is not kept twice, even before the phone says so', async () => {
    const s = await rig({ judge: PLEDGE_JUDGE, again: { 'Call Mia back tonight.': 0.9 }, lines: [{ words: THREE('Call Mia back tonight.', 'Mia', '2026-11-24T21:00') }] });
    await s.session.onText(heard("I'll call Mia back tonight."));
    expect(kinds(s.events).slice(2)).toEqual(['pledging', 'words', 'pledge']);
    const [p] = of(s.events, 'pledge');
    expect(p.pledge).toMatchObject({ text: 'Call Mia back tonight.', mine: true, person: { chat: 's_mia' }, due: '2026-11-24T21:00:00+02:00', from: 'talk' });
    await s.clock.advance(5_000);
    const before = s.events.length;
    await s.session.onText(heard("I'll call Mia back tonight, promise."));
    expect(of(s.events, 'pledge')).toHaveLength(1);
    expect(s.events.slice(before)).toEqual([]);   // the judge's reading came before its words: said again, it shows nothing
  });

  it('whether it is an open promise again is the judge\'s reading, asked beside the writer with the line and every open promise quoted', async () => {
    const s = await rig({ judge: PLEDGE_JUDGE, again: { 'Send Leo the deck by Friday.': 0.9 }, lines: [{ words: THREE('Get the deck to Leo before Friday.', 'Leo', 'none'), hold: true }] });
    await s.session.onText(JSON.stringify({ t: 'pledges', open: [MINE, OWED] }));
    const line = s.session.onText(heard("I'll get the deck to Leo before Friday."));
    await s.clock.advance(10);
    // The judge is asked while the writer still writes: nothing waits for it.
    const asked = s.script.calls().filter((c) => Object.keys(c.questions).some((k) => k.startsWith('again_')));
    expect(asked).toHaveLength(1);
    expect(asked[0].state.new).toBe('The viewer just said: «I\'ll get the deck to Leo before Friday.»');
    expect(Object.values(asked[0].questions).map((q) => q.instructions)).toEqual([
      expect.stringContaining('«Send Leo the deck by Friday.»'), expect.stringContaining('«Anna brings your charger back tomorrow.»'),
    ]);
    s.anthropic.release();
    await line;
    expect(of(s.events, 'pledge')).toEqual([]);
  });

  it('another thing for the same person, read as another promise, is kept: no count of shared words decides it', async () => {
    const s = await rig({ judge: PLEDGE_JUDGE, again: { 'Send Leo the deck by Friday.': 0.04 }, lines: [{ words: THREE('Send Leo the contract by Friday.', 'Leo', 'none') }] });
    await s.session.onText(JSON.stringify({ t: 'pledges', open: [MINE] }));
    await s.session.onText(heard("I'll send Leo the contract by Friday."));
    expect(of(s.events, 'pledge')).toEqual([expect.objectContaining({ pledge: expect.objectContaining({ text: 'Send Leo the contract by Friday.' }) })]);
  });

  it('read as the same thing, but the other way round or for another person, is kept', async () => {
    const s = await rig({ judge: PLEDGE_JUDGE, again: { 'Send Leo the deck by Friday.': 0.95 }, lines: [{ words: THREE('Send Mia the deck by Friday.', 'Mia', 'none') }] });
    await s.session.onText(JSON.stringify({ t: 'pledges', open: [MINE] }));
    await s.session.onText(heard("I'll send Mia the deck by Friday."));
    expect(of(s.events, 'pledge')).toHaveLength(1);
  });

  it('a judge that fails keeps the promise: a double is better than a promise lost', async () => {
    const s = await rig({ judge: PLEDGE_JUDGE, lines: [{ words: THREE('Send Leo the deck by Friday.', 'Leo', 'none') }] });
    await s.session.onText(JSON.stringify({ t: 'pledges', open: [MINE] }));
    s.script.failAgain = true;
    await s.session.onText(heard("I'll send Leo the deck by Friday."));
    expect(of(s.events, 'pledge')).toHaveLength(1);
  });

  it('is dropped while a draft waits', async () => {
    const s = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, lines: [{ words: ['Running late!'] }, { words: THREE('Call Mia back tonight.', 'Mia', 'none') }] });
    await s.session.onText(typed('Tell Mia I am running late.'));
    expect(of(s.events, 'draft')).toHaveLength(1);
    s.script.judge = PLEDGE_JUDGE;
    await s.session.onText(heard("I'll call Mia back tonight."));
    expect(of(s.events, 'pledging')).toEqual([]);
    expect(of(s.events, 'pledge')).toEqual([]);
  });

  it('is never kept from a line still being written when the wearer goes off the record', async () => {
    const s = await rig({ judge: PLEDGE_JUDGE, lines: [{ words: THREE('Call Mia back tonight.', 'Mia', 'none'), hold: true }] });
    const line = s.session.onText(heard("I'll call Mia back tonight."));
    await s.clock.advance(10);
    await s.session.onText(JSON.stringify({ t: 'record', off: true }));
    s.anthropic.release();
    await line;
    await s.clock.advance(10);
    expect(of(s.events, 'pledging')).toEqual([]);
    expect(of(s.events, 'pledge')).toEqual([]);
  });
});

describe('the open promises the phone keeps', () => {
  it('answer what was promised, and the home card ends with what is due today', async () => {
    const s = await rig({ judge: { for_fidget: 0.9, verb: 'ask', person: 'none', about: 'promises' }, lines: [{ words: ['You owe Leo the deck by Friday.'] }, { words: ['Mia asks if you are on your way.'] }] });
    await s.session.onText(JSON.stringify({ t: 'pledges', open: [OWED, MINE] }));
    await s.session.onText(typed('What do I owe?'));
    const asked = userText(s.anthropic.calls[0]);
    expect(asked).toContain('«Send Leo the deck by Friday.»');
    expect(asked).toContain('«Anna brings your charger back tomorrow.»');
    expect(of(s.events, 'answer').at(-1)).toMatchObject({ text: 'You owe Leo the deck by Friday.', person: null, source: null });
    await s.clock.advance(20_000);
    await s.session.onText(JSON.stringify({ t: 'now' }));
    expect(of(s.events, 'answer').at(-1)?.text).toBe('Mia asks if you are on your way. Due today: Send Leo the deck by Friday.');
  });

  it('a list that is refused whole leaves the one held as it was', async () => {
    const s = await rig({ judge: { for_fidget: 0.9, verb: 'ask', person: 'none', about: 'promises' }, lines: [{ words: ['x'] }] });
    await s.session.onText(JSON.stringify({ t: 'pledges', open: [MINE] }));
    await s.session.onText(JSON.stringify({ t: 'pledges', open: [MINE, { ...MINE, text: '' }] }));
    await s.session.onText(typed('What do I owe?'));
    expect(userText(s.anthropic.calls[0])).toContain('«Send Leo the deck by Friday.»');
  });
});

describe('promises in messages', () => {
  it('a message the wearer sent is read for a promise after it is sent, with no pledging and nothing held up', async () => {
    const s = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna' }, lines: [{ words: ["I'll bring the board game tonight."] }, { words: THREE('Bring Anna the board game tonight.', 'Anna', '2026-11-24T21:00') }] });
    await s.session.onText(typed('Tell Anna I will bring the board game tonight.'));
    const [draft] = of(s.events, 'draft');
    await s.session.onText(JSON.stringify({ t: 'send', draft: draft.id }));
    await s.clock.advance(10);
    const after = kinds(s.events).slice(kinds(s.events).indexOf('sending'));
    expect(after.slice(0, 3)).toEqual(['sending', 'sent', 'pledge']);
    expect(of(s.events, 'pledging')).toEqual([]);
    expect(of(s.events, 'pledge')[0]).toMatchObject({ quiet: true, pledge: { text: 'Bring Anna the board game tonight.', mine: true, name: 'Anna', person: ANNA, from: 'sent' } });
    expect(userText(s.anthropic.calls[1])).toContain('In a message the wearer sent to «Anna Virtanen»: «I\'ll bring the board game tonight.»');
    expect(s.sends).toHaveLength(1);
  });

  it('a new message from someone picked: the incoming comes, then its promise, owed to the wearer', async () => {
    const reply = SAMPLE_CHATS.find((c) => c.chat === 's_anna')!.reply;
    const s = await rig({ hello: { picked: ['s_anna'] }, judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna' }, lines: [
      { words: ['See you at six!'] }, { words: ['Skip.'] }, { words: THREE('Anna brings your charger back tomorrow.', 'Anna', '2026-11-25T09:00', 'wearer'), hold: true },
    ] });
    await s.session.onText(typed('Tell Anna see you at six.'));
    await s.session.onText(JSON.stringify({ t: 'send', draft: of(s.events, 'draft')[0].id }));
    await s.clock.advance(5_000);
    // The reading is held: the new message is not.
    expect(of(s.events, 'incoming').map((e) => e.message.text)).toEqual([reply]);
    expect(of(s.events, 'pledge')).toEqual([]);
    s.anthropic.release();
    await s.clock.advance(10);
    expect(of(s.events, 'pledge')).toEqual([{ t: 'pledge', quiet: true, pledge: expect.objectContaining({ mine: false, name: 'Anna', person: ANNA, from: 'message', due: '2026-11-25T09:00:00+02:00' }) }]);
    expect(userText(s.anthropic.calls[2])).toContain(`In a message «Anna Virtanen» sent to the wearer: «${reply}»`);
  });

  it('a promise said out loud and then written in a message sent is one, by the judge\'s reading', async () => {
    const s = await rig({ judge: PLEDGE_JUDGE, again: { 'Bring Anna the board game tonight.': 0.95 }, lines: [
      { words: THREE('Bring Anna the board game tonight.', 'Anna', '2026-11-24T21:00') }, { words: ["I'll bring the board game tonight."] },
      { words: THREE('Bring Anna the board game tonight.', 'Anna', '2026-11-24T21:00') },
    ] });
    await s.session.onText(heard("I'll bring Anna the board game tonight."));
    expect(of(s.events, 'pledge')).toHaveLength(1);
    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_anna' };
    await s.clock.advance(20_000);
    await s.session.onText(typed('Tell Anna I will bring the board game tonight.'));
    await s.session.onText(JSON.stringify({ t: 'send', draft: of(s.events, 'draft')[0].id }));
    await s.clock.advance(10);
    const sent = s.script.calls().filter((c) => Object.keys(c.questions).some((k) => k.startsWith('again_')));
    expect(sent.at(-1)?.state.new).toBe('The viewer just sent «Anna Virtanen» this message: «I\'ll bring the board game tonight.»');
    expect(of(s.events, 'pledge')).toHaveLength(1);
  });

  it('a reading that fails is silent', async () => {
    const s = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna' }, lines: [{ words: ['On my way.'] }, { words: ['Bring', 'Bring Anna'] }] });
    await s.session.onText(typed('Tell Anna I am on my way.'));
    await s.session.onText(JSON.stringify({ t: 'send', draft: of(s.events, 'draft')[0].id }));
    await s.clock.advance(10);
    expect(kinds(s.events).slice(kinds(s.events).indexOf('sending'))).toEqual(['sending', 'sent']);
  });
});

describe('a nudge', () => {
  it('writes a draft to the person who promised, and only a send sends it', async () => {
    const s = await rig({ lines: [{ words: ['Hey Anna, any chance you could bring my charger back today?'] }] });
    await s.session.onText(JSON.stringify({ t: 'pledges', open: [OWED, MINE] }));
    await s.session.onText(JSON.stringify({ t: 'nudge', id: 'p1' }));
    const [draft] = of(s.events, 'draft');
    expect(draft).toMatchObject({ person: ANNA, text: 'Hey Anna, any chance you could bring my charger back today?' });
    expect(s.sends).toEqual([]);
    await s.session.onText(JSON.stringify({ t: 'send', draft: draft.id }));
    expect(s.sends).toEqual([{ chat: 's_anna', text: draft.text, key: draft.id }]);
  });

  it('for the wearer\'s own promise, one with nobody the inbox has, or one it does not hold: nothing is written', async () => {
    const s = await rig({ lines: [{ words: ['x'] }] });
    await s.session.onText(JSON.stringify({ t: 'pledges', open: [OWED, MINE, { ...OWED, id: 'p3', person: null }] }));
    for (const id of ['p2', 'p3', 'p9']) await s.session.onText(JSON.stringify({ t: 'nudge', id }));
    expect(of(s.events, 'dismiss')).toEqual([{ t: 'dismiss', why: 'dropped' }, { t: 'dismiss', why: 'dropped' }, { t: 'dismiss', why: 'dropped' }]);
    expect(s.anthropic.calls).toEqual([]);
  });
});

describe('a promise in another voice the judge is less sure of', () => {
  it('under same_talk 0.8 its writer is asked to keep it only when it is tied to the talk; at 0.8 and over, it is not', async () => {
    const TIE = 'Keep it only when it is tied to the talk';
    const s = await rig({ judge: { for_fidget: 0.1, verb: 'none', person: 'none' }, lines: [{ words: ['Skip.'] }, { words: THREE('They pay you back tomorrow.', 'none', 'none', 'wearer') }] });
    await s.session.onText(heard('The lights in here are so bright.'));
    s.script.judge = { ...PLEDGE_JUDGE, same_talk: 0.7 };
    await s.session.onText(heard("I'll lend you my notes tomorrow.", 'other'));
    expect(of(s.events, 'pledge')).toEqual([]);
    expect(of(s.events, 'pledging')).toEqual([]);
    await s.clock.advance(4_000);
    s.script.judge = { ...PLEDGE_JUDGE, same_talk: 0.85 };
    await s.session.onText(heard("Thanks, I'll pay you back tomorrow.", 'other'));
    expect(of(s.events, 'pledge').map((e) => e.pledge.mine)).toEqual([false]);
    const users = s.anthropic.calls.map(userText);
    expect(users.length).toBe(2);
    expect(users[0]).toContain(TIE);
    expect(users[1]).not.toContain(TIE);
    expect(users[1]).toContain('Keep this line only when it is said to the wearer');
  });
});

describe('what another voice may do with a promise', () => {
  it('a friend\'s line that a judge reads as a message to write and a promise: only a promise owed to the wearer, never a draft or a send', async () => {
    const s = await rig({ judge: { for_fidget: 0.1, verb: 'none', person: 'none' }, lines: [{ words: THREE('They text Mia that you are late.', 'none', 'none', 'wearer') }] });
    await s.session.onText(heard('We should go soon.'));
    expect(s.events.slice(2)).toEqual([]);
    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_mia', named: 0.95, pledge: 0.95, same_talk: 0.95 };
    await s.session.onText(heard("I'll text Mia that we're late.", 'other'));
    expect(kinds(s.events.slice(2))).toEqual(['pledging', 'words', 'pledge']);
    expect(of(s.events, 'draft')).toEqual([]);
    expect(of(s.events, 'pledge').map((e) => e.pledge.mine)).toEqual([false]);
    expect(s.sends).toEqual([]);
  });
});
