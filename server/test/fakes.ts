// Shared fakes for the engine's tests: a scripted Jev, a scripted writer, a recording inbox and an event recorder.
// Nothing here touches the network.

import type { ServerEvent } from '@fidget/shared';
import type { Added, Arrive, Delivery, Inbox, InboxMessage, InboxPerson } from '../src/inbox/types';
import { createSampleInbox } from '../src/inbox/sample';
import { SAMPLE_CHATS } from '../src/inbox/sample-data';
import type { Jev, JevQuestion } from '../src/jev/client';
import type { About, Verb } from '../src/jev/questions';
import { quoted } from '../src/quote';
import type { AnthropicLike, HeadKey, StreamLike, WriteResult, Writer } from '../src/writer/claude';
import { systemFor, type WriteJob } from '../src/writer/prompts';

export const NOW = new Date('2026-11-24T16:00:00Z');
export const ZONE = 'Europe/Helsinki';
/** The sample inbox's six names, in the order of the plan's table. */
export const NAMES = ['Mia Korhonen', 'Anna Virtanen', 'Sophia Lind', 'Jonas Berg', 'Leo Salminen', 'Sofia Marin'];

/** Lets every pending promise callback run. */
export const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
export const flush = async () => { for (let i = 0; i < 20; i += 1) await settle(); };

/** A clock whose timers run only when the test moves it. */
export function fakeClock(start: Date) {
  let t = start.getTime();
  let timers: { at: number; fn: () => void; id: number }[] = [];
  let next = 0;
  return {
    now: () => new Date(t),
    set: (fn: () => void, ms: number): unknown => { next += 1; timers.push({ at: t + ms, fn, id: next }); return next; },
    clear: (h: unknown) => { timers = timers.filter((x) => x.id !== h); },
    pending: () => timers.length,
    async advance(ms: number) {
      const end = t + ms;
      for (;;) {
        await flush();
        const due = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) break;
        timers = timers.filter((x) => x !== due);
        t = due.at;
        due.fn();
      }
      t = end;
      await flush();
    },
  };
}

// ---- events ----

export function recorder(): { events: ServerEvent[]; emit: (e: ServerEvent) => void } {
  const events: ServerEvent[] = [];
  return { events, emit: (e) => { events.push(e); } };
}

// ---- Jev ----

/** Person values are chat ids ('s_mia') or 'none'. Scan maps a message text to its score; the rest score 0.1. */
export interface JevScript {
  partial?: { for_fidget: number; person: string; asks?: number };   // asks: the words so far are a question (last-rules; 0.9 when left out)
  // about: 'fact', and named, answerable, same_talk, follows, replies, edits and pledge 0.1, when left out
  judge?: { for_fidget: number; verb: Verb; person: string; about?: About; named?: number; answerable?: number; same_talk?: number; follows?: number; replies?: number; edits?: number; pledge?: number }
    & { sends?: number; drops?: number }   // sends and drops: 0.1 when left out
    & { open_reply?: number }   // a reply left to him: 0.1 when left out
    & { new_message?: number }   // last-rules: beside a waiting draft, one more message (0.9 when left out: a line that writes one)
    & { own_reply?: number }   // the wearer's own answer to a new message his suggestion waits under: 0.1 when left out
    & { about_draft?: number }   // a question about the draft that waits itself: 0.1 when left out
    & { unlisted?: number }   // with nobody the inbox matched, the line names someone none of those offered is: 0.1 when left out
    & { someone_else?: number };   // with a card on the lens and nobody the inbox matched, the line means someone else: 0.1 when left out
  rewritten?: Record<string, number>;   // a draft written again, by its new text: whether it is right (0.9 when left out)
  again?: Record<string, number>;       // a new promise, by an open promise's text: whether it is that one again (0.1 when left out)
  failAgain?: boolean;                   // jevFetch only: the call that asks whether a promise is an open one again fails
  scan?: Record<string, number>;
  cut?: { at: string; p: number; asks?: number };   // words still coming in: the question that ends at these words, picked with p; asks as in partial
  continues?: number;                // a line after a question taken early: whether it carries that question on (default 0.1)
  holdJudge?: boolean;   // the judge call waits for release()
  holdLine?: string;     // jevFetch only: a judge call whose line holds this text waits for release()
  throws?: Error;        // every call rejects with this
  tokens?: number;       // tokens reported per call (default 100)
}

const P = 0.95;
const pick = (key: string) => ({ choice: key, confidence: P, probabilities: { [key]: P } });

function personAnswer(question: JevQuestion | undefined, chat: string | undefined) {
  const key = (chat ?? 'none').replace(/\W/g, '_');
  const offered = question?.type === 'choice' && key in question.criteria;
  // Offered from the talk, a person's option is keyed by their name.
  const name = SAMPLE_CHATS.find((c) => c.chat === chat)?.name;
  const talk = name !== undefined && question?.type === 'choice' ? Object.keys(question.criteria).find((k) => k.startsWith('talk_') && question.criteria[k].includes(quoted(name))) : undefined;
  return pick(offered ? key : talk ?? 'none');
}

/** What a scripted Jev answers to one call, read from the keys of the questions it is asked. */
export function jevAnswers(script: JevScript, questions: Record<string, JevQuestion>, state: Record<string, unknown> = {}): Record<string, unknown> {
  if ('cut' in questions) {
    const q = questions.cut;
    const c = script.cut;
    const key = c && q.type === 'choice' ? Object.keys(q.criteria).find((k) => k !== 'none' && q.criteria[k].includes(quoted(c.at))) : undefined;
    return { cut: key && c ? { choice: key, confidence: c.p, probabilities: { [key]: c.p, none: 1 - c.p } } : pick('none'), asks: { noul: c?.asks ?? 0.9 } };
  }
  if ('m0' in questions) {
    const out: Record<string, unknown> = {};
    for (const [key, q] of Object.entries(questions)) {
      const own = q.instructions.split(' (Just before it,')[0];   // the message itself, not the one before it
      const hit = Object.entries(script.scan ?? {}).find(([text]) => own.includes(quoted(text)));
      out[key] = { noul: hit ? hit[1] : 0.1 };
    }
    return out;
  }
  if ('rewritten' in questions) {
    const written = Object.entries(script.rewritten ?? {}).find(([text]) => String(state.new ?? '').endsWith(quoted(text)));
    return { rewritten: { noul: written ? written[1] : 0.9 } };
  }
  if (Object.keys(questions).some((k) => k.startsWith('again_'))) {
    const out: Record<string, unknown> = {};
    for (const [key, q] of Object.entries(questions)) out[key] = { noul: Object.entries(script.again ?? {}).find(([text]) => q.instructions.includes(quoted(text)))?.[1] ?? 0.1 };
    return out;
  }
  // Beside a waiting draft, a line asked on its own whether it asks for one more message: the judge's new_message, 0.9 when left out.
  if ('new_message' in questions && !('verb' in questions)) return { new_message: { noul: script.judge?.new_message ?? 0.9 } };
  // A line whose judge picked none of the people the inbox matched, asked on its own whether it names someone else: the judge's unlisted.
  if ('unlisted' in questions && !('verb' in questions)) return { unlisted: { noul: script.judge?.unlisted ?? 0.1 } };
  if ('verb' in questions) {
    const j: NonNullable<JevScript['judge']> = script.judge ?? { for_fidget: 0.1, verb: 'none', person: 'none' };
    const out: Record<string, unknown> = {
      for_fidget: { noul: j.for_fidget }, verb: pick(j.verb), about: pick(j.about ?? 'fact'), person: personAnswer(questions.person, j.person), named: { noul: j.named ?? 0.1 },
    };
    if ('continues' in questions) out.continues = { noul: script.continues ?? 0.1 };
    for (const key of ['answerable', 'same_talk', 'follows', 'replies', 'edits', 'pledge'] as const) if (key in questions) out[key] = { noul: j[key] ?? 0.1 };
    if ('sends' in questions) out.sends = { noul: j.sends ?? 0.1 };
    if ('drops' in questions) out.drops = { noul: j.drops ?? 0.1 };
    if ('open_reply' in questions) out.open_reply = { noul: j.open_reply ?? 0.1 };
    if ('new_message' in questions) out.new_message = { noul: j.new_message ?? 0.9 };
    if ('own_reply' in questions) out.own_reply = { noul: j.own_reply ?? 0.1 };
    if ('about_draft' in questions) out.about_draft = { noul: j.about_draft ?? 0.1 };
    if ('unlisted' in questions) out.unlisted = { noul: j.unlisted ?? 0.1 };
    if ('someone_else' in questions) out.someone_else = { noul: j.someone_else ?? 0.1 };
    return out;
  }
  const p = script.partial ?? { for_fidget: 0.1, person: 'none' };
  return { for_fidget: { noul: p.for_fidget }, person: personAnswer(questions.person, p.person), ...('asks' in questions ? { asks: { noul: p.asks ?? 0.9 } } : {}) };
}

export interface JevCall { state: Record<string, unknown>; questions: Record<string, JevQuestion> }

export function scriptedJev(script: JevScript): Jev & { calls: JevCall[]; release(): void } {
  const calls: JevCall[] = [];
  let open: () => void = () => {};
  const gate = new Promise<void>((resolve) => { open = resolve; });
  return {
    calls,
    release: () => open(),
    async ask(state, questions) {
      calls.push({ state, questions });
      if (script.throws) throw script.throws;
      if (script.holdJudge && 'verb' in questions) await gate;
      return { answers: jevAnswers(script, questions, state), tokens: script.tokens ?? 100 };
    },
  };
}

/** A fetch that answers Jev's endpoint from a script, for code that builds its own Jev client. Other URLs go to `other`. */
export function jevFetch(script: JevScript, other?: typeof fetch): typeof fetch & { jevCalls: JevCall[]; release(): void } {
  const jevCalls: JevCall[] = [];
  let waiting: (() => void)[] = [];
  const f = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith('https://api.typesafe.ai/')) {
      if (!other) throw new Error(`jevFetch: unexpected ${url}`);
      return other(input, init);
    }
    const body = JSON.parse(String(init?.body)) as JevCall;
    jevCalls.push({ state: body.state, questions: body.questions });
    if (script.throws) return new Response(null, { status: 503 });
    if (script.failAgain && Object.keys(body.questions).some((k) => k.startsWith('again_'))) return new Response(null, { status: 503 });
    if (script.holdLine && 'verb' in body.questions && String(body.state.line).includes(script.holdLine)) {
      await new Promise<void>((resolve) => waiting.push(resolve));
    }
    const json = { model: 'jev-latest', answers: jevAnswers(script, body.questions, body.state), usage: { input_tokens: script.tokens ?? 100 } };
    return new Response(JSON.stringify(json), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const release = () => { const w = waiting; waiting = []; w.forEach((go) => go()); };
  return Object.assign(f as typeof fetch, { jevCalls, release });
}

// ---- the writer ----

/**
 * words: the line as it grows; the last one is the result. hold: the write waits for release(), even after an abort. steps: what the
 * writer hands back before its words, in order: a line the lens never sees (head), or a look in another chat (look: name and what).
 */
export interface WriteScript { words?: string[]; result?: WriteResult; hold?: boolean; steps?: ({ head: [HeadKey, string] } | { look: [string, string] })[] }

function resultOf(job: WriteJob, s: WriteScript): WriteResult {
  if (s.result) return s.result;
  const text = s.words?.at(-1);
  if (!text) return { ok: false, why: 'failed' };
  if ((job.kind === 'ask' || job.kind === 'summary') && /^not found\.?$/i.test(text.trim())) return { ok: false, why: 'notfound' };
  if ((job.kind === 'whisper' || job.kind === 'pledge' || ('overheard' in job && job.overheard === true)) && /^skip\.?$/i.test(text.trim())) return { ok: false, why: 'skipped' };
  if (job.kind === 'tell' && /^nothing to send\.?$/i.test(text.trim())) return { ok: false, why: 'empty' };
  if (job.kind === 'reply' && /^nothing to suggest\.?$/i.test(text.trim())) return { ok: false, why: 'empty' };
  if (job.kind === 'chat' && /^mine\.?$/i.test(text.trim())) return { ok: false, why: 'mine' };
  return { ok: true, text };
}

/** One script for every job, or one per job in order (the last one repeats). */
export function scriptedWriter(scripts: WriteScript | WriteScript[] = {}): Writer & { jobs: WriteJob[]; looked: string[]; release(): void } {
  const list = Array.isArray(scripts) ? scripts : [scripts];
  const jobs: WriteJob[] = [];
  const looked: string[] = [];   // what each look gave back, as the writer would read it
  let waiting: (() => void)[] = [];
  return {
    jobs,
    looked,
    release: () => { const w = waiting; waiting = []; w.forEach((go) => go()); },
    async write(job, onWords, _signal, hooks) {
      const s = list[Math.min(jobs.length, list.length - 1)] ?? {};
      jobs.push(job);
      if (s.hold) await new Promise<void>((resolve) => waiting.push(resolve));
      for (const step of s.steps ?? []) {
        if ('head' in step) hooks?.head?.(...step.head);
        else looked.push(await (hooks?.look?.(...step.look) ?? Promise.resolve('(no look)')));
      }
      const result = resultOf(job, s);
      // As the real writer does, words that end in "Skip.", "Nothing to send.", "Nothing to suggest." or "Mine." are never handed over.
      const held = !result.ok && (result.why === 'skipped' || result.why === 'empty' || result.why === 'mine');
      if (!held) for (const w of s.words ?? []) onWords(w);
      return result;
    },
  };
}

/**
 * An Anthropic client whose streams write the given lines, one per request (the last one repeats). A held line waits for release().
 * confirm: what a request of the kind `confirm` answers, when it gives one; such a request then takes no line.
 */
export function fakeAnthropic(
  lines: { words: string[]; stop?: string; hold?: boolean }[], confirm: () => string | undefined = () => undefined,
): AnthropicLike & { calls: Record<string, unknown>[]; release(): void } {
  let used = 0;
  const calls: Record<string, unknown>[] = [];
  let waiting: (() => void)[] = [];
  return {
    calls,
    release: () => { const w = waiting; waiting = []; w.forEach((go) => go()); },
    beta: {
      messages: {
        stream(params, options): StreamLike {
          const decided = params.system === systemFor('confirm') ? confirm() : undefined;
          const line = decided !== undefined ? { words: [decided] } : lines[Math.min(used++, lines.length - 1)] ?? { words: [] };
          calls.push(params);
          const signal = options?.signal;
          return {
            async *[Symbol.asyncIterator]() {
              if (line.hold) await new Promise<void>((resolve) => waiting.push(resolve));
              let sent = '';
              for (const w of line.words) {
                if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
                yield { type: 'content_block_delta', delta: { type: 'text_delta', text: w.slice(sent.length) } };
                sent = w;
              }
            },
            finalMessage: async () => ({ stop_reason: line.stop ?? 'end_turn' }),
          };
        },
      },
    },
  };
}

// ---- the inbox ----

export interface InboxScript {
  plant?: { chat: string; text: string };                 // one more message from the other person, the newest in the chat
  fail?: { people?: Error; messages?: Error; send?: Error };
  empty?: boolean;                                        // no chat holds a message, and there are no recent chats
  deliveries?: Delivery[];                                // send's own answer, then delivery(), take these in order; the last one repeats
}

export interface RecordingInbox extends Inbox {
  reads: { chat: string; limit: number; before?: string }[];
  recents: number[];
  queries: string[];
  sends: { chat: string; text: string; key: string }[];
}

/** The sample inbox, recording what is asked of it, with an optional planted message and scripted failures. */
export function recordingInbox(now: () => Date, script: InboxScript = {}, opts: { arrived?: boolean; added?: Added[]; arrive?: Arrive } = {}): RecordingInbox {
  const base = createSampleInbox(now, opts);
  const reads: RecordingInbox['reads'] = [];
  const queries: string[] = [];
  const recents: number[] = [];
  const sends: RecordingInbox['sends'] = [];
  const deliveries = [...(script.deliveries ?? [])];
  const nextDelivery = (): Delivery | undefined => (deliveries.length > 1 ? deliveries.shift() : deliveries[0]);
  return {
    sample: true,
    reads,
    recents,
    queries,
    sends,
    async people(query) {
      queries.push(query);
      if (script.fail?.people) throw script.fail.people;
      return base.people(query);
    },
    async recent(limit) {
      recents.push(limit);
      if (script.fail?.people) throw script.fail.people;
      return script.empty ? [] : base.recent(limit);
    },
    names: () => base.names(),
    async messages(chat, limit, before) {
      reads.push(before === undefined ? { chat, limit } : { chat, limit, before });
      if (script.fail?.messages) throw script.fail.messages;
      if (script.empty) return [];
      const plant = script.plant;
      if (!plant || plant.chat !== chat) return base.messages(chat, limit, before);
      const planted: InboxMessage = {
        id: `${chat}_planted`, mine: false, from: SAMPLE_CHATS.find((c) => c.chat === chat)?.name ?? '', text: plant.text,
        at: new Date(now().getTime() - 60_000).toISOString(),
      };
      const rest = await base.messages(chat, limit, before);
      const fits = before === undefined || planted.at < before;
      return (fits ? [planted, ...rest] : rest).slice(0, Math.min(limit, 100));
    },
    async send(chat, text, key) {
      sends.push({ chat, text, key });
      if (script.fail?.send) throw script.fail.send;
      const done = await base.send(chat, text, key);
      return { id: done.id, delivery: nextDelivery() ?? done.delivery };
    },
    async delivery(id) {
      return nextDelivery() ?? base.delivery(id);
    },
    watch: (on, life) => base.watch(on, life),
    handover: () => base.handover!(),
    owes: () => base.owes!(),
  };
}

/** A sample person by chat id, as the sample inbox would give it. */
export async function samplePerson(chat: string): Promise<InboxPerson> {
  const c = SAMPLE_CHATS.find((x) => x.chat === chat);
  const found = c && (await createSampleInbox(() => NOW).people(c.name)).find((p) => p.chat === chat);
  if (!found) throw new Error(`no sample person ${chat}`);
  return found;
}
