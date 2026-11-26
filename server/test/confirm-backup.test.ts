// confirm's second request goes at standard speed: when fast mode is slow to answer at all, the same request sent again is slow
// beside it, and a one-word answer gains nothing from fast output. Every other kind sends the same request again, as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import { CONFIRM_MS } from '../src/engine/turn';
import { createWriter } from '../src/writer/claude';
import { systemFor, type WriteJob } from '../src/writer/prompts';
import { claudeStreams, wrote, type ClaudeScript } from './fake-stream';
import { NOW, jevFetch, recorder, recordingInbox, type JevScript, type RecordingInbox } from './fakes';

const CONFIRM: WriteJob = {
  kind: 'confirm', said: 'Send it.', to: 'Mia Korhonen', network: 'telegram', draft: "I'm ten minutes late.",
  talk: [{ who: 'wearer', text: 'Send it.', secs: 0 }], now: '2026-11-25T15:00:00Z',
};
const JONAS_CHAT = [{ from: 'Jonas Berg', text: 'Is Leo still doing game night on Sunday? What time?', at: '2026-11-25T14:54:00Z', mine: false }];
const OTHERS: WriteJob[] = [
  { kind: 'tell', said: 'Tell Jonas yes, Sunday at six.', to: 'Jonas Berg', network: 'telegram', chat: JONAS_CHAT },
  { kind: 'ask', question: 'Where did Jonas say to meet?', who: 'Jonas Berg', network: 'telegram', messages: [{ from: 'Jonas Berg', text: 'Meet by the station clock at 17:40', at: '2026-11-24T21:14:00Z', mine: false }] },
  { kind: 'whisper', question: 'How far away is the moon?', now: '2026-11-25T15:00:00Z' },
];

/** A request that answers `word` with its first event `at` ms after it is sent. */
const answersAt = (word: string, at: number): ClaudeScript => ({ steps: [{ start: true, at }, { text: word, at }] });
const fast = (p: Record<string, unknown>) => p.speed === 'fast';

describe('confirm\'s second request', () => {
  afterEach(() => { vi.useRealTimers(); });

  /** One write on fake timers: the pending result, and the client's requests as they are sent. */
  function writing(job: WriteJob, scripts: (params: Record<string, unknown>, n: number) => ClaudeScript) {
    vi.useFakeTimers();
    const client = claudeStreams(scripts);
    const pending = createWriter({ client, zone: 'UTC' }).write(job, () => {});
    return { client, pending };
  }

  it('goes after 900 ms with no event from the first, at standard speed and otherwise the same, and the word that comes first is read', async () => {
    const w = writing(CONFIRM, (p, n) => (n === 0 ? answersAt('Drop.', 6_000) : answersAt('Send.', 500)));
    await vi.advanceTimersByTimeAsync(899);
    expect(w.client.calls).toHaveLength(1);
    expect(w.client.calls[0].speed).toBe('fast');
    await vi.advanceTimersByTimeAsync(1);
    expect(w.client.calls).toHaveLength(2);
    const { speed: _speed, ...standard } = w.client.calls[0];
    expect(w.client.calls[1]).toEqual(standard);
    await vi.advanceTimersByTimeAsync(500);
    expect(await w.pending).toEqual({ ok: true, text: 'Send.' });
    expect(w.client.aborted[0]).toBe(true);
  });

  it('is stopped when the first writes first, and the first\'s word is read', async () => {
    const w = writing(CONFIRM, (p, n) => (n === 0 ? answersAt('Drop.', 1_000) : answersAt('Send.', 800)));
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await w.pending).toEqual({ ok: true, text: 'Drop.' });
    expect(w.client.calls).toHaveLength(2);
    expect(w.client.aborted[1]).toBe(true);
  });

  it('is never sent when the first starts its stream in time, and never a third time', async () => {
    const once = writing(CONFIRM, () => answersAt('Send.', 700));
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await once.pending).toEqual({ ok: true, text: 'Send.' });
    expect(once.client.calls).toHaveLength(1);
    vi.useRealTimers();
    const slow = writing(CONFIRM, () => answersAt('Send.', 6_000));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await slow.pending).toEqual({ ok: true, text: 'Send.' });
    expect(slow.client.calls).toHaveLength(2);
  });

  it('goes at once, at standard speed, when the first fails early', async () => {
    const w = writing(CONFIRM, (p, n) => (n === 0 ? { steps: [{ fail: 529, at: 300 }] } : answersAt('Send.', 100)));
    await vi.advanceTimersByTimeAsync(350);
    expect(w.client.calls).toHaveLength(2);
    expect(w.client.calls[1]).not.toHaveProperty('speed');
    await vi.advanceTimersByTimeAsync(500);
    expect(await w.pending).toEqual({ ok: true, text: 'Send.' });
  });

  it('a rate limit on the first is still retried by the first itself, at standard speed', async () => {
    const w = writing(CONFIRM, (p, n) => (n === 0 ? { steps: [{ fail: 429, at: 100 }] } : answersAt('Send.', 200)));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await w.pending).toEqual({ ok: true, text: 'Send.' });
    expect(w.client.calls).toHaveLength(2);
    expect(w.client.calls[1]).not.toHaveProperty('speed');
  });

  it('every other kind sends the same request again, at fast speed', async () => {
    for (const job of OTHERS) {
      vi.useRealTimers();
      const words = job.kind === 'tell' ? 'answers: 1\nYes, Sunday at six.' : job.kind === 'ask' ? 'from: 1\nBy the station clock.' : 'About 384,400 km.';
      const w = writing(job, (p, n) => (n === 0 ? answersAt(words, 6_000) : answersAt(words, 500)));
      await vi.advanceTimersByTimeAsync(2_000);
      expect((await w.pending).ok, job.kind).toBe(true);
      expect(w.client.calls, job.kind).toHaveLength(2);
      expect(w.client.calls[1], job.kind).toEqual(w.client.calls[0]);
      expect(w.client.calls[1].speed, job.kind).toBe('fast');
    }
  });
});

// ---- in a session ----

const HELLO = JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki', picked: [], arrived: true });
const SEND_IT: JevScript['judge'] = { for_fidget: 0.89, verb: 'tell', person: 'none', sends: 0.89, drops: 0.01, edits: 0.03, new_message: 0.02 };
const drafts = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'draft' ? [e] : []));

describe('"Send it." while fast mode is slow to answer confirm', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('the standard-speed second request answers, and the send starts within two seconds, long before CONFIRM_MS', async () => {
    vi.useFakeTimers({ now: NOW });
    const script: JevScript = { judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' } };
    const { events, emit } = recorder();
    // As in the film's take that lost its send: confirm at fast speed has said nothing at five seconds, its second request too.
    const anthropic = claudeStreams((params) => {
      if (params.system === systemFor('tell')) return wrote('answers: none\nRunning ten minutes late, sorry!');
      if (params.system === systemFor('confirm')) return fast(params) ? answersAt('Send.', 7_000) : answersAt('Send.', 600);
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
    void session.onText(JSON.stringify({ t: 'say', text: "Tell Mia I'm ten minutes late." }));
    await vi.advanceTimersByTimeAsync(100);
    const d = drafts(events)[0];
    expect(d).toMatchObject({ text: 'Running ten minutes late, sorry!' });
    await vi.advanceTimersByTimeAsync(3_000);
    script.judge = SEND_IT;
    const mark = events.length;
    void session.onText(JSON.stringify({ t: 'say', text: 'Send it.', heard: true, who: 'self' }));
    await vi.advanceTimersByTimeAsync(2_000);
    expect(events.slice(mark)).toEqual([{ t: 'sendit', id: d.id }]);
    const confirms = anthropic.calls.filter((c) => c.system === systemFor('confirm'));
    expect(confirms.map((c) => c.speed ?? 'standard')).toEqual(['fast', 'standard']);
    await vi.advanceTimersByTimeAsync(CONFIRM_MS + 5_000);
    expect(events.slice(mark)).toEqual([{ t: 'sendit', id: d.id }]);
    expect(inbox!.sends).toEqual([]);
  });
});
