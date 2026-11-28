// The writer on a server started with WRITER_SPEED "standard": every request of a write goes at standard speed, the first
// one too, and is otherwise the request it would have been. Left out, the first goes in fast mode and only its second at
// standard speed.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWriter } from '../src/writer/claude';
import type { WriteJob } from '../src/writer/prompts';
import { claudeStreams, wrote, type ClaudeScript } from './fake-stream';

const AT = '2026-11-25T15:00:00Z';
const JONAS = [{ from: 'Jonas Berg', text: 'Is Leo still doing game night on Sunday? What time?', at: '2026-11-25T14:54:00Z', mine: false }];
const JOBS: { job: WriteJob; words: string }[] = [
  { job: { kind: 'chat', question: 'How tall is the Eiffel Tower?', now: AT }, words: 'About 330 metres.' },
  { job: { kind: 'tell', said: 'Tell Jonas yes, Sunday at six.', to: 'Jonas Berg', network: 'telegram', chat: JONAS }, words: 'answers: 1\nYes, Sunday at six.' },
  { job: { kind: 'ask', question: 'What did Jonas ask?', who: 'Jonas Berg', network: 'telegram', messages: JONAS }, words: 'from: 1\nWhat time game night is.' },
  { job: { kind: 'gist', who: 'Jonas Berg', network: 'telegram', text: JONAS[0].text }, words: 'Asks what time game night is on Sunday.' },
  { job: { kind: 'confirm', said: 'Send it.', to: 'Jonas Berg', network: 'telegram', draft: 'Yes, Sunday at six.', talk: [{ who: 'wearer', text: 'Send it.', secs: 0 }], now: AT }, words: 'Send.' },
];
const writesAt = (words: string, at: number): ClaudeScript => ({ steps: [{ start: true, at }, { text: words, at }] });
const withoutSpeed = ({ speed: _speed, ...standard }: Record<string, unknown>) => standard;

afterEach(() => { vi.useRealTimers(); });

describe('the writer at standard speed', () => {
  it('sends each kind\'s request with no speed, and otherwise as the request it sends in fast mode', async () => {
    for (const { job, words } of JOBS) {
      const fast = claudeStreams([wrote(words)]);
      const standard = claudeStreams([wrote(words)]);
      const a = await createWriter({ client: fast, zone: 'UTC' }).write(job, () => {});
      const b = await createWriter({ client: standard, zone: 'UTC', standardSpeed: true }).write(job, () => {});
      expect(b, job.kind).toEqual(a);
      expect(fast.calls[0].speed, job.kind).toBe('fast');
      expect(standard.calls, job.kind).toHaveLength(1);
      expect(standard.calls[0], job.kind).not.toHaveProperty('speed');
      expect(standard.calls[0], job.kind).toEqual(withoutSpeed(fast.calls[0]));
    }
  });

  it('sends its second request the same as its first, after 900 ms with no event', async () => {
    vi.useFakeTimers();
    const { job, words } = JOBS[0];
    const client = claudeStreams((_p, n) => (n === 0 ? writesAt(words, 6_000) : writesAt(words, 500)));
    const pending = createWriter({ client, zone: 'UTC', standardSpeed: true }).write(job, () => {});
    await vi.advanceTimersByTimeAsync(899);
    expect(client.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(client.calls).toHaveLength(2);
    for (const call of client.calls) expect(call).not.toHaveProperty('speed');
    expect(client.calls[1]).toEqual(client.calls[0]);
    await vi.advanceTimersByTimeAsync(600);
    expect(await pending).toEqual({ ok: true, text: 'About 330 metres.' });
  });

  it('is not what a writer does when it is not asked: its first request goes in fast mode', async () => {
    for (const standardSpeed of [undefined, false]) {
      const client = claudeStreams([wrote('About 330 metres.')]);
      await createWriter({ client, zone: 'UTC', ...(standardSpeed === undefined ? {} : { standardSpeed }) }).write(JOBS[0].job, () => {});
      expect(client.calls[0].speed).toBe('fast');
    }
  });
});
