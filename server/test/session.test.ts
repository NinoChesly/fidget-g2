import { systemFor } from '../src/writer/prompts';
import { describe, expect, it, vi } from 'vitest';
import { LIFE_MS, type ServerEvent } from '@fidget/shared';
import { AUDIO_REPORT_SECS, DRAFT_LIFE_MS, LENS_LIFE_MS, NAME_ALONE_WAIT_MS, SESSION_LIFE_MS, Session, type SessionDeps } from '../src/engine/session';
import { FOLLOW_MS } from '../src/engine/world';
import { InboxError, type Delivery } from '../src/inbox/types';
import type { Place } from '../src/live/place';
import { MET_URL } from '../src/live/weather';
import { keyterms, scribeUrl, type SocketLike } from '../src/stt/scribe';
import {
  NAMES, NOW, fakeAnthropic, fakeClock, flush, jevFetch, recorder, recordingInbox, settle,
  type InboxScript, type JevScript, type RecordingInbox,
} from './fakes';

// ---- a speech-to-text socket that records what it is sent ----

type Listener = (e: { data?: unknown }) => void;

function fakeSocket() {
  const listeners: Record<string, Listener[]> = {};
  const sock = {
    sent: [] as string[],
    closed: 0,
    send(data: string) { sock.sent.push(data); },
    close() { sock.closed += 1; },
    addEventListener(type: 'message' | 'close' | 'error', fn: Listener) { (listeners[type] ??= []).push(fn); },
    fire(type: 'message' | 'close' | 'error', data?: unknown) { for (const fn of listeners[type] ?? []) fn({ data }); },
    message(obj: unknown) { sock.fire('message', JSON.stringify(obj)); },
  };
  return sock satisfies SocketLike & Record<string, unknown>;
}

function fakeConnect() {
  const opened: { url: string; headers: Record<string, string>; sock: ReturnType<typeof fakeSocket> }[] = [];
  const connect = async (url: string, headers: Record<string, string>) => {
    const sock = fakeSocket();
    opened.push({ url, headers, sock });
    return sock;
  };
  return Object.assign(connect, { opened });
}

const STT = { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 } as const;
const frame = (n = 4) => new Uint8Array(n).fill(7);
const chunks = (sock: { sent: string[] }) => sock.sent.map((x) => JSON.parse(x) as { audio_base_64: string; commit: boolean });

// ---- the rig ----

type Line = { words: string[]; hold?: boolean };
type Options = JevScript & InboxScript & {
  place?: Place; met?: () => Response;   // live-answers: the rough place the session opened on, and the weather service's answer
  words?: string[]; lines?: Line[]; sampleOff?: boolean; callBudget?: number; earlyCatch?: boolean; scores?: boolean;
  jevAllowed?: (tokens: number) => Promise<boolean>; audioAllowed?: (secs: number) => Promise<boolean>; hello?: boolean | string;
} & { voiceSend?: boolean; confirm?: string };   // confirm: what the large model says of a line while a draft waits

// Nobody picked: the sample inbox's own new messages stay off the lens in these tests (see incoming.test.ts).
const HELLO = '{"t":"hello","v":1,"mode":"sample","listen":"always","zone":"Europe/Helsinki","picked":[]}';
const say = (text: string, heard?: boolean) => JSON.stringify(heard === undefined ? { t: 'say', text } : { t: 'say', text, heard });
const send = (draft: string) => JSON.stringify({ t: 'send', draft });
const kinds = (events: ServerEvent[]) => events.map((e) => e.t);
const drafts = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'draft' ? [e] : []));
const judgeCalls = (f: ReturnType<typeof jevFetch>) => f.jevCalls.filter((c) => 'verb' in c.questions);

/** The sample inbox's names as its chats come, most recent first: the speech hints' order. Jonas's new message puts him third. */
const BY_RECENT = ['Mia Korhonen', 'Anna Virtanen', 'Jonas Berg', 'Sophia Lind', 'Leo Salminen', 'Sofia Marin'];

async function sample(given: Options) {
  const script = { ...given };   // tests change the judge mid-way: each session gets its own copy
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const met = script.met;
  const fetch = jevFetch(script, met ? (async () => met()) as typeof globalThis.fetch : undefined);
  const anthropic = fakeAnthropic(script.lines ?? [{ words: script.words ?? [] }], () => script.confirm);
  const connect = fakeConnect();
  let inbox: RecordingInbox | null = null;
  let n = 0;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: script.sampleOff ?? false, callBudget: script.callBudget ?? 100, hedgeMs: 60_000, earlyCatch: script.earlyCatch ?? true, scores: script.scores ?? false,
    jevAllowed: script.jevAllowed ?? (async () => true),
    ...(script.audioAllowed ? { audioAllowed: script.audioAllowed } : {}),
    ...(script.voiceSend !== undefined ? { voiceSend: script.voiceSend } : {}),
    ...(script.place ? { place: script.place } : {}),
    makeInbox: () => { inbox = recordingInbox(clock.now, script); return inbox; },
    connect, sttKey: 'ek_test', stt: STT,
  };
  const session = new Session(deps);
  if (script.hello !== false) await session.onText(typeof script.hello === 'string' ? script.hello : HELLO);
  return {
    session, events, clock, fetch, anthropic, script, connect,
    get inboxSends() { return inbox?.sends ?? []; },
  };
}

const MIA_TELL: Options = { judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, words: ['Running ten minutes late, sorry!'] };

describe('a session', () => {
  it('says ready after a sample hello and ignores everything before it', async () => {
    const s = await sample({ ...MIA_TELL, hello: false });
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    await s.session.onText('{not json');
    await s.session.heard('Tell Mia I am late.', true);
    expect(s.events).toEqual([]);
    expect(s.fetch.jevCalls).toHaveLength(0);
    await s.session.onText(HELLO);
    expect(s.events.map((e) => e.t)).toEqual(['ready', 'chats']);
    expect(s.events[0]).toEqual({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
    await s.session.onText(HELLO.replace('always', 'hold'));
    expect(s.events).toHaveLength(2);
  });

  it('turns the sample inbox off with the switch', async () => {
    const s = await sample({ ...MIA_TELL, sampleOff: true });
    expect(s.events).toEqual([{ t: 'error', kind: 'off' }]);
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    expect(s.events).toHaveLength(1);
    expect(s.fetch.jevCalls).toHaveLength(0);
  });

  it('serves a second hello on the socket when the first was refused', async () => {
    const s = await sample({ ...MIA_TELL, sampleOff: true });
    await s.session.onText(HELLO);
    expect(s.events).toEqual([{ t: 'error', kind: 'off' }, { t: 'error', kind: 'off' }]);
    await s.session.onText(JSON.stringify({ t: 'hello', v: 1, mode: 'account', cheslyKey: 'ck_live_0123456789abcdef', listen: 'always', zone: 'Europe/Helsinki' }));
    expect(s.events.slice(2).map((e) => e.t)).toEqual(['ready', 'chats']);
    expect(s.events[2]).toEqual({ t: 'ready', v: 1, mode: 'account', listen: 'always', voices: 'all' });
    await s.session.onText(HELLO);
    expect(s.events).toHaveLength(4);
  });

  it('sends a draft only on send, with the draft id as the key, and says sent when the inbox does', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const draft = drafts(s.events)[0];
    expect(draft).toMatchObject({ text: 'Running ten minutes late, sorry!', person: { name: 'Mia Korhonen', chat: 's_mia' } });
    expect(s.inboxSends).toHaveLength(0);
    await s.session.onText(send(draft.id));
    expect(s.inboxSends).toEqual([{ chat: 's_mia', text: 'Running ten minutes late, sorry!', key: draft.id }]);
    expect(kinds(s.events.slice(-2))).toEqual(['sending', 'sent']);
    expect(s.events.at(-1)).toMatchObject({ t: 'sent', id: draft.id, sample: true, at: NOW.toISOString() });
    await s.session.onText(send(draft.id));                 // a second send of the same draft sends nothing
    expect(s.inboxSends).toHaveLength(1);
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
  });

  it('sends a reply he suggested only on send, and her message brought up to be answered sends nothing at all', async () => {
    const REPLY = { judge: { ...MIA_TELL.judge!, open_reply: 0.95 } };
    const s = await sample({ ...MIA_TELL, ...REPLY, words: ['answers: 10\nStuck in traffic, twenty minutes.'] });
    await s.session.onText(say('Reply to Mia.'));
    const draft = drafts(s.events)[0];
    expect(draft).toMatchObject({ suggested: true, answers: { text: 'Are you on your way?' } });
    await s.clock.advance(10_000);
    expect(s.inboxSends).toHaveLength(0);
    await s.session.onText(send(draft.id));
    expect(s.inboxSends).toEqual([{ chat: 's_mia', text: 'Stuck in traffic, twenty minutes.', key: draft.id }]);
    const none = await sample({ ...MIA_TELL, ...REPLY, words: ['answers: 10\nNothing to suggest.'] });
    await none.session.onText(say('Reply to Mia.'));
    await none.clock.advance(10_000);
    expect(kinds(none.events)).toContain('incoming');
    expect(none.inboxSends).toHaveLength(0);
  });

  it('never sends for an id it does not hold, or after a minute', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const draft = drafts(s.events)[0];
    await s.session.onText(send('other'));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    await s.clock.advance(DRAFT_LIFE_MS + 1);
    await s.session.onText(send(draft.id));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    expect(s.inboxSends).toEqual([]);
    expect(kinds(s.events)).not.toContain('sending');
  });

  it('waits for the network before saying sent, and says failed when it does not come', async () => {
    const queued: Delivery = { status: 'queued', certain: true };
    const s = await sample({ ...MIA_TELL, deliveries: [queued, queued, { status: 'sent', certain: true }] });
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const sending = s.session.onText(send(drafts(s.events)[0].id));
    await s.clock.advance(500);
    expect(s.events.at(-1)).toMatchObject({ t: 'sending' });
    await s.clock.advance(500);
    await sending;
    expect(s.events.at(-1)).toMatchObject({ t: 'sent', at: new Date(NOW.getTime() + 1000).toISOString() });

    const late = await sample({ ...MIA_TELL, deliveries: [queued] });
    await late.session.onText(say('Tell Mia I am ten minutes late.'));
    const id = drafts(late.events)[0].id;
    const waiting = late.session.onText(send(id));
    await late.clock.advance(4_999);
    expect(late.events.at(-1)).toMatchObject({ t: 'sending' });
    await late.clock.advance(1);
    await waiting;
    expect(late.events.at(-1)).toEqual({ t: 'failed', id, certain: false });

    const bad = await sample({ ...MIA_TELL, deliveries: [queued, { status: 'failed', certain: true }] });
    await bad.session.onText(say('Tell Mia I am ten minutes late.'));
    const badId = drafts(bad.events)[0].id;
    const failing = bad.session.onText(send(badId));
    await bad.clock.advance(500);
    await failing;
    expect(bad.events.at(-1)).toEqual({ t: 'failed', id: badId, certain: true });
  });

  it('reports the send limit', async () => {
    const s = await sample({ ...MIA_TELL, fail: { send: new InboxError('limit', 40) } });
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    await s.session.onText(send(drafts(s.events)[0].id));
    expect(s.events.at(-1)).toEqual({ t: 'error', kind: 'send_limit', retryIn: 40 });
    expect(s.inboxSends).toHaveLength(1);

    for (const [err, kind] of [[new InboxError('scope'), 'chesly_key'], [new InboxError('key'), 'chesly_key'], [new InboxError('plan'), 'chesly_plan']] as const) {
      const r = await sample({ ...MIA_TELL, fail: { send: err } });
      await r.session.onText(say('Tell Mia I am ten minutes late.'));
      await r.session.onText(send(drafts(r.events)[0].id));
      expect(r.events.at(-1)).toEqual({ t: 'error', kind });
    }
    const down = await sample({ ...MIA_TELL, fail: { send: new InboxError('down') } });
    await down.session.onText(say('Tell Mia I am ten minutes late.'));
    const id = drafts(down.events)[0].id;
    await down.session.onText(send(id));
    expect(down.events.at(-1)).toEqual({ t: 'failed', id, certain: false });
  });

  it('cancels the first turn when a second line comes', async () => {
    const s = await sample({ ...MIA_TELL, lines: [{ words: ['First line.'], hold: true }, { words: ['Second line.'] }] });
    const first = s.session.onText(say('Tell Mia I am ten minutes late.'));
    for (let i = 0; i < 50 && s.anthropic.calls.length === 0; i += 1) await settle();
    expect(s.anthropic.calls).toHaveLength(1);
    await s.session.onText(say('Tell Mia I am twenty minutes late.'));
    s.anthropic.release();
    await first;
    await flush();
    const all = drafts(s.events);
    expect(all).toHaveLength(1);
    expect(all[0].text).toBe('Second line.');
    expect(s.events.some((e) => e.t === 'words' && e.text === 'First line.')).toBe(false);
  });

  it('carries the person on the lens into the next line for 30 seconds', async () => {
    const s = await sample({
      judge: { for_fidget: 0.97, verb: 'ask', person: 's_sophia' },
      scan: { 'The venue is the old boathouse on Rantatie, doors at seven': 0.9 },
      words: ['The old boathouse on Rantatie.'],
    });
    await s.session.onText(say('What did Sophia say about the venue?'));
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', person: { name: 'Sophia Lind' } });
    expect(judgeCalls(s.fetch)[0].state.lens).toBeUndefined();
    await s.session.onText(say('Tell her I will be there'));
    expect(judgeCalls(s.fetch)[1].state.lens).toBe('A card about «Sophia Lind» is on the lens.');
    await s.clock.advance(LENS_LIFE_MS + 1);
    await s.session.onText(say('Tell her I will be there'));
    expect(judgeCalls(s.fetch)[2].state.lens).toBeUndefined();
  });

  it('a typed question about anything answers with no person and leaves the person on the lens', async () => {
    const s = await sample({
      judge: { for_fidget: 0.97, verb: 'ask', person: 's_sophia' },
      scan: { 'The venue is the old boathouse on Rantatie, doors at seven': 0.9 },
      lines: [{ words: ['The old boathouse on Rantatie.'] }, { words: ['About 330 metres tall.'] }],
    });
    await s.session.onText(say('What did Sophia say about the venue?'));
    s.script.judge = { for_fidget: 0.2, verb: 'ask', person: 'none', about: 'world' };
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    expect(s.events.at(-1)).toEqual({ t: 'answer', text: 'About 330 metres tall.', person: null, source: null });
    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_sophia' };
    await s.session.onText(say('Tell her I will be there'));
    expect(judgeCalls(s.fetch)[2].state.lens).toBe('A card about «Sophia Lind» is on the lens.');
  });

  it('his name alone, heard while listening, reaches the turn once the wait for more is over', async () => {
    const s = await sample({ words: ['Mia is waiting on you.'] });
    await s.session.heard('Fidget.', true);
    await s.clock.advance(NAME_ALONE_WAIT_MS);
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: 'Mia is waiting on you.' });
    expect(judgeCalls(s.fetch)).toHaveLength(0);
  });

  it('moves to the next person on other(), and sends only the newest draft', async () => {
    const s = await sample({ judge: { for_fidget: 0.97, verb: 'tell', person: 'none' }, words: ['Running late, sorry!'] });
    await s.session.onText(say('Tell Sofia I am late'));
    const [first] = drafts(s.events);
    expect(first.person).toMatchObject({ name: 'Sophia Lind', others: 1 });
    await s.session.onText('{"t":"other"}');
    const second = drafts(s.events)[1];
    expect(second.person).toMatchObject({ name: 'Sofia Marin', chat: 's_sofia', others: 1 });
    expect(second.id).not.toBe(first.id);
    await s.session.onText(send(first.id));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    await s.session.onText(send(second.id));
    expect(s.inboxSends).toEqual([{ chat: 's_sofia', text: 'Running late, sorry!', key: second.id }]);
  });

  it('scratches on drop and on the spoken command', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const one = drafts(s.events)[0];
    await s.session.onText('{"t":"drop"}');
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    await s.session.onText(send(one.id));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });

    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const two = drafts(s.events)[1];
    s.script.judge = { for_fidget: 0.97, verb: 'scratch', person: 'none', drops: 0.95 };
    s.script.confirm = 'Drop.';
    await s.session.onText(say('Scratch that.'));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'scratched' });
    await s.session.onText(send(two.id));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    expect(s.inboxSends).toEqual([]);
  });

  it('goes off the record and back', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText('{"t":"record","off":true}');
    expect(s.events.at(-1)).toEqual({ t: 'offrecord', off: true });
    const count = s.events.length;
    await s.session.onText(say('Tell Mia I am ten minutes late.', true));
    await s.session.heard('Tell Mia I am ten', false);
    await s.session.heard('Tell Mia I am ten minutes late.', true);
    expect(s.events).toHaveLength(count);
    expect(s.fetch.jevCalls).toHaveLength(0);
    await s.session.onText('{"t":"record","off":false}');
    expect(s.events.at(-1)).toEqual({ t: 'offrecord', off: false });
    await s.session.onText(say('Tell Mia I am ten minutes late.', true));
    expect(drafts(s.events)).toHaveLength(1);

    s.script.judge = { for_fidget: 0.97, verb: 'off_record', person: 'none' };
    await s.session.heard('Go off the record.', true);
    expect(s.events.at(-1)).toEqual({ t: 'offrecord', off: true });
    const calls = s.fetch.jevCalls.length;
    await s.session.heard('Tell Mia I am ten minutes late.', true);
    expect(s.fetch.jevCalls).toHaveLength(calls);
  });

  it('changes the listening mode and says ready again', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText('{"t":"listen","mode":"hold"}');
    expect(s.events.at(-1)).toEqual({ t: 'ready', v: 1, mode: 'sample', listen: 'hold', voices: 'all' });
  });

  it('takes whose voices it may hear from hello, and changes it and says ready again', async () => {
    const s = await sample({ ...MIA_TELL, hello: HELLO.replace('"picked":[]', '"picked":[],"voices":"mine"') });
    expect(s.events[0]).toEqual({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'mine' });
    await s.session.onText('{"t":"voices","mode":"all"}');
    expect(s.events.at(-1)).toEqual({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
  });

  it('asks for a new session once the call budget is used and nothing is waiting', async () => {
    const s = await sample({ ...MIA_TELL, callBudget: 3 });
    await s.session.onText(say('Tell Mia I am ten minutes late.'));     // a judge and a write: two calls
    expect(kinds(s.events)).not.toContain('renew');
    await s.session.onText(say('Tell Mia I am twenty minutes late.'));  // four calls, but a draft waits
    expect(kinds(s.events)).not.toContain('renew');
    await s.session.onText(send(drafts(s.events)[1].id));
    expect(s.events.at(-1)).toMatchObject({ t: 'sent' });               // Mia's reply is owed: the sample inbox waits for it
    await s.clock.advance(5_000);
    // The first draft, put behind the second, is back once the sent card has stood: it waits, so no renew yet.
    expect(drafts(s.events).at(-1)).toMatchObject({ id: drafts(s.events)[0].id, age: expect.any(Number) });
    expect(kinds(s.events)).not.toContain('renew');
    await s.session.onText('{"t":"drop"}');
    expect(s.events.at(-1)).toMatchObject({ t: 'renew' });
    await s.session.onText('{"t":"drop"}');
    expect(s.events.filter((e) => e.t === 'renew')).toHaveLength(1);
  });

  it('asks for a new session when a waiting draft runs out', async () => {
    const s = await sample({ ...MIA_TELL, callBudget: 2 });
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    expect(kinds(s.events)).not.toContain('renew');
    await s.clock.advance(DRAFT_LIFE_MS);
    expect(s.events.at(-1)).toMatchObject({ t: 'renew' });
  });

  it(`tells the meter of every ${AUDIO_REPORT_SECS} s of sample audio heard, and stops the session when the meter says no`, async () => {
    const secs: number[] = [];
    let allow = true;
    const s = await sample({ ...MIA_TELL, audioAllowed: async (n) => { secs.push(n); return allow; } });
    const second = new Uint8Array(32_000).fill(7);   // one second of 16 kHz, 16-bit audio
    for (let i = 0; i < AUDIO_REPORT_SECS - 1; i += 1) s.session.onAudio(second);
    await flush();
    expect(secs).toEqual([]);
    s.session.onAudio(second);
    await flush();
    expect(secs).toEqual([AUDIO_REPORT_SECS]);
    expect(s.events.filter((e) => e.t === 'error')).toEqual([]);
    allow = false;
    for (let i = 0; i < AUDIO_REPORT_SECS; i += 1) s.session.onAudio(second);
    await flush();
    expect(secs).toEqual([AUDIO_REPORT_SECS, AUDIO_REPORT_SECS]);
    expect(s.events.filter((e) => e.t === 'error')).toEqual([{ t: 'error', kind: 'off' }]);
    const sent = s.connect.opened[0].sock.sent.length;
    s.session.onAudio(second);
    expect(s.connect.opened[0].sock.sent).toHaveLength(sent);
  });

  it('counts no audio against the sample\'s meter on the wearer\'s own messages', async () => {
    const secs: number[] = [];
    const s = await sample({ ...MIA_TELL, audioAllowed: async (n) => { secs.push(n); return false; }, hello: HELLO.replace('"sample"', '"account","cheslyKey":"ck_live_0123456789abcdef0123"') });
    for (let i = 0; i < AUDIO_REPORT_SECS * 2; i += 1) s.session.onAudio(new Uint8Array(32_000));
    await flush();
    expect(secs).toEqual([]);
  });

  it(`asks for a new session once it has lived ${SESSION_LIFE_MS / 3_600_000} hours, as soon as nothing is going on`, async () => {
    const s = await sample(MIA_TELL);
    await s.clock.advance(SESSION_LIFE_MS - 1);
    expect(kinds(s.events)).not.toContain('renew');
    await s.clock.advance(1);
    expect(s.events.at(-1)).toMatchObject({ t: 'renew' });
  });

  it('stops a sample session when the daily Jev cap is reached', async () => {
    const tokens: number[] = [];
    const s = await sample({ ...MIA_TELL, tokens: 700, jevAllowed: async (t) => { tokens.push(t); return false; } });
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    await flush();
    expect(tokens).toEqual([700]);
    expect(s.events.filter((e) => e.t === 'error')).toEqual([{ t: 'error', kind: 'off' }]);
    const calls = s.fetch.jevCalls.length;
    await s.session.onText(say('Tell Mia I am twenty minutes late.'));
    expect(s.fetch.jevCalls).toHaveLength(calls);
  });

  it('runs a spoken line through the judge, and a held one without it', async () => {
    const s = await sample({ judge: { for_fidget: 0.2, verb: 'tell', person: 's_mia' }, words: ['On my way.'] });
    await s.session.heard('Tell Mia I am', false);
    await s.session.heard('Tell Mia I am on my way.', true);
    expect(drafts(s.events)).toHaveLength(0);
    await s.session.heard('Uh', true);
    expect(drafts(s.events)).toHaveLength(0);
    await s.session.onText('{"t":"hold","on":true}');
    await s.session.heard('Tell Mia I am on my way.', true);
    expect(drafts(s.events)).toHaveLength(1);
  });
  it('opens speech on the first audio frame, with the names as hints, and runs a turn on the committed text', async () => {
    const early = await sample({ ...MIA_TELL, hello: false });
    early.session.onAudio(frame());
    await flush();
    expect(early.connect.opened).toHaveLength(0);              // nothing before hello

    const s = await sample(MIA_TELL);
    s.session.onAudio(frame());
    s.session.onAudio(frame());                                 // arrives while the socket is still opening
    await flush();
    expect(s.connect.opened).toHaveLength(1);
    const { url, headers, sock } = s.connect.opened[0];
    expect(url).toBe(scribeUrl({ ...STT, keyterms: keyterms(BY_RECENT) }));
    expect(url).toContain('keyterms=Mia&keyterms=Mia+Korhonen');
    expect(headers).toEqual({ 'xi-api-key': 'ek_test' });
    s.session.onAudio(frame());
    expect(chunks(sock)).toEqual([0, 1, 2].map(() => ({ message_type: 'input_audio_chunk', audio_base_64: 'BwcHBw==', commit: false, sample_rate: 16000 })));

    sock.message({ message_type: 'partial_transcript', text: 'Tell Mia I am' });
    sock.message({ message_type: 'committed_transcript', text: 'Tell Mia I am ten minutes late.' });
    await flush();
    expect(drafts(s.events)).toHaveLength(1);
    expect(drafts(s.events)[0]).toMatchObject({ text: 'Running ten minutes late, sorry!', person: { chat: 's_mia' } });
    expect(judgeCalls(s.fetch).length).toBeGreaterThan(0);
    expect(s.connect.opened).toHaveLength(1);
  });

  it('commits when a hold ends', async () => {
    const s = await sample({ judge: { for_fidget: 0.2, verb: 'tell', person: 's_mia' }, words: ['On my way.'] });
    await s.session.onText('{"t":"hold","on":true}');
    s.session.onAudio(frame());
    await flush();
    const { sock } = s.connect.opened[0];
    expect(chunks(sock).map((c) => c.commit)).toEqual([false]);
    await s.session.onText('{"t":"hold","on":false}');
    expect(chunks(sock).map((c) => c.commit)).toEqual([false, true]);
    expect(chunks(sock).at(-1)!.audio_base_64).toBe('');
    // the committed text comes back after the hold ended, and still counts as a held line
    sock.message({ message_type: 'committed_transcript', text: 'Tell Mia I am on my way.' });
    await flush();
    expect(drafts(s.events)).toHaveLength(1);
    await s.session.onText('{"t":"hold","on":false}');        // no hold was on: nothing more to commit
    expect(chunks(sock)).toHaveLength(2);
  });

  it('hears nothing outside a hold when always listening is off', async () => {
    const s = await sample({ ...MIA_TELL, hello: HELLO.replace('always', 'hold') });
    s.session.onAudio(frame());
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(0);
    await s.session.onText('{"t":"hold","on":true}');
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(1);
    expect(chunks(s.connect.opened[0].sock)).toHaveLength(1);
    await s.session.onText('{"t":"hold","on":false}');
    s.session.onAudio(frame());
    expect(chunks(s.connect.opened[0].sock).map((c) => c.commit)).toEqual([false, true]);
  });

  it('closes speech after a minute of no audio and while off the record', async () => {
    const s = await sample(MIA_TELL);
    s.session.onAudio(frame());
    await flush();
    const first = s.connect.opened[0].sock;
    await s.clock.advance(59_000);
    s.session.onAudio(frame());
    await s.clock.advance(59_000);
    expect(first.closed).toBe(0);                               // each frame starts the minute again
    await s.clock.advance(1_000);
    expect(first.closed).toBe(1);
    expect(s.events.filter((e) => e.t === 'error')).toEqual([]);

    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(2);
    const second = s.connect.opened[1].sock;
    await s.session.onText('{"t":"record","off":true}');
    expect(second.closed).toBe(1);
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(2);                   // off the record: no audio leaves
    await s.session.onText('{"t":"record","off":false}');
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(3);
    s.session.close();
    expect(s.connect.opened[2].sock.closed).toBe(1);
  });

  it('a speech socket that had worked and closes is opened again without an error', async () => {
    const s = await sample(MIA_TELL);
    s.session.onAudio(frame());
    await flush();
    const { sock } = s.connect.opened[0];
    sock.message({ message_type: 'partial_transcript', text: 'Hmm' });
    sock.fire('close');
    await flush();
    expect(s.events.filter((e) => e.t === 'error')).toEqual([]);
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(2);
    expect(chunks(s.connect.opened[1].sock)).toHaveLength(1);

    // open for 3 seconds without a line also counts as having worked
    await s.clock.advance(3_000);
    s.connect.opened[1].sock.fire('close');
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(3);
    expect(s.events.filter((e) => e.t === 'error')).toEqual([]);
  });

  it('lets a line still coming in go when its speech socket closes, so a new message does not wait for it', async () => {
    const s = await sample({ ...MIA_TELL, hello: JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: ['s_mia'] }) });
    s.session.onAudio(frame());
    await flush();
    await s.clock.advance(19_000);
    s.connect.opened[0].sock.message({ message_type: 'partial_transcript', text: 'so anyway' });
    await s.clock.advance(2_000);
    expect(s.events.filter((e) => e.t === 'incoming')).toEqual([]);
    s.connect.opened[0].sock.fire('close');
    await flush();
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming', person: { chat: 's_mia' } });
  });

  it('waits before opening speech to text again', async () => {
    const s = await sample(MIA_TELL);
    const errors = () => s.events.filter((e) => e.t === 'error');
    s.session.onAudio(frame());
    await flush();
    s.connect.opened[0].sock.message({ message_type: 'error', error: 'server busy' });
    s.connect.opened[0].sock.fire('close');
    await flush();
    expect(errors()).toEqual([{ t: 'error', kind: 'speech' }]);
    expect(s.connect.opened[0].sock.closed).toBe(1);
    for (let t = 0; t < 1_900; t += 100) {
      s.session.onAudio(frame());
      await s.clock.advance(100);
    }
    expect(s.connect.opened).toHaveLength(1);                   // 1.9 s: nothing opened, the frames are dropped
    await s.clock.advance(100);
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(2);                   // 2 s: opens again
    s.connect.opened[1].sock.message({ message_type: 'error', error: 'server busy' });
    await flush();
    expect(errors()).toHaveLength(2);
    await s.clock.advance(3_900);
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(2);                   // the second wait is 4 s
    await s.clock.advance(100);
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(3);
    expect(errors()).toHaveLength(2);                           // one error per failed open
  });

  it('the wait starts over once speech to text has worked', async () => {
    const s = await sample(MIA_TELL);
    const fail = (i: number) => s.connect.opened[i].sock.message({ message_type: 'error', error: 'x' });
    s.session.onAudio(frame());
    await flush();
    fail(0);                                                    // wait 2 s, the next would be 4 s
    await s.clock.advance(2_000);
    s.session.onAudio(frame());
    await flush();
    s.connect.opened[1].sock.message({ message_type: 'partial_transcript', text: 'Hmm' });
    s.connect.opened[1].sock.fire('close');                     // had worked: no wait
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(3);
    fail(2);
    await s.clock.advance(1_900);
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(3);
    await s.clock.advance(100);
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened).toHaveLength(4);                   // 2 s again, not 4
  });

  it('a line that is not for Fidget leaves the waiting draft', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const d1 = drafts(s.events)[0];
    const mark = s.events.length;
    s.script.judge = { for_fidget: 0.2, verb: 'tell', person: 's_leo' };
    await s.session.heard('Leo, pass me that salt please.', true);
    expect(s.events).toHaveLength(mark);
    await s.session.onText(send(d1.id));
    expect(kinds(s.events.slice(mark))).toEqual(['sending', 'sent']);
  });

  it("says the judge's score for his name only when scores are on, and a line not for Fidget still leaves the waiting draft", async () => {
    const off = await sample(MIA_TELL);
    await off.session.onText(say('Tell Mia I am ten minutes late.'));
    expect(kinds(off.events)).not.toContain('judged');
    const s = await sample({ ...MIA_TELL, scores: true });
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const d1 = drafts(s.events)[0];
    expect(s.events.filter((e) => e.t === 'judged')).toEqual([{ t: 'judged', named: 0.1, for_fidget: 0.97, answerable: 0.1, same_talk: null, follows: null, pledge: 0.1 }]);
    const mark = s.events.length;
    s.script.judge = { for_fidget: 0.2, verb: 'tell', person: 's_leo', named: 0.3 };
    await s.session.heard('Leo, pass me that salt please.', true);
    expect(s.events.slice(mark)).toEqual([{ t: 'judged', named: 0.3, for_fidget: 0.2, answerable: 0.1, same_talk: null, follows: null, pledge: 0.1 }]);
    await s.session.onText(send(d1.id));
    expect(kinds(s.events.slice(mark + 1))).toEqual(['sending', 'sent']);
  });

  it('a spoken line whose judge fails leaves the waiting draft', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const d1 = drafts(s.events)[0];
    const mark = s.events.length;
    s.script.throws = new Error('jev is down');
    await s.session.heard('Leo, pass me that salt please.', true);
    expect(s.events).toHaveLength(mark);
    delete s.script.throws;
    await s.session.onText(send(d1.id));
    expect(kinds(s.events.slice(mark))).toEqual(['sending', 'sent']);
  });

  it('a line that is not for Fidget does not stop the line in flight', async () => {
    const s = await sample({
      judge: { for_fidget: 0.97, verb: 'ask', person: 's_sophia' },
      scan: { 'The venue is the old boathouse on Rantatie, doors at seven': 0.9 },
      lines: [{ words: ['The old boathouse on Rantatie.'], hold: true }],
    });
    const asking = s.session.onText(say('What did Sophia say about the venue?'));
    for (let i = 0; i < 50 && s.anthropic.calls.length === 0; i += 1) await settle();
    expect(s.anthropic.calls).toHaveLength(1);
    s.script.judge = { for_fidget: 0.2, verb: 'none', person: 'none' };
    await s.session.heard('Leo, pass me that salt please.', true);
    s.anthropic.release();
    await asking;
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: 'The old boathouse on Rantatie.' });
  });

  it('a line for Fidget replaces the waiting draft', async () => {
    const s = await sample({ ...MIA_TELL, lines: [{ words: ['Ten minutes late!'] }, { words: ['Twenty minutes late!'] }] });
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const d1 = drafts(s.events)[0];
    await s.session.onText(say('Tell Mia I am twenty minutes late.'));
    const d2 = drafts(s.events)[1];
    expect(d2.text).toBe('Twenty minutes late!');
    await s.session.onText(send(d1.id));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    await s.session.onText(send(d2.id));
    expect(kinds(s.events.slice(-2))).toEqual(['sending', 'sent']);
    expect(s.inboxSends).toEqual([{ chat: 's_mia', text: 'Twenty minutes late!', key: d2.id }]);
  });

  it('scratch that drops the waiting draft while another line is being judged', async () => {
    const s = await sample({ ...MIA_TELL, holdLine: 'pass me' });
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const d1 = drafts(s.events)[0];
    const judged = s.session.heard('Leo, pass me that salt please.', true);
    for (let i = 0; i < 50 && judgeCalls(s.fetch).length < 2; i += 1) await settle();
    expect(judgeCalls(s.fetch)).toHaveLength(2);
    s.script.judge = { for_fidget: 0.97, verb: 'scratch', person: 'none', drops: 0.95 };
    s.script.confirm = 'Drop.';
    await s.session.heard('Scratch that.', true);
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'scratched' });
    s.fetch.release();
    await judged;
    await flush();
    expect(s.events.filter((e) => e.t === 'dismiss')).toEqual([{ t: 'dismiss', why: 'scratched' }]);
    await s.session.onText(send(d1.id));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    expect(s.inboxSends).toEqual([]);
  });

  it('a line heard whole during a hold does not make the next spoken line held', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText('{"t":"hold","on":true}');
    await s.session.heard('Tell Mia I am ten minutes late.', true);
    const d1 = drafts(s.events)[0];
    expect(d1).toBeTruthy();
    await s.session.onText('{"t":"hold","on":false}');
    const mark = s.events.length;
    s.script.judge = { for_fidget: 0.2, verb: 'tell', person: 's_leo' };
    await s.clock.advance(1_000);
    await s.session.heard('Leo, pass me that salt please.', false);
    await s.session.heard('Leo, pass me that salt please.', true);
    expect(s.events).toHaveLength(mark);
    await s.session.onText(send(d1.id));
    expect(kinds(s.events.slice(mark))).toEqual(['sending', 'sent']);
  });

  it('counts the speech-to-text open and the meter toward the call budget', async () => {
    const s = await sample({ ...MIA_TELL, callBudget: 4 });
    s.session.onAudio(frame());                                       // one
    await flush();
    await s.session.onText(say('Tell Mia I am ten minutes late.'));   // a judge, its meter call and a write: four
    expect(kinds(s.events)).not.toContain('renew');                   // a draft waits
    await s.session.onText('{"t":"drop"}');
    expect(s.events.filter((e) => e.t === 'renew')).toHaveLength(1);
  });
});

describe('a question caught while the wearer keeps talking', () => {
  const VENUE = 'The venue is the old boathouse on Rantatie, doors at seven';
  const QUESTION = 'What did Sophia say about the venue?';
  const STRETCH = 'What did Sophia say about the venue? Anyway, I was thinking we could leave early.';
  const sophia = (over: Options = {}) => sample({
    partial: { for_fidget: 0.9, person: 's_sophia' }, judge: { for_fidget: 0.95, verb: 'ask', person: 's_sophia' },
    scan: { [VENUE]: 0.9 }, cut: { at: QUESTION, p: 0.85 }, lines: [{ words: ['The old boathouse.'] }, { words: ['The boathouse, smart casual.'] }], ...over,
  });
  const cutCalls = (f: ReturnType<typeof jevFetch>) => f.jevCalls.filter((c) => 'cut' in c.questions);
  const lastJudged = (f: ReturnType<typeof jevFetch>) => judgeCalls(f).at(-1)?.state.line;

  it('answers before the stretch ends, and judges what follows as a line of its own', async () => {
    const s = await sophia();
    await s.session.heard('What did Sophia say about the venue? Anyway, I was', false);
    await flush();
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: 'The old boathouse.', person: { chat: 's_sophia' } });
    expect(judgeCalls(s.fetch).map((c) => c.state.line)).toEqual([`«${QUESTION}»`]);
    s.script.judge = { for_fidget: 0.1, verb: 'none', person: 'none' };
    const mark = s.events.length;
    await s.session.heard('What did Sophia say about the venue? Anyway, I was thinking', false);
    await s.session.heard(STRETCH, true);
    await flush();
    expect(lastJudged(s.fetch)).toBe('«Anyway, I was thinking we could leave early.»');
    expect(s.events.slice(mark)).toEqual([]);
    // the next stretch starts afresh
    s.script.judge = { for_fidget: 0.95, verb: 'ask', person: 's_sophia' };
    await s.session.heard(QUESTION, true);
    expect(lastJudged(s.fetch)).toBe(`«${QUESTION}»`);
  });

  it('asks again with the whole stretch when what follows carries the question on', async () => {
    const s = await sophia({ continues: 0.9 });
    await s.session.heard('What did Sophia say about the venue? And the dress', false);
    await flush();
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: 'The old boathouse.' });
    await s.session.heard('What did Sophia say about the venue? And the dress code?', true);
    await flush();
    expect(lastJudged(s.fetch)).toBe('«What did Sophia say about the venue? And the dress code?»');
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: 'The boathouse, smart casual.' });
    expect(s.events.filter((e) => e.t === 'answer')).toHaveLength(2);
  });

  it('starts the stretch over when speech to text changes the words it took', async () => {
    const s = await sophia({ cut: { at: 'What did Sophia say about the van?', p: 0.85 }, lines: [{ words: ['Not this one.'], hold: true }, { words: ['The old boathouse.'] }] });
    await s.session.heard('What did Sophia say about the van? Anyway', false);
    for (let i = 0; i < 50 && s.anthropic.calls.length === 0; i += 1) await settle();
    expect(s.anthropic.calls).toHaveLength(1);
    s.script.cut = { at: QUESTION, p: 0.85 };
    await s.session.heard('What did Sophia say about the venue? Anyway, I was', false);
    await flush();
    s.anthropic.release();
    await flush();
    expect(s.events.filter((e) => e.t === 'answer')).toEqual([expect.objectContaining({ text: 'The old boathouse.' })]);
    expect(s.events.some((e) => e.t === 'words' && e.text === 'Not this one.')).toBe(false);
  });

  it('gives back a question that turns out to be a message to send, which then waits for the pause', async () => {
    const s = await sophia({
      partial: { for_fidget: 0.5, person: 's_mia' }, judge: { for_fidget: 0.95, verb: 'tell', person: 's_mia' },
      cut: { at: 'Can you tell Mia?', p: 0.9 }, lines: [{ words: ['I will be late.'] }],
    });
    await s.session.heard('Can you tell Mia? I will be', false);
    await flush();
    expect(cutCalls(s.fetch)).toHaveLength(1);
    expect(drafts(s.events)).toEqual([]);
    await s.session.heard('Can you tell Mia? I will be late', false);
    await flush();
    expect(cutCalls(s.fetch)).toHaveLength(1);            // no more early catches in this stretch
    await s.session.heard('Can you tell Mia? I will be late.', true);
    await flush();
    expect(drafts(s.events)).toMatchObject([{ text: 'I will be late.', person: { chat: 's_mia' } }]);
    expect(lastJudged(s.fetch)).toBe('«Can you tell Mia? I will be late.»');
  });

  it('never catches early on a held line, or with catching early switched off', async () => {
    const held = await sophia();
    await held.session.onText('{"t":"hold","on":true}');
    await held.session.heard('What did Sophia say about the venue? Anyway, I was', false);
    await flush();
    expect(cutCalls(held.fetch)).toHaveLength(0);
    const off = await sophia({ earlyCatch: false });
    await off.session.heard('What did Sophia say about the venue? Anyway, I was', false);
    await flush();
    expect(cutCalls(off.fetch)).toHaveLength(0);
    expect(off.events.some((e) => e.t === 'answer')).toBe(false);
  });
});

describe('two voices', () => {
  const voice = (who: 'self' | 'other') => JSON.stringify({ t: 'voice', who });
  const heardSay = (text: string, who: 'self' | 'other') => JSON.stringify({ t: 'say', text, heard: true, who });
  const talkOf = (f: ReturnType<typeof jevFetch>) => judgeCalls(f).at(-1)?.state.talk;

  it('opens one speech stream per voice, each by its own first frame, and sends each frame to its own', async () => {
    const s = await sample(MIA_TELL);
    s.session.onAudio(frame(4));
    await flush();
    expect(s.connect.opened).toHaveLength(1);
    await s.session.onText(voice('other'));
    s.session.onAudio(frame(5));
    await flush();
    expect(s.connect.opened).toHaveLength(2);
    s.session.onAudio(frame(6));
    await s.session.onText(voice('self'));
    s.session.onAudio(frame(7));
    const sizes = (i: number) => chunks(s.connect.opened[i].sock).map((c) => atob(c.audio_base_64).length);
    expect(sizes(0)).toEqual([4, 7]);
    expect(sizes(1)).toEqual([5, 6]);
  });

  it('gives each stream its own life: the quiet one closes after a minute, the other stays', async () => {
    const s = await sample(MIA_TELL);
    s.session.onAudio(frame());
    await s.session.onText(voice('other'));
    s.session.onAudio(frame());
    await flush();
    await s.session.onText(voice('self'));
    for (let t = 0; t < 4; t += 1) {
      await s.clock.advance(20_000);
      s.session.onAudio(frame());
    }
    expect(s.connect.opened[0].sock.closed).toBe(0);
    expect(s.connect.opened[1].sock.closed).toBe(1);
  });

  it('a failed open of the other voice shows no error, and one of the wearer\'s does', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText(voice('other'));
    s.session.onAudio(frame());
    await flush();
    s.connect.opened[0].sock.message({ message_type: 'error', error: 'x' });
    await flush();
    expect(s.events.filter((e) => e.t === 'error')).toEqual([]);
    await s.session.onText(voice('self'));
    s.session.onAudio(frame());
    await flush();
    s.connect.opened[1].sock.message({ message_type: 'error', error: 'x' });
    await flush();
    expect(s.events.filter((e) => e.t === 'error')).toEqual([{ t: 'error', kind: 'speech' }]);
  });

  it('a hold ends only the wearer\'s stream', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText(voice('other'));
    s.session.onAudio(frame());
    await s.session.onText(voice('self'));
    await s.session.onText('{"t":"hold","on":true}');
    s.session.onAudio(frame());
    await flush();
    await s.session.onText('{"t":"hold","on":false}');
    expect(chunks(s.connect.opened[0].sock).map((c) => c.commit)).toEqual([false]);
    expect(chunks(s.connect.opened[1].sock).map((c) => c.commit)).toEqual([false, true]);
  });

  it('with only the wearer\'s voice, or hold to talk, nothing in another voice leaves', async () => {
    const mine = await sample({ ...MIA_TELL, hello: HELLO.replace('"picked":[]', '"picked":[],"voices":"mine"') });
    await mine.session.onText(voice('other'));
    mine.session.onAudio(frame());
    await mine.session.heard('How far away is the moon?', true, 'other');
    await mine.session.onText(heardSay('How far away is the moon?', 'other'));
    await flush();
    expect(mine.connect.opened).toHaveLength(0);
    expect(mine.session.talk.size).toBe(0);

    const hold = await sample({ ...MIA_TELL, hello: HELLO.replace('always', 'hold') });
    await hold.session.onText('{"t":"hold","on":true}');
    await hold.session.onText(voice('other'));
    hold.session.onAudio(frame());
    await flush();
    expect(hold.connect.opened).toHaveLength(0);
  });

  it('closes the other voice\'s stream when it may no longer hear it', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText(voice('other'));
    s.session.onAudio(frame());
    await flush();
    await s.session.onText('{"t":"voices","mode":"mine"}');
    expect(s.connect.opened[0].sock.closed).toBe(1);
  });

  it('every heard line carries its voice into the talk, a typed one with who too, and a plain typed line stays out', async () => {
    const s = await sample({ judge: { for_fidget: 0.1, verb: 'none', person: 'none' } });
    s.session.onAudio(frame());
    await flush();
    s.connect.opened[0].sock.message({ message_type: 'committed_transcript', text: 'Have you seen the new bridge?' });
    await flush();
    await s.session.onText(voice('other'));
    s.session.onAudio(frame());
    await flush();
    s.connect.opened[1].sock.message({ message_type: 'committed_transcript', text: 'Not yet, is it finished?' });
    await flush();
    await s.session.onText(heardSay('It opened in May.', 'self'));
    await s.session.onText(say('Tell Mia I am late.'));
    await s.clock.advance(2_000);
    await s.session.onText(heardSay('Who built it?', 'other'));
    expect(s.session.talk.recent().map((l) => [l.who, l.text])).toEqual([
      ['self', 'Have you seen the new bridge?'], ['other', 'Not yet, is it finished?'], ['self', 'It opened in May.'], ['other', 'Who built it?'],
    ]);
    expect(talkOf(s.fetch)).toBe([
      'Said just before, oldest first:',
      '- 2 s before, the viewer: «Have you seen the new bridge?»',
      '- 2 s before, someone else: «Not yet, is it finished?»',
      '- 2 s before, the viewer: «It opened in May.»',
    ].join('\n'));
  });

  it('tells the judge what is on the lens: nothing, a draft or an answer', async () => {
    const s = await sample({ ...MIA_TELL });
    const shows = () => judgeCalls(s.fetch).at(-1)?.state.shows;
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    expect(shows()).toBe('The lens is dark.');
    await s.session.onText(say('Tell Mia I am twenty minutes late.', true));
    expect(shows()).toBe('A draft message waits on the lens.');
    await s.session.onText('{"t":"drop"}');
    // The first draft, put behind the second, comes back once the dropped card has stood; it is dropped too.
    await s.clock.advance(LIFE_MS.gone);
    expect(s.events.at(-1)).toMatchObject({ t: 'draft', age: expect.any(Number) });
    await s.session.onText('{"t":"drop"}');
    s.script.judge = { for_fidget: 0.2, verb: 'ask', person: 'none', about: 'world' };
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    expect(shows()).toBe('An answer from the assistant is on the lens.');
    await s.clock.advance(LENS_LIFE_MS + 1);
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    expect(shows()).toBe('The lens is dark.');
  });

  it('after "Scratch that." forgets the scratched line and the command, so the corrected line is judged on its own', async () => {
    const s = await sample({ judge: { for_fidget: 0.1, verb: 'none', person: 'none' }, words: ['I will be ten minutes late.'] });
    await s.session.onText(heardSay('We should get going.', 'self'));
    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_anna' };
    await s.session.onText(heardSay('Tell Anna I will be ten minutes late.', 'self'));
    expect(drafts(s.events)).toHaveLength(1);
    s.script.judge = { for_fidget: 0.97, verb: 'scratch', person: 'none', drops: 0.95 };
    s.script.confirm = 'Drop.';
    await s.session.onText(heardSay('Scratch that.', 'self'));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'scratched' });
    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_anna' };
    await s.session.onText(heardSay('Tell Anna I will be there at seven.', 'self'));
    expect(talkOf(s.fetch)).toBe('Said just before, oldest first:\n- 0 s before, the viewer: «We should get going.»');
    expect(s.session.talk.recent().map((l) => l.text)).toEqual(['We should get going.', 'Tell Anna I will be there at seven.']);
  });

  it('forgets the talk when the session closes and when the wearer goes off the record', async () => {
    const s = await sample({ judge: { for_fidget: 0.1, verb: 'none', person: 'none' } });
    await s.session.heard('Have you seen the new bridge?', true);
    await s.session.heard('Not yet.', true, 'other');
    expect(s.session.talk.size).toBe(2);
    await s.session.onText('{"t":"record","off":true}');
    expect(s.session.talk.size).toBe(0);
    await s.session.onText('{"t":"record","off":false}');
    await s.session.heard('It opened in May.', true);
    await s.session.heard('Who built it?', true, 'other');
    expect(talkOf(s.fetch)).toBe('Said just before, oldest first:\n- 0 s before, the viewer: «It opened in May.»');
    s.session.close();
    expect(s.session.talk.size).toBe(0);
  });

  it('writes nothing of what it hears to a log', async () => {
    const said: unknown[] = [];
    const spies = (['log', 'info', 'warn', 'error', 'debug', 'trace'] as const).map((m) => vi.spyOn(console, m).mockImplementation((...a) => { said.push(a); }));
    try {
      const s = await sample({ ...MIA_TELL, judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' } });
      s.session.onAudio(frame());
      await flush();
      s.connect.opened[0].sock.message({ message_type: 'committed_transcript', text: 'Tell Mia I am ten minutes late.' });
      await s.session.heard('Is that the new bridge?', true, 'other');
      await s.session.onText(heardSay('Who built it?', 'other'));
      await flush();
      await s.session.onText('{"t":"record","off":true}');
      s.session.close();
      expect(said).toEqual([]);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
  });
});

describe('what he answers, whoever asked', () => {
  const heardSay = (text: string, who: 'self' | 'other') => JSON.stringify({ t: 'say', text, heard: true, who });
  const DARK_LINE = { for_fidget: 0.1, verb: 'none' as const, person: 'none' };
  const WORLD = { ...DARK_LINE, answerable: 0.9, same_talk: 0.9 };
  const whispers = (events: ServerEvent[]) => events.filter((e) => e.t === 'whisper' || (e.t === 'answer' && e.quiet));

  // live-answers
  it('tells the judge and a whisper\'s writer the rough place and the weather there, fetched as one more counted call', async () => {
    const place: Place = { city: 'Wellington', region: 'Wellington Region', country: 'New Zealand', lat: -41.29, lon: 174.78 };
    const step = (h: number) => ({
      time: new Date(NOW.getTime() + h * 3_600_000).toISOString(),
      data: { instant: { details: { air_temperature: 12, wind_speed: 3 } }, next_1_hours: { summary: { symbol_code: 'fog' }, details: { precipitation_amount: 0 } } },
    });
    const met = () => new Response(JSON.stringify({ properties: { timeseries: Array.from({ length: 40 }, (_, h) => step(h)) } }), { status: 200 });
    const s = await sample({ judge: WORLD, words: ['12 °C and foggy.'], place, met, scores: true, callBudget: 3 });
    await s.session.onText(heardSay('What is it like out there?', 'self'));
    const judged = judgeCalls(s.fetch).at(-1)!;
    expect(judged.state.live).toContain('the viewer is roughly in Wellington, Wellington Region, New Zealand, going by their connection');
    expect(judged.state.live).toContain('12 °C and fog now');
    const writer = s.anthropic.calls.at(-1) as { system: string; messages: { content: string }[] };
    expect(writer.system).toBe(systemFor('whisper'));
    expect(writer.messages[0].content).toContain('- Where they are, roughly, going by their connection: Wellington, Wellington Region, New Zealand. A city, not a street.');
    expect(writer.messages[0].content).toContain('Now (18:00): 12 °C, fog, wind 3 m/s, dry this hour.');
    expect(whispers(s.events).at(-1)).toMatchObject({ t: 'answer', text: '12 °C and foggy.', quiet: true });
    expect(s.events.find((e) => e.t === 'judged')).toMatchObject({ live: { city: 'Wellington', country: 'New Zealand', temps: [12], words: ['fog', 'dry'] } });
    // the weather was one counted call: with a budget of three (the weather, the judge, the writer), the session asks to renew,
    // and what it hands over holds the talk and the answer shown, never the place or the forecast
    const renew = s.events.at(-1)!;
    expect(renew).toMatchObject({ t: 'renew' });
    expect(JSON.stringify(renew)).not.toMatch(/Wellington|Zealand|174\.78|-41\.29|fog,/);
  });

  it('fetches no weather without a place, and the judge reads that he knows only the time', async () => {
    const s = await sample({ judge: WORLD, words: ['Skip.'] });
    await s.session.onText(heardSay('Is it cold outside?', 'self'));
    expect(judgeCalls(s.fetch).at(-1)!.state.live).toBe('What the assistant knows of the here and now: only the time and date above. It does not know where the viewer is, nor the weather.');
    expect(String(MET_URL)).toContain('api.met.no');
  });

  it('another voice can do nothing but, at most, lead to an answer: no tell, no scratch that, no off the record, no wake, no reply', async () => {
    const s = await sample({ ...MIA_TELL, judge: DARK_LINE, hello: HELLO.replace('"picked":[]', '"picked":["s_mia"]') });
    await s.clock.advance(20_000);
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming', person: { chat: 's_mia' } });
    await s.session.heard('Mia says they got the window table.', true);
    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 'none', named: 0.9, same_talk: 0.95 };
    let mark = s.events.length;
    await s.session.heard('Tell her we are on our way.', true, 'other');   // an answer to the message that came in
    expect(s.events.slice(mark)).toEqual([]);

    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_mia' };
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const d1 = drafts(s.events)[0];
    s.script.judge = { ...s.script.judge, new_message: 0.1 };   // last-rules: "Sure." beside the draft is no new message, as the judge reads it
    await s.session.heard('Sure.', true);
    mark = s.events.length;
    const lines: [string, JevScript['judge']][] = [
      ['Tell Mia I am twenty minutes late.', { for_fidget: 0.97, verb: 'tell', person: 's_mia', named: 0.9, same_talk: 0.95 }],
      ['Scratch that.', { for_fidget: 0.97, verb: 'scratch', person: 'none', named: 0.9, same_talk: 0.95 }],
      ['Off the record.', { for_fidget: 0.97, verb: 'off_record', person: 'none', named: 0.9, same_talk: 0.95 }],
      ['Fidget.', { for_fidget: 0.97, verb: 'none', person: 'none', named: 0.99, same_talk: 0.95 }],
      ['Fidget, tell Mia yes.', { for_fidget: 0.97, verb: 'tell', person: 's_mia', named: 0.99, same_talk: 0.95 }],
    ];
    for (const [line, judge] of lines) {
      s.script.judge = judge;
      await s.session.heard(line, true, 'other');
      await s.session.onText(heardSay(line, 'other'));
    }
    await flush();
    expect(s.events.slice(mark)).toEqual([]);
    expect(s.anthropic.calls).toHaveLength(2);   // Mia's message read for a promise, and the wearer's own tell
    await s.session.onText(send(d1.id));
    expect(kinds(s.events.slice(mark))).toEqual(['sending', 'sent']);
    expect(s.inboxSends).toEqual([{ chat: 's_mia', text: 'Running ten minutes late, sorry!', key: d1.id }]);
  });

  it('whispers what he knows to a question in another voice in the wearer\'s conversation: whisper, words, a quiet answer', async () => {
    const s = await sample({ judge: DARK_LINE, words: ['About 384,000 km.'] });
    await s.session.heard('Did you watch the launch last night?', true);
    s.script.judge = WORLD;
    const mark = s.events.length;
    await s.session.heard('How far away is the moon anyway?', true, 'other');
    expect(s.events.slice(mark)).toEqual([
      { t: 'whisper', asked: 'How far away is the moon anyway?' },
      { t: 'words', text: 'About 384,000 km.' },
      { t: 'answer', text: 'About 384,000 km.', person: null, source: null, quiet: true },
    ]);
  });

  it('a whisper he is not sure of sends nothing at all, though its writer streamed', async () => {
    const s = await sample({ judge: WORLD, lines: [{ words: ['S', 'Sk', 'Ski', 'Skip', 'Skip.'] }] });
    const mark = s.events.length;
    await s.session.heard('Who won the game last night?', true);
    await flush();
    expect(s.anthropic.calls).toHaveLength(1);
    expect(s.events.slice(mark)).toEqual([]);
    expect(s.session.talk.size).toBe(1);
  });

  it('stays dark for a voice from the television while the wearer is silent, and asks nothing of it', async () => {
    const s = await sample({ judge: WORLD, partial: { for_fidget: 0.9, person: 's_mia' }, words: ['About 384,000 km.'] });
    const mark = s.events.length;
    await s.session.heard('How far away is the moon? Mia, find out', false, 'other');
    await s.session.heard('How far away is the moon? Find out after the break.', true, 'other');
    await flush();
    expect(s.events.slice(mark)).toEqual([]);
    expect(s.anthropic.calls).toHaveLength(0);
    expect(s.fetch.jevCalls).toHaveLength(0);
  });

  it('is never in the way: no whisper while a draft waits, and the draft stays', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const d1 = drafts(s.events)[0];
    s.script.judge = WORLD;
    const mark = s.events.length;
    await s.session.heard('How far away is the moon?', true);
    await s.session.heard('And the sun?', true, 'other');
    expect(s.events.slice(mark)).toEqual([]);
    await s.session.onText(send(d1.id));
    expect(kinds(s.events.slice(mark))).toEqual(['sending', 'sent']);
  });

  it('starts at most one whisper every three seconds: the newest line inside them waits for their end, and a newer one stops an older one still being written', async () => {
    const s = await sample({ judge: WORLD, lines: [{ words: ['1994.'], hold: true }, { words: ['Frank Herbert.'] }] });
    const first = s.session.heard('When did the Channel Tunnel open?', true);
    for (let i = 0; i < 50 && s.anthropic.calls.length === 0; i += 1) await settle();
    await s.clock.advance(1_000);
    const peru = s.session.heard('What is the capital of Peru?', true);
    await s.clock.advance(1_000);
    const dune = s.session.heard('Who wrote Dune?', true);
    await peru;                                          // the newer line takes its place: Peru is dropped
    await s.clock.advance(999);
    expect(s.anthropic.calls).toHaveLength(1);
    await s.clock.advance(1);
    await dune;
    expect(s.anthropic.calls).toHaveLength(2);
    s.anthropic.release();
    await first;
    await flush();
    expect(whispers(s.events)).toEqual([
      { t: 'whisper', asked: 'Who wrote Dune?' },
      { t: 'answer', text: 'Frank Herbert.', person: null, source: null, quiet: true },
    ]);
  });

  it('answers two questions asked at once one after the other, three seconds apart', async () => {
    const s = await sample({ judge: WORLD, lines: [{ words: ['Lima.'] }, { words: ['Leonardo da Vinci.'] }] });
    await s.session.heard('What is the capital of Peru?', true);
    const second = s.session.heard('Who painted the Mona Lisa?', true, 'other');
    await s.clock.advance(3_000);
    await second;
    expect(whispers(s.events).filter((e) => e.t === 'answer').map((e) => (e as { text: string }).text)).toEqual(['Lima.', 'Leonardo da Vinci.']);
  });

  it('a line of the wearer\'s that takes over stops a whisper still being written, which then sends nothing', async () => {
    const s = await sample({ judge: WORLD, lines: [{ words: ['1994.'], hold: true }, { words: ['Running late!'] }] });
    const whisper = s.session.heard('When did the Channel Tunnel open?', true);
    for (let i = 0; i < 50 && s.anthropic.calls.length === 0; i += 1) await settle();
    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_mia' };
    await s.session.onText(say('Tell Mia I am running late.'));
    s.anthropic.release();
    await whisper;
    await flush();
    expect(whispers(s.events)).toEqual([]);
    expect(drafts(s.events)).toHaveLength(1);
  });

  it('hush: no whisper for five minutes, a whisper being written stops, and everything else works', async () => {
    const s = await sample({ judge: WORLD, lines: [{ words: ['1994.'], hold: true }, { words: ['About 330 metres.'] }] });
    const whisper = s.session.heard('When did the Channel Tunnel open?', true);
    for (let i = 0; i < 50 && s.anthropic.calls.length === 0; i += 1) await settle();
    await s.session.onText('{"t":"hush"}');
    s.anthropic.release();
    await whisper;
    await flush();
    expect(whispers(s.events)).toEqual([]);
    await s.clock.advance(4 * 60_000);
    await s.session.heard('How tall is the Eiffel Tower?', true);
    expect(whispers(s.events)).toEqual([]);
    s.script.judge = { ...WORLD, about: 'world' };
    await s.session.onText(say('How tall is the Eiffel Tower?'));
    expect(s.events.at(-1)).toEqual({ t: 'answer', text: 'About 330 metres.', person: null, source: null });
    await s.clock.advance(60_000);
    await s.session.heard('How tall is the Eiffel Tower?', true);
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', quiet: true });
  });

  it('judges the next lines for 15 seconds with the answer before them, and answers a follow-up in its style', async () => {
    const s = await sample({ judge: WORLD, lines: [{ words: ['Frank Herbert.'] }, { words: ['Denis Villeneuve.'] }] });
    const follows = () => judgeCalls(s.fetch).at(-1)?.questions.follows;
    await s.session.heard('Who wrote Dune?', true);
    expect(follows()).toBeUndefined();
    s.script.judge = { ...DARK_LINE, same_talk: 0.9, follows: 0.9 };
    await s.clock.advance(3_000);
    await s.session.heard('And who directed the film?', true, 'other');
    expect(follows()?.instructions).toContain('«Who wrote Dune?»');
    expect(s.events.at(-1)).toEqual({ t: 'answer', text: 'Denis Villeneuve.', person: null, source: null, quiet: true });
    await s.clock.advance(15_001);
    await s.session.heard('And when did it come out?', true);
    expect(follows()).toBeUndefined();
  });

  it('whispers a question about the world the wearer asks mid-speech, before the stretch ends, and judges the rest on its own', async () => {
    const s = await sample({ judge: WORLD, cut: { at: 'How far away is the moon?', p: 0.85 }, words: ['About 384,000 km.'] });
    await s.session.heard('How far away is the moon? Anyway, I was', false);
    await flush();
    expect(s.events.at(-1)).toEqual({ t: 'answer', text: 'About 384,000 km.', person: null, source: null, quiet: true });
    s.script.judge = DARK_LINE;
    const mark = s.events.length;
    await s.session.heard('How far away is the moon? Anyway, I was thinking we could go.', true);
    await flush();
    expect(judgeCalls(s.fetch).at(-1)?.state.line).toBe('«Anyway, I was thinking we could go.»');
    expect(s.events.slice(mark)).toEqual([]);
  });

  it('another voice\'s follow-up to the wearer\'s card never takes over: the wearer\'s line being judged still becomes its draft', async () => {
    const s = await sample({ judge: { ...DARK_LINE, about: 'world' }, holdLine: 'running late', lines: [{ words: ['Ridley Scott.'] }, { words: ['Running late, sorry!'] }] });
    await s.session.onText(say('Who directed Alien?'));
    expect(s.events.at(-1)).toEqual({ t: 'answer', text: 'Ridley Scott.', person: null, source: null });
    await s.clock.advance(3_000);
    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_mia' };
    const telling = s.session.heard('Tell Mia I am running late.', true);
    for (let i = 0; i < 50 && judgeCalls(s.fetch).length < 2; i += 1) await settle();
    s.script.judge = { ...DARK_LINE, same_talk: 0.9, follows: 0.9 };
    const mark = s.events.length;
    await s.session.heard('And who wrote it?', true, 'other');
    expect(s.events.slice(mark)).toEqual([]);
    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_mia' };
    s.fetch.release();
    await telling;
    await flush();
    expect(drafts(s.events)).toMatchObject([{ text: 'Running late, sorry!', person: { chat: 's_mia' } }]);
    expect(s.events.slice(mark).some((e) => e.t === 'heard' && e.text === 'And who wrote it?')).toBe(false);
  });

  it('another voice\'s follow-up to a card about a person that finds nothing shows nothing', async () => {
    const s = await sample({
      judge: { for_fidget: 0.97, verb: 'ask', person: 's_jonas' }, scan: { 'Meet by the station clock at 17:40': 0.95 }, words: ['By the station clock, at 17:40.'],
    });
    await s.session.onText(say('Where did Jonas say to meet?'));
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', person: { chat: 's_jonas' } });
    await s.clock.advance(3_000);
    s.script.judge = { ...DARK_LINE, same_talk: 0.9, follows: 0.9 };
    s.script.scan = {};
    const mark = s.events.length;
    await s.session.heard('And what time was the dinner?', true, 'other');
    await flush();
    expect(s.events.slice(mark)).toEqual([]);
  });

  it('starts no whisper while the wearer\'s own card is on the lens, and keeps that card as the answer before', async () => {
    const s = await sample({ judge: { ...DARK_LINE, about: 'world' }, lines: [{ words: ['Ridley Scott.'] }, { words: ['1997.'] }, { words: ['Dan O\'Bannon.'] }] });
    await s.session.onText(say('Who directed Alien?'));
    await s.clock.advance(3_000);
    s.script.judge = WORLD;
    const mark = s.events.length;
    await s.session.heard('What year did Titanic come out?', true, 'other');
    expect(s.events.slice(mark)).toEqual([]);
    await s.clock.advance(3_000);
    s.script.judge = { ...DARK_LINE, follows: 0.9 };
    await s.session.heard('And who wrote it?', true);
    expect(judgeCalls(s.fetch).at(-1)?.questions.follows?.instructions).toContain('«Who directed Alien?»');
  });

  it('a question heard in the wearer\'s voice after an early catch is answered in the card, not lost behind the catch', async () => {
    const s = await sample({
      partial: { for_fidget: 0.9, person: 's_sophia' }, judge: { ...DARK_LINE, for_fidget: 0.2, answerable: 0.9 }, words: ['1994.'],
    });
    await s.session.heard('Did Sophia know when', false);
    await flush();
    expect(kinds(s.events.slice(-2))).toEqual(['catch', 'person']);
    await s.session.heard('Did Sophia know when the Channel Tunnel opened?', true);
    await flush();
    expect(s.events.at(-1)).toEqual({ t: 'answer', text: '1994.', person: null, source: null });
    expect(kinds(s.events)).not.toContain('dismiss');
  });

  it('a whisper whose words are out and that runs past twenty words ends with a dismiss', async () => {
    const long = Array.from({ length: 21 }, (_, i) => `w${i + 1}`);
    const growing = long.map((_, i) => long.slice(0, i + 1).join(' '));
    const s = await sample({ judge: WORLD, lines: [{ words: growing }] });
    const mark = s.events.length;
    await s.session.heard('How far away is the moon?', true);
    await flush();
    const after = s.events.slice(mark);
    expect(after[0]).toEqual({ t: 'whisper', asked: 'How far away is the moon?' });
    expect(after.at(-1)).toEqual({ t: 'dismiss', why: 'not_for_fidget' });
    expect(kinds(after)).not.toContain('answer');
  });

  it('the wearer\'s question is whispered within three seconds of a whisper another voice opened', async () => {
    const s = await sample({ judge: DARK_LINE, lines: [{ words: ['Skip.'] }, { words: ['About 150 C.'] }] });
    await s.session.heard('This guy makes it look so easy.', true);
    s.script.judge = WORLD;
    await s.clock.advance(2_500);
    await s.session.heard('So how hot should the pan be?', true, 'other');
    expect(s.anthropic.calls).toHaveLength(1);
    await s.clock.advance(2_300);
    await s.session.heard('What temperature does butter start to burn at?', true);
    expect(whispers(s.events)).toEqual([
      { t: 'whisper', asked: 'What temperature does butter start to burn at?' },
      { t: 'answer', text: 'About 150 C.', person: null, source: null, quiet: true },
    ]);
  });

  it('the wearer\'s question stops a whisper another voice opened that is still being written', async () => {
    const s = await sample({ judge: DARK_LINE, lines: [{ words: ['Lima.'], hold: true }, { words: ['About 150 C.'] }] });
    await s.session.heard('Can you turn that down a bit?', true);
    s.script.judge = WORLD;
    const tv = s.session.heard('What is the capital city of Peru?', true, 'other');
    for (let i = 0; i < 50 && s.anthropic.calls.length === 0; i += 1) await settle();
    await s.clock.advance(1_000);
    await s.session.heard('What temperature does butter start to burn at?', true);
    s.anthropic.release();
    await tv;
    await flush();
    expect(whispers(s.events)).toEqual([
      { t: 'whisper', asked: 'What temperature does butter start to burn at?' },
      { t: 'answer', text: 'About 150 C.', person: null, source: null, quiet: true },
    ]);
  });

  it('another voice\'s whisper never stops the wearer\'s still being written: it is dropped', async () => {
    const s = await sample({ judge: WORLD, lines: [{ words: ['About 150 C.'], hold: true }, { words: ['Lima.'] }] });
    const mine = s.session.heard('What temperature does butter start to burn at?', true);
    for (let i = 0; i < 50 && s.anthropic.calls.length === 0; i += 1) await settle();
    await s.clock.advance(3_000);
    await s.session.heard('What is the capital city of Peru?', true, 'other');
    s.anthropic.release();
    await mine;
    await flush();
    expect(whispers(s.events)).toEqual([
      { t: 'whisper', asked: 'What temperature does butter start to burn at?' },
      { t: 'answer', text: 'About 150 C.', person: null, source: null, quiet: true },
    ]);
  });

  it('another voice\'s whisper whose words come first, while the wearer\'s is being written, is dropped and stops nothing', async () => {
    const s = await sample({ judge: DARK_LINE, lines: [{ words: ['Lima.'], hold: true }, { words: ['About 150 C.'], hold: true }] });
    await s.session.heard('Can you turn that down a bit?', true);
    s.script.judge = WORLD;
    const tv = s.session.heard('What is the capital city of Peru?', true, 'other');
    for (let i = 0; i < 50 && s.anthropic.calls.length === 0; i += 1) await settle();
    await s.clock.advance(1_000);
    const mine = s.session.heard('What temperature does butter start to burn at?', true);
    for (let i = 0; i < 50 && s.anthropic.calls.length === 1; i += 1) await settle();
    s.anthropic.release();
    await Promise.all([tv, mine]);
    await flush();
    expect(whispers(s.events)).toEqual([
      { t: 'whisper', asked: 'What temperature does butter start to burn at?' },
      { t: 'answer', text: 'About 150 C.', person: null, source: null, quiet: true },
    ]);
  });

  it('another voice still waits three seconds after any whisper', async () => {
    const s = await sample({ judge: WORLD, lines: [{ words: ['About 150 C.'] }, { words: ['Lima.'] }] });
    await s.session.heard('What temperature does butter start to burn at?', true);
    await s.clock.advance(2_000);
    const peru = s.session.heard('What is the capital city of Peru?', true, 'other');
    await s.clock.advance(999);
    expect(s.anthropic.calls).toHaveLength(1);
    await s.clock.advance(1);
    await peru;
    expect(s.anthropic.calls).toHaveLength(2);
  });

  it('a newer whisper that turns out to be Skip. leaves the older one to finish', async () => {
    const s = await sample({ judge: WORLD, lines: [{ words: ['1994.'], hold: true }, { words: ['Skip.'] }] });
    const first = s.session.heard('When did the Channel Tunnel open?', true);
    for (let i = 0; i < 50 && s.anthropic.calls.length === 0; i += 1) await settle();
    await s.clock.advance(3_000);
    await s.session.heard('Who won the game last night?', true);
    expect(s.anthropic.calls).toHaveLength(2);
    s.anthropic.release();
    await first;
    await flush();
    expect(whispers(s.events)).toEqual([
      { t: 'whisper', asked: 'When did the Channel Tunnel open?' },
      { t: 'answer', text: '1994.', person: null, source: null, quiet: true },
    ]);
  });

  it('with only the wearer\'s voice chosen, what another voice said leaves the talk, its turns stop, and its answer before is forgotten', async () => {
    const s = await sample({ judge: DARK_LINE, lines: [{ words: ['1912.'] }, { words: ['About 384,000 km.'], hold: true }] });
    await s.session.heard('Have you seen it?', true);
    s.script.judge = WORLD;
    await s.session.heard('What year did the Titanic sink?', true, 'other');
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: '1912.', quiet: true });
    await s.clock.advance(4_000);
    s.script.judge = DARK_LINE;
    await s.session.heard('My doctor says the results came back.', true, 'other');
    await s.clock.advance(1_000);
    s.script.judge = WORLD;
    const writing = s.session.heard('How far away is the moon then?', true, 'other');
    for (let i = 0; i < 50 && s.anthropic.calls.length < 2; i += 1) await settle();
    const mark = s.events.length;
    await s.session.onText('{"t":"voices","mode":"mine"}');
    s.anthropic.release();
    await writing;
    await flush();
    expect(kinds(s.events.slice(mark))).toEqual(['ready']);
    expect(s.session.talk.recent().map((l) => l.who)).toEqual(['self']);
    s.script.judge = { ...DARK_LINE, follows: 0.9 };
    await s.session.heard('That is a lot to take in.', true);
    const last = judgeCalls(s.fetch).at(-1)!;
    expect(String(last.state.talk)).not.toContain('someone else');
    expect(last.questions.follows).toBeUndefined();
  });

  it('keeps no copy of the talk for a line once it is judged, and forgets the answer before after 15 seconds', async () => {
    const s = await sample({ ...MIA_TELL, judge: WORLD, lines: [{ words: ['1912.'] }, { words: ['Running late, sorry!'] }] });
    const inside = s.session as unknown as { talkBefore: WeakMap<object, unknown>; last: object | null; before: unknown };
    await s.session.heard('What year did the Titanic sink?', true);
    expect(inside.before).not.toBeNull();
    await s.clock.advance(FOLLOW_MS + 1);
    expect(inside.before).toBeNull();
    await s.session.heard('My doctor says the results came back.', true, 'other');
    s.script.judge = { for_fidget: 0.97, verb: 'tell', person: 's_mia' };
    await s.session.heard('Tell Mia I am late.', true);
    expect(drafts(s.events)).toHaveLength(1);
    expect(inside.last).not.toBeNull();
    expect(inside.talkBefore.get(inside.last!)).toBeUndefined();
  });

  it('forgets the answer before when the wearer goes off the record', async () => {
    const s = await sample({ judge: WORLD, words: ['Frank Herbert.'] });
    await s.session.heard('Who wrote Dune?', true);
    await s.session.onText('{"t":"record","off":true}');
    await s.session.onText('{"t":"record","off":false}');
    await s.clock.advance(3_000);
    await s.session.heard('And who directed the film?', true);
    expect(judgeCalls(s.fetch).at(-1)?.questions.follows).toBeUndefined();
  });
});

describe('after the finders', () => {
  const voice = (who: 'self' | 'other') => JSON.stringify({ t: 'voice', who });
  const DARK_LINE = { for_fidget: 0.1, verb: 'none' as const, person: 'none' };
  const WORLD = { ...DARK_LINE, answerable: 0.9, same_talk: 0.9 };
  const whispers = (events: ServerEvent[]) => events.filter((e) => e.t === 'whisper' || (e.t === 'answer' && e.quiet));

  it('takes a change of voice that comes while the hello is still being handled', async () => {
    const s = await sample({ ...MIA_TELL, hello: false });
    const hello = s.session.onText(HELLO);
    await s.session.onText(voice('other'));
    await hello;
    s.session.onAudio(frame(5));
    await flush();
    await s.session.onText(voice('self'));
    s.session.onAudio(frame(6));
    await flush();
    const sizes = (i: number) => chunks(s.connect.opened[i].sock).map((c) => atob(c.audio_base_64).length);
    expect(s.connect.opened).toHaveLength(2);
    expect(sizes(0)).toEqual([5]);
    expect(sizes(1)).toEqual([6]);
  });

  it('ends a line of a voice that stops sending, though its speech to text heard no silence', async () => {
    const s = await sample(MIA_TELL);
    s.session.onAudio(frame());
    await flush();
    const mine = s.connect.opened[0].sock;
    mine.message({ message_type: 'partial_transcript', text: 'Tell Mia I am' });
    await s.session.onText(voice('other'));
    for (let t = 0; t < 10; t += 1) {
      s.session.onAudio(frame());
      await s.clock.advance(100);
    }
    expect(chunks(mine).filter((c) => c.commit)).toHaveLength(1);
    expect(chunks(s.connect.opened[1].sock).filter((c) => c.commit)).toHaveLength(0);
  });

  it('asks nothing of a stream that stops after its line was already heard whole', async () => {
    const s = await sample(MIA_TELL);
    s.session.onAudio(frame());
    await flush();
    const mine = s.connect.opened[0].sock;
    mine.message({ message_type: 'partial_transcript', text: 'Nice' });
    mine.message({ message_type: 'committed_transcript', text: 'Nice.' });
    await s.clock.advance(2_000);
    expect(chunks(mine).filter((c) => c.commit)).toHaveLength(0);
  });

  it('gives another voice a longer pause before its line ends: a question with a pause in it stays one line', async () => {
    const s = await sample(MIA_TELL);
    s.session.onAudio(frame());
    await s.session.onText(voice('other'));
    s.session.onAudio(frame());
    await flush();
    expect(s.connect.opened[0].url).toBe(scribeUrl({ ...STT, keyterms: keyterms(BY_RECENT) }));
    expect(s.connect.opened[1].url).toBe(scribeUrl({ ...STT, silenceSecs: 0.7, keyterms: keyterms(BY_RECENT) }));
  });

  it('counts the wearer\'s card as on the lens for its time to read only: then a question he knows is whispered again', async () => {
    const s = await sample({ judge: { ...DARK_LINE, about: 'world' }, lines: [{ words: ['Ridley Scott.'] }, { words: ['Eight.'] }] });
    await s.session.onText(say('Who directed Alien?'));
    s.script.judge = WORLD;
    await s.clock.advance(2_998);                        // 8 s to read, and a second for the lens: over 6 s of it left
    await s.session.heard('How many legs does a spider have?', true);
    expect(whispers(s.events)).toEqual([]);
    await s.clock.advance(6_003);
    await s.session.heard('How many legs does a spider have?', true);
    expect(whispers(s.events)).toHaveLength(2);
  });

  it('counts a whisper as on the lens for its own time, and for an answer\'s time to read once the wearer keeps it', async () => {
    const s = await sample({ judge: WORLD, words: ['Eight.'] });
    const shows = () => judgeCalls(s.fetch).at(-1)?.state.shows;
    await s.session.heard('How many arms does an octopus have?', true);
    s.script.judge = DARK_LINE;
    await s.clock.advance(6_999);                        // 6 s for a short whisper, and a second for the lens
    await s.session.heard('That is a lot of arms.', true);
    expect(shows()).toBe('An answer from the assistant is on the lens.');
    await s.clock.advance(2);
    await s.session.heard('That is a lot of arms.', true);
    expect(shows()).toBe('The lens is dark.');

    const k = await sample({ judge: WORLD, words: ['Eight.'] });
    await k.session.heard('How many arms does an octopus have?', true);
    await k.clock.advance(5_000);
    await k.session.onText('{"t":"keep"}');
    k.script.judge = DARK_LINE;
    await k.clock.advance(8_999);
    await k.session.heard('That is a lot of arms.', true);
    expect(judgeCalls(k.fetch).at(-1)?.state.shows).toBe('An answer from the assistant is on the lens.');
  });

  it('starts no whisper while a tap on the dark lens is asking who is waiting', async () => {
    const s = await sample({ judge: WORLD, lines: [{ words: ['Anna asks about six.'], hold: true }, { words: ['Eight.'] }] });
    const asking = s.session.onText('{"t":"now"}');
    for (let i = 0; i < 50 && s.anthropic.calls.length === 0; i += 1) await settle();
    await s.session.heard('How many arms does an octopus have?', true);
    s.anthropic.release();
    await asking;
    await flush();
    expect(whispers(s.events)).toEqual([]);
    expect(s.events.filter((e) => e.t === 'words').map((e) => (e as { text: string }).text)).toEqual(['Anna asks about six.']);
  });

  it('after he asked what to tell someone, takes the wearer\'s next words as the message', async () => {
    const s = await sample({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, lines: [{ words: ['Nothing to send.'] }, { words: ['Running late!'] }] });
    await s.session.onText(say('Can you text Mia for me?'));
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: 'What should I tell Mia?' });
    s.script.judge = { for_fidget: 0.3, verb: 'none', person: 'none', follows: 0.9 };
    await s.session.onText(say('That I am running late.'));
    expect(judgeCalls(s.fetch).at(-1)?.questions.follows?.instructions).toContain('Is the line what the viewer wants the message to say');
    expect(drafts(s.events)).toEqual([expect.objectContaining({ text: 'Running late!', person: expect.objectContaining({ chat: 's_mia' }) })]);
  });
});

describe('a draft sent by voice', () => {
  const heardSay = (text: string, who: 'self' | 'other') => JSON.stringify({ t: 'say', text, heard: true, who });
  const SEND_IT: JevScript['judge'] = { for_fidget: 0.2, verb: 'none', person: 'none', sends: 0.95 };
  const asked = (f: ReturnType<typeof jevFetch>) => judgeCalls(f).at(-1)!.questions;
  const confirms = (a: { calls: Record<string, unknown>[] }) => a.calls.filter((c) => c.system === systemFor('confirm'));
  /** A session with a draft to Mia waiting, written from a typed line; confirm says Send. unless told otherwise. */
  async function waiting(over: Options = {}) {
    const s = await sample({ ...MIA_TELL, confirm: 'Send.', ...over });
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const d = drafts(s.events)[0];
    s.script.judge = SEND_IT;
    return { ...s, d };
  }

  it('the wearer\'s own "Send it." starts the send of the draft that waits: sendit with its id and nothing else, and only the lens\'s send sends', async () => {
    const s = await waiting();
    const mark = s.events.length;
    await s.session.onText(heardSay('Send it.', 'self'));
    expect(asked(s.fetch)).toHaveProperty('sends');
    expect(confirms(s.anthropic)).toHaveLength(1);
    expect(s.events.slice(mark)).toEqual([{ t: 'sendit', id: s.d.id }]);
    await s.clock.advance(10_000);
    expect(s.events.slice(mark)).toEqual([{ t: 'sendit', id: s.d.id }]);
    expect(s.inboxSends).toEqual([]);
    await s.session.onText(send(s.d.id));
    expect(kinds(s.events.slice(mark))).toEqual(['sendit', 'sending', 'sent']);
    expect(s.inboxSends).toEqual([{ chat: 's_mia', text: 'Running ten minutes late, sorry!', key: s.d.id }]);
  });

  it('typed, it is the same: no catch, only sendit', async () => {
    const s = await waiting();
    const mark = s.events.length;
    await s.session.onText(say('Send it.'));
    expect(s.events.slice(mark)).toEqual([{ t: 'sendit', id: s.d.id }]);
  });

  it('another voice is never asked, never reaches confirm, and can never cause a send or a drop', async () => {
    for (const confirm of ['Send.', 'Drop.']) {
      const s = await waiting({ confirm });
      await s.session.heard('Who are you writing to?', true, 'other');
      s.script.judge = { ...SEND_IT, sends: 0.99, drops: 0.99, for_fidget: 0.97, verb: 'tell', named: 0.99, same_talk: 0.99 };
      const mark = s.events.length;
      for (const line of ['Send it.', 'Fidget, send it.', 'Go on, send that.', 'Scrap it.', 'Send.']) {
        await s.session.onText(heardSay(line, 'other'));
        expect(asked(s.fetch), line).not.toHaveProperty('sends');
        expect(asked(s.fetch), line).not.toHaveProperty('drops');
      }
      await flush();
      expect(confirms(s.anthropic)).toEqual([]);
      expect(s.events.slice(mark)).toEqual([]);
      await s.session.onText(send(s.d.id));
      expect(s.inboxSends).toHaveLength(1);
    }
  });

  it('Ask.: unsure with the draft\'s id and nothing else; the draft stays, the next line is judged as usual, and only the lens\'s send sends', async () => {
    const s = await waiting({ confirm: 'Ask.' });
    const mark = s.events.length;
    await s.session.onText(heardSay('Okay, that one, whatever.', 'self'));
    expect(confirms(s.anthropic)).toHaveLength(1);
    expect(s.events.slice(mark)).toEqual([{ t: 'unsure', id: s.d.id }]);
    expect(s.inboxSends).toEqual([]);
    // the next line goes before confirm again, with the one before it in the talk
    await s.session.onText(heardSay('Send it.', 'self'));
    expect(confirms(s.anthropic)).toHaveLength(2);
    expect(JSON.stringify(confirms(s.anthropic)[1])).toContain('Okay, that one, whatever.');
    expect(s.events.slice(mark).filter((e) => e.t === 'sendit')).toEqual([]);
    await s.session.onText(send(s.d.id));
    expect(s.inboxSends).toHaveLength(1);
  });

  it('a question about the draft itself lights nothing and leaves it waiting', async () => {
    const s = await waiting({ confirm: 'Leave.' });
    s.script.judge = { for_fidget: 0.9, verb: 'ask', person: 'none', about_draft: 0.9, sends: 0.4 };
    const mark = s.events.length;
    await s.session.onText(heardSay('Has that gone yet?', 'self'));
    await flush();
    expect(asked(s.fetch).about_draft?.instructions).toContain('Does the line ask a question about that waiting message itself?');
    expect(s.events.slice(mark)).toEqual([]);
    await s.session.onText(send(s.d.id));
    expect(s.inboxSends).toHaveLength(1);
  });

  it('with no draft waiting, nothing is asked and nothing is sent', async () => {
    const s = await sample({ judge: SEND_IT });
    const mark = s.events.length;
    await s.session.onText(heardSay('Send it.', 'self'));
    expect(asked(s.fetch)).not.toHaveProperty('sends');
    expect(s.events.slice(mark)).toEqual([]);
  });

  it('no sendit while a new draft is being written, or the draft that waits is being rewritten', async () => {
    const lines: [string, JevScript['judge']][] = [
      ['Tell Mia I am twenty minutes late.', { for_fidget: 0.97, verb: 'tell', person: 's_mia' }],
      ['Make it twenty minutes.', { for_fidget: 0.9, verb: 'none', person: 'none', edits: 0.92 }],
    ];
    for (const [line, judge] of lines) {
      const s = await sample({ ...MIA_TELL, confirm: 'Change.', lines: [{ words: ['Running ten minutes late, sorry!'] }, { words: ['Running twenty minutes late, sorry!'], hold: true }] });
      await s.session.onText(say('Tell Mia I am ten minutes late.'));
      s.script.judge = judge;
      const writing = s.session.onText(heardSay(line, 'self'));
      await flush();
      s.script.judge = SEND_IT;
      const mark = s.events.length;
      await s.session.onText(heardSay('Send it.', 'self'));
      expect(asked(s.fetch)).not.toHaveProperty('sends');
      expect(s.events.slice(mark).filter((e) => e.t === 'sendit')).toEqual([]);
      s.anthropic.release();
      await writing;
      await flush();
      expect(s.events.filter((e) => e.t === 'sendit')).toEqual([]);
    }
  });

  it('no sendit while a send is out', async () => {
    const queued: Delivery = { status: 'queued', certain: true };
    const s = await waiting({ deliveries: [queued, queued, { status: 'sent', certain: true }] });
    const sending = s.session.onText(send(s.d.id));
    await flush();
    const mark = s.events.length;
    await s.session.onText(heardSay('Send it.', 'self'));
    expect(s.events.slice(mark).filter((e) => e.t === 'sendit')).toEqual([]);
    await s.clock.advance(2_000);
    await sending;
    expect(s.inboxSends).toHaveLength(1);
  });

  it('one sendit for one line: said again while the window may still be open, nothing; once it is over, again', async () => {
    const s = await waiting();
    await s.session.onText(heardSay('Send it.', 'self'));
    await s.session.onText(heardSay('Send it.', 'self'));
    expect(s.events.filter((e) => e.t === 'sendit')).toHaveLength(1);
    await s.clock.advance(3_000);   // the lens's window was stopped: the draft waits again
    await s.session.onText(heardSay('Yes, send it.', 'self'));
    expect(s.events.filter((e) => e.t === 'sendit')).toEqual([{ t: 'sendit', id: s.d.id }, { t: 'sendit', id: s.d.id }]);
  });

  it('turns off with VOICE_SEND at 0: Send. sends nothing and the line goes on as any other; the drop stays', async () => {
    const s = await waiting({ voiceSend: false });
    const mark = s.events.length;
    await s.session.onText(heardSay('Send it.', 'self'));
    expect(s.events.slice(mark)).toEqual([]);
    s.script.judge = { ...SEND_IT, sends: 0.1, drops: 0.9 };
    s.script.confirm = 'Drop.';
    await s.session.onText(heardSay('Scrap it.', 'self'));
    expect(s.events.slice(mark)).toEqual([{ t: 'dismiss', why: 'scratched' }]);
  });

  it('a line of any length is read by the two models: no count of words decides', async () => {
    const s = await waiting();
    await s.session.onText(heardSay('Okay so yes, that all looks right to me, go ahead and fire it off now.', 'self'));
    expect(asked(s.fetch)).toHaveProperty('sends');
    expect(s.events.filter((e) => e.t === 'sendit')).toEqual([{ t: 'sendit', id: s.d.id }]);
  });

  it('Leave. sends and drops nothing', async () => {
    const s = await waiting({ confirm: 'Leave.' });
    s.script.judge = { ...SEND_IT, drops: 0.9, verb: 'scratch', for_fidget: 0.9 };
    const mark = s.events.length;
    await s.session.onText(heardSay('Go ahead.', 'self'));
    expect(confirms(s.anthropic)).toHaveLength(1);
    expect(s.events.slice(mark)).toEqual([]);
  });

  it('a heard one-word line is judged in the wearer\'s voice while a draft waits, and in no other voice or with nothing up', async () => {
    const s = await waiting();
    const before = judgeCalls(s.fetch).length;
    await s.session.onText(heardSay('Send.', 'other'));
    expect(judgeCalls(s.fetch)).toHaveLength(before);
    await s.session.onText(heardSay('Send.', 'self'));
    expect(judgeCalls(s.fetch)).toHaveLength(before + 1);
    expect(s.events.filter((e) => e.t === 'sendit')).toEqual([{ t: 'sendit', id: s.d.id }]);
    const dark = await sample({ judge: SEND_IT });
    await dark.session.onText(heardSay('Yes.', 'self'));
    expect(judgeCalls(dark.fetch)).toHaveLength(0);
  });
});

describe('a draft dropped by voice', () => {
  const heardSay = (text: string, who: 'self' | 'other') => JSON.stringify({ t: 'say', text, heard: true, who });
  it('the wearer\'s "Never mind." drops the draft that waits, overheard, though the judge is not sure it was for him', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const d = drafts(s.events)[0];
    s.script.judge = { for_fidget: 0.4, verb: 'scratch', person: 'none', drops: 0.8 };
    s.script.confirm = 'Drop.';
    const mark = s.events.length;
    await s.session.onText(heardSay('Never mind.', 'self'));
    expect(s.events.slice(mark)).toEqual([{ t: 'dismiss', why: 'scratched' }]);
    await s.session.onText(send(d.id));
    expect(s.inboxSends).toEqual([]);
  });

  it('a friend\'s "Never mind." drops nothing', async () => {
    const s = await sample(MIA_TELL);
    await s.session.onText(say('Tell Mia I am ten minutes late.'));
    const d = drafts(s.events)[0];
    s.script.judge = { for_fidget: 0.97, verb: 'scratch', person: 'none', same_talk: 0.95 };
    const mark = s.events.length;
    await s.session.onText(heardSay('Never mind.', 'other'));
    expect(s.events.slice(mark)).toEqual([]);
    await s.session.onText(send(d.id));
    expect(s.inboxSends).toHaveLength(1);
  });
});

describe('a whisper beside a card that is leaving', () => {
  const heardSay = (text: string, who: 'self' | 'other') => JSON.stringify({ t: 'say', text, heard: true, who });
  const WORLD: JevScript['judge'] = { for_fidget: 0.1, verb: 'none', person: 'none', answerable: 0.95, same_talk: 0.9 };
  const whispered = (events: ServerEvent[]) => events.filter((e) => e.t === 'whisper' || e.t === 'words' || (e.t === 'answer' && e.quiet));
  // Seen in the scene of two voices: the sample's own new message came up in a pause of the talk, and the friend's "Like why is
  // the sky blue?" said while its card was still up was dropped, since a whisper cannot show over it. Its card stands 9 s.
  async function cardUp() {
    const s = await sample({ judge: { for_fidget: 0.1, verb: 'none', person: 'none' }, words: ['Air scatters blue light most.'], hello: HELLO.replace('"picked":[]', '"picked":["s_mia"]') });
    await s.clock.advance(20_000);
    expect(s.events.at(-1)).toMatchObject({ t: 'incoming', person: { chat: 's_mia' } });
    await s.session.onText(heardSay('Like what?', 'self'));
    s.script.judge = WORLD;
    return s;
  }

  it('waits for the card to leave when it leaves within 6 seconds, then whispers', async () => {
    const s = await cardUp();
    await s.clock.advance(4_000);   // 5 s of the card's 9 left
    const mark = s.events.length;
    const line = s.session.onText(heardSay('Like why is the sky blue?', 'other'));
    await s.clock.advance(4_000);
    expect(whispered(s.events.slice(mark))).toEqual([]);
    await s.clock.advance(1_100);
    await line;
    expect(s.events.slice(mark)).toEqual([
      { t: 'whisper', asked: 'Like why is the sky blue?' },
      { t: 'words', text: 'Air scatters blue light most.' },
      { t: 'answer', text: 'Air scatters blue light most.', person: null, source: null, quiet: true },
    ]);
  });

  it('stays dark beside a card with longer to stand, as before', async () => {
    const s = await cardUp();
    const mark = s.events.length;
    await s.session.onText(heardSay('Like why is the sky blue?', 'other'));
    await s.clock.advance(15_000);
    expect(whispered(s.events.slice(mark))).toEqual([]);
  });

  it('a newer line to whisper takes the place of one that waits', async () => {
    const s = await cardUp();
    await s.clock.advance(4_000);
    const mark = s.events.length;
    const first = s.session.onText(heardSay('Like why is the sky blue?', 'other'));
    await s.clock.advance(1_000);
    const second = s.session.onText(heardSay('And why is grass green?', 'other'));
    await s.clock.advance(6_000);
    await Promise.all([first, second]);
    expect(s.events.slice(mark).filter((e) => e.t === 'whisper')).toEqual([{ t: 'whisper', asked: 'And why is grass green?' }]);
  });
});
