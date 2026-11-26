// A writer request that opens and then says nothing: each request has a limit on the session's clock (to its first event, and
// between events), and past it the job has failed. A typed line then shows the engine card, a suggestion nobody asked for goes
// without a word, a gist is left out, and the session is free for what comes next. Fakes only. No network.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { createWriter, type StreamLike } from '../src/writer/claude';
import { systemFor, type WriteJob } from '../src/writer/prompts';
import { claudeStreams } from './fake-stream';
import { fakeAnthropic, fakeClock, flush, NOW } from './fakes';
import { HELLO_ALL, kinds, rig, say } from './session-rig';

const of = <T extends ServerEvent['t']>(events: ServerEvent[], t: T) => events.flatMap((e) => (e.t === t ? [e as Extract<ServerEvent, { t: T }>] : []));
const ASK: WriteJob = {
  kind: 'ask',
  question: 'What did Mia say about dinner?',
  who: 'Mia Korhonen',
  network: 'telegram',
  messages: [{ from: 'Mia Korhonen', text: 'Dinner is at eight.', at: '2026-11-23T19:14:00Z', mine: false }],
};

/** A writer whose every request never answers, but a promise read from a message, which says Skip. at once. */
function stalled() {
  const inner = fakeAnthropic([{ words: ['never'], hold: true }]);
  const skip: StreamLike = {
    async *[Symbol.asyncIterator]() { yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Skip.' } }; },
    finalMessage: async () => ({ stop_reason: 'end_turn' }),
  };
  return { ...inner, beta: { messages: { stream: (params: Record<string, unknown>, options?: { signal?: AbortSignal }) => (params.system === systemFor('pledge') ? skip : inner.beta.messages.stream(params, options)) } } };
}

/** The writer on a clock the test moves, as the session gives it its own. */
function onClock() {
  const clock = fakeClock(NOW);
  const after = (ms: number, fn: () => void) => { const h = clock.set(fn, ms); return () => clock.clear(h); };
  return { clock, after };
}

describe('one writer request', () => {
  it('with no event at all is given up after fifteen seconds, and the job has failed', async () => {
    const { clock, after } = onClock();
    let out: unknown = 'pending';
    void createWriter({ client: stalled(), zone: 'UTC', hedgeMs: 900, after }).write(ASK, () => {}).then((r) => { out = r; });
    await clock.advance(14_000);
    expect(out).toBe('pending');
    await clock.advance(1_500);
    expect(out).toEqual({ ok: false, why: 'failed' });
  });

  it('that wrote and then stops is given up a few seconds after its last event', async () => {
    const { clock, after } = onClock();
    const client = claudeStreams([{ steps: [{ text: 'Mia said' }, { text: ' she', at: 60_000 }] }]);
    let out: unknown = 'pending';
    const words: string[] = [];
    void createWriter({ client, zone: 'UTC', hedgeMs: 0, after }).write(ASK, (w) => words.push(w)).then((r) => { out = r; });
    await clock.advance(10_000);
    expect(out).toEqual({ ok: false, why: 'failed' });
  });

  it('that keeps writing is never cut', async () => {
    const { clock, after } = onClock();
    const client = claudeStreams([{ steps: [{ text: 'Mia said' }, { text: ' dinner is at eight.', at: 50 }] }]);
    void clock;
    const out = createWriter({ client, zone: 'UTC', hedgeMs: 0, after }).write(ASK, () => {});
    expect(await out).toEqual({ ok: true, text: 'Mia said dinner is at eight.' });
  });
});

describe('a reply he suggests for a new message, whose writer never answers', () => {
  it('does not keep the next person\'s new message off the lens: Leo writes 40 s after Mia, and his message comes', async () => {
    const hello = JSON.stringify({ ...JSON.parse(HELLO_ALL), arrive: { chat: 's_leo', text: 'Where are you meeting Jonas before the match?', afterMs: 60_000 } });
    const s = await rig({ anthropic: stalled(), hello, realInbox: true, deps: { suggestOnArrival: true } });
    await s.clock.advance(21_000);
    await flush();
    expect(of(s.events, 'incoming').map((e) => e.person.name)).toEqual(['Mia Korhonen']);
    await s.clock.advance(5 * 60_000);
    await flush();
    expect(of(s.events, 'incoming').map((e) => e.person.name)).toEqual(['Mia Korhonen', 'Leo Salminen']);
    expect(kinds(s.events).filter((k) => k.startsWith('error'))).toEqual([]);   // nobody asked for it: it goes without a word
  });
});

describe('a typed line whose writer never answers', () => {
  it('ends in the engine card within a minute, instead of a lens that goes dark on a session still held', async () => {
    const s = await rig({ anthropic: stalled(), hello: HELLO_ALL, realInbox: true, jev: { judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna' } } });
    void s.session.onText(say('Tell Anna I am at the pharmacy.'));
    await flush();
    expect(kinds(s.events)).toContain('catch');
    await s.clock.advance(60_000);
    await flush();
    expect(kinds(s.events).filter((k) => k.startsWith('error'))).toEqual(['error:engine']);
  });

  it('does not keep a new message off the lens for as long as the request hangs: Mia writes at 20 s, and comes', async () => {
    const s = await rig({ anthropic: stalled(), hello: HELLO_ALL, realInbox: true, jev: { judge: { for_fidget: 0.97, verb: 'tell', person: 's_anna' } } });
    void s.session.onText(say('Tell Anna I am at the pharmacy.'));
    await flush();
    await s.clock.advance(5 * 60_000);
    await flush();
    expect(of(s.events, 'incoming').map((e) => e.person.name)).toEqual(['Mia Korhonen']);
  });
});

describe('the gist of a long new message, whose writer never answers', () => {
  it('is left out once the request is given up: the message comes alone, not never', async () => {
    const long = 'Where are you meeting Jonas before the match on Saturday, and should I bring the tickets or will you pick them up on the way?';
    const hello = JSON.stringify({ ...JSON.parse(HELLO_ALL), arrive: { chat: 's_leo', text: long, afterMs: 60_000 } });
    const s = await rig({ anthropic: stalled(), hello, realInbox: true });
    await s.clock.advance(60_000 + 20_000);
    await flush();
    const leo = of(s.events, 'incoming').find((e) => e.person.name === 'Leo Salminen');
    expect(leo?.message.text).toBe(long);
    expect(leo?.gist).toBeNull();
  });
});
