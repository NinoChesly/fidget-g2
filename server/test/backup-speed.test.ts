// The second request of a write goes at standard speed, whatever its kind: every answer the writer gives is short, and when fast
// mode is slow to answer at all, the same request sent again is slow beside it, while one at standard speed answers in its own time.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import { createWriter, type WriteHooks } from '../src/writer/claude';
import { systemFor, type WriteJob } from '../src/writer/prompts';
import { claudeStreams, wrote, type ClaudeScript } from './fake-stream';
import { NOW, jevFetch, recorder, recordingInbox, type JevScript } from './fakes';

const AT = '2026-11-25T15:00:00Z';
const JONAS = [{ from: 'Jonas Berg', text: 'Is Leo still doing game night on Sunday? What time?', at: '2026-11-25T14:54:00Z', mine: false }];

/** One job of every kind the writer has, with the words a request for it writes. A kind with no job here does not compile. */
const JOBS: { [K in WriteJob['kind']]: { job: Extract<WriteJob, { kind: K }>; words: string } } = {
  ask: { job: { kind: 'ask', question: 'What did Jonas ask?', who: 'Jonas Berg', network: 'telegram', messages: JONAS }, words: 'from: 1\nWhat time game night is.' },
  tell: { job: { kind: 'tell', said: 'Tell Jonas yes, Sunday at six.', to: 'Jonas Berg', network: 'telegram', chat: JONAS }, words: 'answers: 1\nYes, Sunday at six.' },
  reply: { job: { kind: 'reply', said: 'Reply to Jonas.', to: 'Jonas Berg', network: 'telegram', chat: JONAS, talk: [{ who: 'wearer', text: 'Sunday at six, yes.' }], now: AT }, words: 'answers: 1\nYes, Sunday at six.' },
  summary: { job: { kind: 'summary', question: "What's new with Jonas?", who: 'Jonas Berg', network: 'telegram', now: AT, messages: JONAS }, words: 'from: 1\nJonas asks what time game night is on Sunday.' },
  inbox: {
    job: { kind: 'inbox', question: 'Who wrote to me today?', now: AT, chats: [{ name: 'Jonas Berg', network: 'telegram', lastAt: JONAS[0].at, unread: 1, messages: JONAS }] },
    words: 'Jonas asks what time game night is on Sunday.\nfrom: 1',
  },
  gist: { job: { kind: 'gist', who: 'Jonas Berg', network: 'telegram', text: JONAS[0].text }, words: 'Asks what time game night is on Sunday.' },
  chat: { job: { kind: 'chat', question: 'How tall is the Eiffel Tower?', now: AT }, words: 'About 330 metres.' },
  whisper: { job: { kind: 'whisper', question: 'How tall is the Eiffel Tower?', now: AT }, words: 'About 330 metres.' },
  pledge: {
    job: { kind: 'pledge', said: "I'll send you the deck by Friday.", voice: 'wearer', from: 'talk', to: null, talk: [], now: AT, names: ['Jonas Berg'] },
    words: 'Send the deck by Friday.\nwho: none\ndue: 2026-11-27T09:00\nowed: them',
  },
  promises: { job: { kind: 'promises', question: 'What did I promise?', now: AT, open: [{ text: 'Send the deck by Friday.', mine: true, name: null, due: null, at: AT }] }, words: 'You promised to send the deck by Friday.' },
  nudge: { job: { kind: 'nudge', to: 'Jonas Berg', network: 'telegram', promise: 'Jonas sends you the photos.', said: AT, now: AT, recent: JONAS }, words: 'Hey Jonas, any chance you could send the photos?' },
  confirm: { job: { kind: 'confirm', said: 'Send it.', to: 'Jonas Berg', network: 'telegram', draft: 'Yes, Sunday at six.', talk: [{ who: 'wearer', text: 'Send it.', secs: 0 }], now: AT }, words: 'Send.' },
  recall: { job: { kind: 'recall', question: "When is Leo's birthday?", now: AT, notes: [{ about: 'Leo Salminen', mine: false, text: "Leo's birthday is on Saturday.", at: AT }] }, words: 'from: 1\nOn Saturday.' },
};

/** A request that writes `words` with its first event `at` ms after it is sent. */
const writesAt = (words: string, at: number): ClaudeScript => ({ steps: [{ start: true, at }, { text: words, at }] });
const withoutSpeed = ({ speed: _speed, ...standard }: Record<string, unknown>) => standard;

describe('the second request of a write', () => {
  afterEach(() => { vi.useRealTimers(); });

  /** One write on fake timers: the pending result, and the client's requests as they are sent. */
  function writing(job: WriteJob, scripts: (params: Record<string, unknown>, n: number) => ClaudeScript, hooks?: WriteHooks) {
    vi.useFakeTimers();
    const client = claudeStreams(scripts);
    const pending = createWriter({ client, zone: 'UTC' }).write(job, () => {}, undefined, hooks);
    return { client, pending };
  }

  it('goes at standard speed for every kind, otherwise the same request, after 900 ms with no event from the first', async () => {
    for (const { job, words } of Object.values(JOBS)) {
      vi.useRealTimers();
      const w = writing(job, (p, n) => (n === 0 ? writesAt(words, 6_000) : writesAt(words, 500)));
      await vi.advanceTimersByTimeAsync(899);
      expect(w.client.calls, job.kind).toHaveLength(1);
      expect(w.client.calls[0].speed, job.kind).toBe('fast');
      await vi.advanceTimersByTimeAsync(1);
      expect(w.client.calls, job.kind).toHaveLength(2);
      expect(w.client.calls[1], job.kind).not.toHaveProperty('speed');
      expect(w.client.calls[1], job.kind).toEqual(withoutSpeed(w.client.calls[0]));
      await vi.advanceTimersByTimeAsync(500);
      expect((await w.pending).ok, job.kind).toBe(true);
      expect(w.client.aborted[0], job.kind).toBe(true);
    }
  });

  it('loses to the first when the first writes first, and is stopped', async () => {
    const { job, words } = JOBS.ask;
    const w = writing(job, (p, n) => (n === 0 ? writesAt(words, 1_000) : writesAt('from: 1\nSomething else.', 800)));
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await w.pending).toEqual({ ok: true, text: 'What time game night is.' });
    expect(w.client.calls).toHaveLength(2);
    expect(w.client.aborted[1]).toBe(true);
  });

  it('goes at once, at standard speed, when the first fails before it writes', async () => {
    for (const { job, words } of [JOBS.tell, JOBS.whisper]) {
      vi.useRealTimers();
      const w = writing(job, (p, n) => (n === 0 ? { steps: [{ fail: 529, at: 300 }] } : writesAt(words, 100)));
      await vi.advanceTimersByTimeAsync(350);
      expect(w.client.calls, job.kind).toHaveLength(2);
      expect(w.client.calls[1], job.kind).toEqual(withoutSpeed(w.client.calls[0]));
      await vi.advanceTimersByTimeAsync(500);
      expect((await w.pending).ok, job.kind).toBe(true);
    }
  });

  it('keeps the look tool, and each request of a message that looks has its own second one at standard speed', async () => {
    const { job } = JOBS.tell;
    const look = { id: 'toolu_1', input: { name: 'Leo Salminen', what: 'When is game night?' } };
    // The first request looks at once; the request that goes on after the look says nothing at fast speed.
    const w = writing(job, (p, n) => {
      if (n === 0) return { steps: [{ start: true, at: 100 }, { text: 'answers: 1\n', at: 100 }, { tool: look, at: 150 }] };
      return p.speed === 'fast' ? writesAt('uses: L1\nNever read.', 9_000) : writesAt('uses: L1\nYes, Sunday at six.', 400);
    }, { look: async () => 'L1. «Leo Salminen»: «Game night moved to Sunday, my place at six»' });
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await w.pending).toEqual({ ok: true, text: 'Yes, Sunday at six.' });
    expect(w.client.calls.map((c) => c.speed ?? 'standard')).toEqual(['fast', 'fast', 'standard']);
    expect(w.client.calls[2]).toEqual(withoutSpeed(w.client.calls[1]));
    expect(w.client.calls[2].tools).toEqual([expect.objectContaining({ name: 'look' })]);
    expect(w.client.calls[2].messages).toHaveLength(3);   // the line, the look it asked for and what the look found
  });
});

// ---- in a session ----

const HELLO = JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [], arrived: true });
const drafts = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'draft' ? [e] : []));

describe('a message to send while fast mode is slow to answer', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('is written by the standard-speed second request, about a second and a half after the line', async () => {
    vi.useFakeTimers({ now: NOW });
    const script: JevScript = { judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' } };
    const { events, emit } = recorder();
    // The message's writer says nothing for seven seconds at fast speed; at standard speed it writes in 600 ms.
    const anthropic = claudeStreams((params) => {
      if (params.system !== systemFor('tell')) return wrote('Skip.');
      return params.speed === 'fast' ? writesAt('answers: none\nNever read.', 7_000) : writesAt("answers: none\nI'm ten minutes late.", 600);
    });
    let n = 0;
    const deps: SessionDeps = {
      anthropic, jevKey: 'jk_test', fetch: jevFetch(script), emit, now: () => new Date(), setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
      newId: () => { n += 1; return `d${n}`; },
      sampleOff: false, callBudget: 1000, hedgeMs: 900, earlyCatch: false, jevAllowed: async () => true,
      makeInbox: () => recordingInbox(() => new Date(), {}, { arrived: true }),
      connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
    };
    const session = new Session(deps);
    await session.onText(HELLO);
    void session.onText(JSON.stringify({ t: 'say', text: "Tell Mia I'm ten minutes late." }));
    await vi.advanceTimersByTimeAsync(1_400);
    expect(drafts(events)).toEqual([]);
    await vi.advanceTimersByTimeAsync(600);
    expect(drafts(events)).toMatchObject([{ text: "I'm ten minutes late.", person: { chat: 's_mia' } }]);
    const tells = anthropic.calls.filter((c) => c.system === systemFor('tell'));
    expect(tells.map((c) => c.speed ?? 'standard')).toEqual(['fast', 'standard']);
  });
});
