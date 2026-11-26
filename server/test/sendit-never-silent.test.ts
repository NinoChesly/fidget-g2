// "Send it." never goes silent: when confirm gives no answer (its request failed, or answered later than CONFIRM_MS), a line the
// judge read as a send or a drop ends in the lens asking, never in silence and never in a send; what else the judge read still holds.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import { CONFIRM_MS, Turn, type Around, type TurnDeps, type TurnStart } from '../src/engine/turn';
import type { Writer, WriteResult } from '../src/writer/claude';
import { systemFor, type WriteJob } from '../src/writer/prompts';
import { claudeStreams, wrote } from './fake-stream';
import {
  NAMES, NOW, ZONE, fakeAnthropic, fakeClock, flush, jevFetch, recorder, recordingInbox, samplePerson, scriptedJev, scriptedWriter,
  type JevScript, type RecordingInbox, type WriteScript,
} from './fakes';

const OLD = "I'm ten minutes late.";
const kinds = (events: ServerEvent[]) => events.map((e) => e.t);
const drafts = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'draft' ? [e] : []));
const start = (over: Partial<TurnStart> = {}): TurnStart => ({ held: false, lens: null, ...over });

/** "Send it." as the judge reads it beside the draft: a send, nothing else. */
const SEND_IT: JevScript['judge'] = { for_fidget: 0.89, verb: 'tell', person: 'none', sends: 0.89, drops: 0.01, edits: 0.03, new_message: 0.02 };
/** "Scrap that." as the judge reads it: a drop. */
const SCRAP: JevScript['judge'] = { for_fidget: 0.9, verb: 'scratch', person: 'none', sends: 0.02, drops: 0.95, edits: 0.05, new_message: 0.02 };
/** "Okay, I'm done with that one." as the judge reads it: only just over the send screen. */
const DONE: JevScript['judge'] = { for_fidget: 0.42, verb: 'none', person: 'none', sends: 0.22, drops: 0.04, edits: 0.05, new_message: 0.03 };
/** "Make it twenty and send it." read as a change at its bar, and a send. */
const TWENTY_SEND: JevScript['judge'] = { for_fidget: 0.9, verb: 'tell', person: 'none', sends: 0.6, drops: 0.02, edits: 0.85, new_message: 0.05 };
/** "Make it twenty." just after the line that wrote the draft: a change under its own bar, over the change screen only. */
const TWENTY: JevScript['judge'] = { for_fidget: 0.75, verb: 'tell', person: 'none', edits: 0.38, sends: 0.1, drops: 0.1, new_message: 0.14 };
/** "Ask Mia if she can feed the cat tonight." beside Anna's draft: one more message, over the send screen too. */
const CAT: JevScript['judge'] = { for_fidget: 0.95, verb: 'tell', person: 's_mia', sends: 0.49, drops: 0.05, edits: 0.1, new_message: 0.97 };

// ---- a turn on its own ----

/** A turn's deps with a scripted judge and writer, and CONFIRM_MS on a fake clock. */
function turnRig(opts: JevScript & { writes?: WriteScript[]; writer?: Writer }) {
  const { events, emit } = recorder();
  const jev = scriptedJev(opts);
  const scripted = scriptedWriter(opts.writes ?? {});
  const clock = fakeClock(NOW);
  let n = 0;
  const deps: TurnDeps = {
    inbox: recordingInbox(() => NOW), jev, writer: opts.writer ?? scripted, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => `d${++n}`,
    after: (ms, fn) => { const h = clock.set(fn, ms); return () => clock.clear(h); },
  };
  return { deps, events, writer: scripted, clock };
}

/** The draft to Mia waits, written whole a few seconds ago, and may be sent or dropped by voice. */
async function miaWaits(over: Partial<Around> = {}): Promise<() => Around> {
  const mia = await samplePerson('s_mia');
  const talk90 = [{ who: 'self' as const, text: "Tell Mia I'm ten minutes late.", at: NOW.getTime() - 4_000 }];
  return () => ({ talk: talk90, talk90, shows: 'draft', spokeAgoMs: 4_000, hushed: false, busy: true, before: null, incoming: null, draft: { person: mia, text: OLD }, sendable: true, ...over });
}

/**
 * A writer whose confirm never answers until released, keeping its signal; every other job writes its words at once, or gives
 * `result` (a set reply's) with no words.
 */
function silentConfirm(words: string[], result?: WriteResult) {
  const jobs: WriteJob[] = [];
  const signals: (AbortSignal | undefined)[] = [];
  let open: (r: WriteResult) => void = () => {};
  const gate = new Promise<WriteResult>((resolve) => { open = resolve; });
  const writer: Writer = {
    async write(job, onWords, signal) {
      jobs.push(job);
      signals.push(signal);
      if (job.kind === 'confirm') return gate;
      if (result) return result;
      for (const w of words) onWords(w);
      return { ok: true, text: words.at(-1)! };
    },
  };
  return { writer, jobs, signals, answer: (word: string) => open({ ok: true, text: word }) };
}

/** Plays a line beside the waiting draft, its confirm silent, and moves the clock to `ms`: the end, if the line has ended by then. */
async function unansweredBy(judge: JevScript['judge'], line: string, ms: number, around?: () => Around, words: string[] = ['Running twenty minutes late.'], result?: WriteResult) {
  const silent = silentConfirm(words, result);
  const rig = turnRig({ judge, writer: silent.writer });
  let end: unknown = null;
  void new Turn(rig.deps, start({ around: around ?? (await miaWaits()) })).final(line).then((e) => { end = e; });
  await flush();
  await rig.clock.advance(ms);
  await flush();
  return { ...rig, silent, end: () => end };
}

describe('a line read as a send or a drop, when confirm gives no answer', () => {
  it('"Send it." with confirm still silent at CONFIRM_MS: nothing before it, then the lens asks and nothing else; never a send', async () => {
    const early = await unansweredBy(SEND_IT, 'Send it.', CONFIRM_MS - 1);
    expect(early.silent.jobs.map((j) => j.kind)).toEqual(['confirm']);
    expect(early.end()).toBeNull();
    expect(early.events).toEqual([]);
    await early.clock.advance(1);
    await flush();
    expect(early.end()).toEqual({ kind: 'unsure' });
    expect(early.events).toEqual([]);
    // Its request is stopped: a "Send." that comes after the ask can never send.
    expect(early.silent.signals[0]?.aborted).toBe(true);
    early.silent.answer('Send.');
    await flush();
    expect(early.end()).toEqual({ kind: 'unsure' });
  });

  it('a confirm whose request failed or was declined asks too, at once', async () => {
    for (const result of [{ ok: false, why: 'failed' }, { ok: false, why: 'declined' }] as WriteResult[]) {
      const { deps, events } = turnRig({ judge: SEND_IT, writes: [{ result }] });
      expect(await new Turn(deps, start({ around: await miaWaits() })).final('Send it.'), result.ok ? '' : result.why).toEqual({ kind: 'unsure' });
      expect(events).toEqual([]);
    }
  });

  it('a drop the judge read, and a line only just over the send screen, ask as well: the wearer taps or swipes', async () => {
    for (const [judge, line] of [[SCRAP, 'Scrap that.'], [DONE, "Okay, I'm done with that one."]] as const) {
      const { deps } = turnRig({ judge, writes: [{ result: { ok: false, why: 'failed' } }] });
      expect(await new Turn(deps, start({ around: await miaWaits() })).final(line), line).toEqual({ kind: 'unsure' });
    }
  });

  it('typed or held, it asks the same, with no catch first', async () => {
    const { deps, events } = turnRig({ judge: SEND_IT, writes: [{ result: { ok: false, why: 'failed' } }] });
    expect(await new Turn(deps, start({ held: true, around: await miaWaits() })).final('Send it.')).toEqual({ kind: 'unsure' });
    expect(events).toEqual([]);
  });

  it('with sending by voice off, a send read asks too: only the tap sends', async () => {
    const { deps } = turnRig({ judge: SEND_IT, writes: [{ result: { ok: false, why: 'failed' } }] });
    expect(await new Turn(deps, start({ around: await miaWaits({ sendable: false }) })).final('Send it.')).toEqual({ kind: 'unsure' });
  });

  it('confirm\'s own answers are as before: Send. sends, Leave. leaves, and a reply that is none of its words leaves', async () => {
    for (const [word, end] of [['Send.', { kind: 'sendit' }], ['Ask.', { kind: 'unsure' }], ['Drop.', { kind: 'command', command: 'scratch' }]] as const) {
      const { deps } = turnRig({ judge: SEND_IT, writes: [{ words: [word] }] });
      expect(await new Turn(deps, start({ around: await miaWaits() })).final('Send it.'), word).toEqual(end);
    }
    for (const word of ['Leave.', 'Hmm.']) {
      const { deps, events } = turnRig({ judge: SEND_IT, writes: [{ words: [word] }] });
      expect(await new Turn(deps, start({ around: await miaWaits() })).final('Send it.'), word).toEqual({ kind: 'nothing' });
      expect(events, word).toEqual([]);
    }
  });
});

describe('what the judge read still holds when confirm gives no answer', () => {
  it('a change it read at its bar is written as one, and nothing is sent or asked', async () => {
    const { deps, writer } = turnRig({ judge: TWENTY_SEND, writes: [{ result: { ok: false, why: 'failed' } }, { words: ["I'm twenty minutes late."] }] });
    const end = await new Turn(deps, start({ around: await miaWaits() })).final('Make it twenty and send it.');
    expect(end).toMatchObject({ kind: 'draft', text: "I'm twenty minutes late." });
    expect(writer.jobs.map((j) => j.kind)).toEqual(['confirm', 'tell']);
  });

  it('a line over the change screen only, under the change\'s bar, stays dark: the judge read no send, drop or change', async () => {
    const r = await unansweredBy(TWENTY, 'Make it twenty.', CONFIRM_MS);
    expect(r.end()).toEqual({ kind: 'nothing' });
    expect(r.events).toEqual([]);
  });

  it('one more message, written beside confirm, goes out whole as that message: Anna\'s draft is never asked about', async () => {
    const anna = await samplePerson('s_anna');
    const around = (): Around => ({ talk: [], talk90: [], shows: 'draft', spokeAgoMs: 4_000, hushed: false, busy: true, before: null, incoming: null, draft: { person: anna, text: "I'm at the pharmacy." }, sendable: true });
    const r = await unansweredBy(CAT, 'Ask Mia if she can feed the cat tonight.', CONFIRM_MS - 1, around, ['Can you feed', 'Can you feed the cat tonight?']);
    expect(r.silent.jobs.map((j) => j.kind)).toEqual(['confirm', 'tell']);
    expect(r.events).toEqual([]);
    expect(r.end()).toBeNull();
    await r.clock.advance(1);
    await flush();
    expect(kinds(r.events)).toEqual(['catch', 'heard', 'person', 'words', 'words', 'draft']);
    expect(r.end()).toMatchObject({ kind: 'draft', person: { chat: 's_mia' }, text: 'Can you feed the cat tonight?' });
  });

  it('one more message that comes to nothing, with nothing of it to show, is not silence: the send the judge read makes the lens ask', async () => {
    const anna = await samplePerson('s_anna');
    const around = (): Around => ({ talk: [], talk90: [], shows: 'draft', spokeAgoMs: 4_000, hushed: false, busy: true, before: null, incoming: null, draft: { person: anna, text: "I'm at the pharmacy." }, sendable: true });
    // Overheard and under the bar at which he asks for the words, its writer finds nothing to send: the work ends dark.
    const judge = { ...CAT, for_fidget: 0.7 };
    const empty: WriteResult = { ok: false, why: 'empty' };
    const r = await unansweredBy(judge, 'Ask Mia if she can feed the cat tonight.', CONFIRM_MS, around, [], empty);
    expect(r.silent.jobs.map((j) => j.kind)).toEqual(['confirm', 'tell']);
    expect(r.end()).toEqual({ kind: 'unsure' });
    expect(r.events).toEqual([]);
    // Read as no send or drop, it stays as it came out.
    const none = await unansweredBy({ ...judge, sends: 0.05 }, 'Ask Mia if she can feed the cat tonight.', CONFIRM_MS, around, [], empty);
    expect(none.end()).toEqual({ kind: 'nothing' });
    expect(none.events).toEqual([]);
  });
});

// ---- in a session ----

const HELLO = JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [], arrived: true });
const say = (text: string) => JSON.stringify({ t: 'say', text });
const heard = (text: string) => JSON.stringify({ t: 'say', text, heard: true, who: 'self' });
const send = (draft: string) => JSON.stringify({ t: 'send', draft });

describe('"Send it." in a session, when confirm gives no answer', () => {
  it('the lens asks about the draft it was said over at CONFIRM_MS, nothing comes of the late answer, and a tap sends it', async () => {
    const script: JevScript = { judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' } };
    const clock = fakeClock(NOW);
    const { events, emit } = recorder();
    // The message's writer, then confirm's request, which answers only when released.
    const anthropic = fakeAnthropic([{ words: ['answers: none\nRunning ten minutes late, sorry!'] }, { words: ['Send.'], hold: true }]);
    let inbox: RecordingInbox | null = null;
    let n = 0;
    const deps: SessionDeps = {
      anthropic, jevKey: 'jk_test', fetch: jevFetch(script), emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
      newId: () => { n += 1; return `d${n}`; },
      sampleOff: false, callBudget: 1000, hedgeMs: 60_000, earlyCatch: false, jevAllowed: async () => true,
      makeInbox: () => { inbox = recordingInbox(clock.now, {}, { arrived: true }); return inbox; },
      connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
    };
    const session = new Session(deps);
    await session.onText(HELLO);
    await session.onText(say("Tell Mia I'm ten minutes late."));
    const d = drafts(events)[0];
    expect(d).toMatchObject({ text: 'Running ten minutes late, sorry!' });
    await clock.advance(3_000);
    script.judge = SEND_IT;
    const mark = events.length;
    void session.onText(heard('Send it.'));
    await flush();
    expect(anthropic.calls.filter((c) => c.system === systemFor('confirm'))).toHaveLength(1);
    await clock.advance(CONFIRM_MS - 1);
    await flush();
    expect(events.slice(mark)).toEqual([]);
    await clock.advance(1);
    await flush();
    expect(events.slice(mark)).toEqual([{ t: 'unsure', id: d.id }]);
    anthropic.release();
    await clock.advance(10_000);
    await flush();
    expect(events.slice(mark)).toEqual([{ t: 'unsure', id: d.id }]);
    expect(inbox!.sends).toEqual([]);
    await session.onText(send(d.id));
    expect(kinds(events.slice(mark))).toEqual(['unsure', 'sending', 'sent']);
    expect(inbox!.sends).toEqual([{ chat: 's_mia', text: 'Running ten minutes late, sorry!', key: d.id }]);
  });
});

describe('a confirm request that opens its stream and then stalls, on the real writer', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('gets no second request once its stream has begun, and at CONFIRM_MS the lens asks; its late "Send." never sends', async () => {
    vi.useFakeTimers({ now: NOW });
    const script: JevScript = { judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' } };
    const { events, emit } = recorder();
    const anthropic = claudeStreams((params) => {
      if (params.system === systemFor('tell')) return wrote('answers: none\nRunning ten minutes late, sorry!');
      if (params.system === systemFor('confirm')) return { steps: [{ start: true, at: 100 }, { text: 'Send.', at: 10_000 }] };
      return wrote('Skip.');
    });
    let inbox: RecordingInbox | null = null;
    let n = 0;
    const deps: SessionDeps = {
      anthropic, jevKey: 'jk_test', fetch: jevFetch(script), emit, now: () => new Date(), setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
      newId: () => { n += 1; return `d${n}`; },
      sampleOff: false, callBudget: 1000, hedgeMs: 900, earlyCatch: false, jevAllowed: async () => true,
      makeInbox: () => { inbox = recordingInbox(() => new Date(), {}, { arrived: true }); return inbox; },
      connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
    };
    const session = new Session(deps);
    await session.onText(HELLO);
    void session.onText(say("Tell Mia I'm ten minutes late."));
    await vi.advanceTimersByTimeAsync(100);
    const d = drafts(events)[0];
    expect(d).toMatchObject({ text: 'Running ten minutes late, sorry!' });
    await vi.advanceTimersByTimeAsync(3_000);
    script.judge = SEND_IT;
    const mark = events.length;
    const confirms = () => anthropic.calls.filter((c) => c.system === systemFor('confirm'));
    void session.onText(heard('Send it.'));
    await vi.advanceTimersByTimeAsync(2_000);
    expect(confirms()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(CONFIRM_MS - 2_000 - 50);
    expect(events.slice(mark)).toEqual([]);
    await vi.advanceTimersByTimeAsync(100);
    expect(events.slice(mark)).toEqual([{ t: 'unsure', id: d.id }]);
    expect(anthropic.aborted[anthropic.calls.indexOf(confirms()[0])]).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(events.slice(mark)).toEqual([{ t: 'unsure', id: d.id }]);
    expect(confirms()).toHaveLength(1);
    expect(inbox!.sends).toEqual([]);
  });
});
