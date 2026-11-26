// The put-away tests' session: a sample session whose judge and writer answer from a script a test may change between lines.
import { expect } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import type { AnthropicLike, StreamLike } from '../src/writer/claude';
import { systemFor, type WriteJob } from '../src/writer/prompts';
import { NOW, fakeClock, flush, jevFetch, recorder, recordingInbox, type InboxScript, type JevScript, type RecordingInbox } from './fakes';

export type Line = { words: string[]; hold?: boolean };
/**
 * confirm: what confirm answers at the time it is asked (Leave. when none); lines: by kind of job, in order, the last repeating;
 * also: the chat of whom else the judge reads a line as having its words go to, at the time it is asked (nobody when left out).
 */
export type Script = JevScript & { lines?: Partial<Record<WriteJob['kind'], Line[]>>; confirm?: string; inbox?: InboxScript; hello?: Record<string, unknown>; also?: string; slowWriter?: true };   // slowWriter: no limit on a writer request

const KINDS: WriteJob['kind'][] = ['pledge', 'reply', 'tell', 'ask', 'summary', 'inbox', 'gist', 'chat', 'whisper', 'promises', 'nudge', 'confirm'];

/** A writer's client that answers by the kind of job: confirm from the script, a promise with Skip., the rest from the script's lines. */
function byKind(script: Script): AnthropicLike & { calls: string[]; release(): void } {
  const used: Partial<Record<string, number>> = {};
  const calls: string[] = [];
  let waiting: (() => void)[] = [];
  const stream = (line: Line, signal?: AbortSignal): StreamLike => ({
    async *[Symbol.asyncIterator]() {
      if (line.hold) await new Promise<void>((resolve) => waiting.push(resolve));
      let sent = '';
      for (const w of line.words) {
        if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text: w.slice(sent.length) } };
        sent = w;
      }
    },
    finalMessage: async () => ({ stop_reason: 'end_turn', content: line.words.length > 0 ? [{ type: 'text', text: line.words.at(-1) ?? '' }] : [] }),
  });
  return {
    calls,
    release: () => { const w = waiting; waiting = []; w.forEach((go) => go()); },
    beta: {
      messages: {
        stream: (params, options) => {
          const kind = KINDS.find((k) => params.system === systemFor(k)) ?? 'unknown';
          calls.push(kind);
          if (kind === 'confirm') return stream({ words: [script.confirm ?? 'Leave.'] }, options?.signal);
          const list = script.lines?.[kind as WriteJob['kind']];
          if (!list || list.length === 0) return stream({ words: kind === 'pledge' ? ['Skip.'] : [] }, options?.signal);
          const i = Math.min(used[kind] ?? 0, list.length - 1);
          used[kind] = (used[kind] ?? 0) + 1;
          return stream(list[i], options?.signal);
        },
      },
    },
  };
}

/** Jev's endpoint as jevFetch answers it, and whom else a line has its words go to as the script's `also` says. */
function withAlso(inner: typeof fetch, script: Script): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { questions?: Record<string, { criteria: Record<string, string> }> };
    const q = body.questions?.also;
    if (!q) return inner(input, init);
    const key = script.also !== undefined && script.also in q.criteria ? script.also : 'none';
    const answers = { also: { choice: key, confidence: 0.98, probabilities: { [key]: 0.98 } } };
    return new Response(JSON.stringify({ model: 'jev-latest', answers, usage: { input_tokens: 100 } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
}

const HELLO = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [] };
export const heard = (text: string) => JSON.stringify({ t: 'say', text, heard: true, who: 'self' });
export const typed = (text: string) => JSON.stringify({ t: 'say', text });
export const send = (draft: string) => JSON.stringify({ t: 'send', draft });
export const kinds = (events: ServerEvent[]) => events.map((e) => e.t);
export const drafts = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'draft' ? [e] : []));

/**
 * A sample session whose judge and confirm answer from the script, which a test may change between lines. fetch.release() lets a
 * judge call held by the script's holdLine answer.
 */
export async function rig(given: Script = {}) {
  const script: Script = { ...given };
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const jev = jevFetch(script);
  const fetch = Object.assign(withAlso(jev, script), { release: jev.release });
  const anthropic = byKind(script);
  let inbox: RecordingInbox | null = null;
  let n = 0;
  const deps: SessionDeps = {
    anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 1000, hedgeMs: 60_000, earlyCatch: false, jevAllowed: async () => true,
    makeInbox: (h) => {
      inbox = recordingInbox(clock.now, script.inbox ?? {}, { ...(h.arrived ? { arrived: h.arrived } : {}), ...(h.arrive ? { arrive: h.arrive } : {}) });
      return inbox;
    },
    connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test',
    stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
    ...(script.slowWriter ? { writerLimits: { firstEventMs: Infinity, eventGapMs: Infinity } } : {}),
  };
  const session = new Session(deps);
  await session.onText(JSON.stringify({ ...HELLO, ...script.hello }));
  return { session, events, clock, script, anthropic, fetch, get sends() { return inbox?.sends ?? []; } };
}

export const PHARMACY = "I'm at the pharmacy.";
export const CAT_LINE = 'Ask Mia if she can feed the cat tonight.';
export const CAT = 'Can you feed the cat tonight?';
export const SCARF = 'I found your scarf.';
export const ANNA_TELL: JevScript['judge'] = { for_fidget: 0.97, verb: 'tell', person: 's_anna' };
/** One more message beside a waiting draft, as the judge reads it: over the send screen, and surely a new message. */
export const ONE_MORE = (person: string): JevScript['judge'] => ({ for_fidget: 0.95, verb: 'tell', person, sends: 0.49, drops: 0.05, edits: 0.1, new_message: 0.97 });
/** "Scrap that." beside a waiting draft, as the judge reads it: a drop to screen, which confirm then reads as one. */
export const SCRAP: JevScript['judge'] = { for_fidget: 0.9, verb: 'scratch', person: 'none', sends: 0.05, drops: 0.9, edits: 0.05, new_message: 0.05 };
export const TELLS = { tell: [{ words: [`answers: none\n${PHARMACY}`] }, { words: [`answers: none\n${CAT}`] }, { words: [`answers: none\n${SCARF}`] }] };

/** Anna's draft, heard; 4 s later the cat line, heard: Mia's draft takes the lens, and Anna's is put behind it. */
export async function catOverAnna(over: Script = {}) {
  const s = await rig({ judge: ANNA_TELL, lines: TELLS, ...over });
  await s.session.onText(heard("Tell Anna I'm at the pharmacy."));
  await flush();
  const anna = drafts(s.events)[0];
  expect(anna).toMatchObject({ person: { chat: 's_anna' }, text: PHARMACY });
  await s.clock.advance(4_000);
  s.script.judge = ONE_MORE('s_mia');
  await s.session.onText(heard(CAT_LINE));
  await flush();
  const mia = drafts(s.events).at(-1)!;
  expect(mia).toMatchObject({ person: { chat: 's_mia' }, text: CAT });
  return { ...s, anna, mia, mark: s.events.length };
}
