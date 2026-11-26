// The weather service slow: a forecast request that never answers. The fetch is given up after three seconds and tried again
// later, and only a session's first line waits for it, never the lines after. Fakes only: Live and a Session on a fake clock,
// whose only other fetch (the forecast) never answers. No network.
import { describe, expect, it } from 'vitest';
import { Live, LIVE_WAIT_MS, RETRY_MS } from '../src/live/live';
import { MET_URL } from '../src/live/weather';
import { NOW, ZONE, fakeAnthropic, fakeClock, flush } from './fakes';
import { rig, say } from './session-rig';

const PLACE = { city: 'Wellington', region: 'Wellington Region', country: 'New Zealand', lat: -41.29, lon: 174.78 };

/** A forecast fetch that never answers, recording each call and whether it was let go. */
function hanging() {
  const calls: { aborted: () => boolean }[] = [];
  const fetch = ((_input: RequestInfo | URL, init?: RequestInit) => {
    const signal = init?.signal ?? undefined;
    calls.push({ aborted: () => signal?.aborted === true });
    return new Promise<Response>(() => {});
  }) as unknown as typeof globalThis.fetch;
  return { fetch, calls };
}

describe('a forecast that never answers', () => {
  it('is given up after three seconds, and asked again after the wait that follows a failed fetch', async () => {
    const clock = fakeClock(NOW);
    const h = hanging();
    const live = new Live({ place: PLACE, fetch: h.fetch, now: clock.now, set: clock.set, clear: clock.clear });
    live.start();
    await clock.advance(2_900);
    expect(h.calls[0].aborted()).toBe(false);
    await clock.advance(200);
    expect(h.calls[0].aborted()).toBe(true);
    expect(h.calls).toHaveLength(1);
    await clock.advance(RETRY_MS);
    expect(h.calls).toHaveLength(2);
  });

  it('holds a session\'s first line for at most 1.5 s, and no line after it, even while the fetch is still out', async () => {
    const clock = fakeClock(NOW);
    const live = new Live({ place: PLACE, fetch: hanging().fetch, now: clock.now, set: clock.set, clear: clock.clear });
    live.start();
    let first = false;
    const one = live.now(ZONE).then(() => { first = true; });
    await clock.advance(LIVE_WAIT_MS - 1);
    expect(first).toBe(false);
    await clock.advance(1);
    await one;
    expect(first).toBe(true);
    let second = false;
    void live.now(ZONE).then(() => { second = true; });   // half a second later: the fetch is still out
    await flush();
    expect(second).toBe(true);
  });

  it('in a session: the third typed line, two minutes in, is judged at once, not 1.5 s late', async () => {
    const other = (async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.startsWith(MET_URL)) return new Promise<Response>(() => {});
      throw new Error(`unexpected ${url}`);
    }) as typeof fetch;
    const s = await rig({ anthropic: fakeAnthropic([{ words: ['About 384,400 km.'] }]), other, jev: { judge: { for_fidget: 0.97, verb: 'ask', person: 'none', about: 'world', answerable: 0.95 } }, deps: { place: PLACE } });
    const judged = () => s.fetch.jevCalls.filter((c) => 'verb' in c.questions).length;
    for (const [i, at] of [[1, 0], [2, 60_000], [3, 60_000]] as const) {
      await s.clock.advance(at);
      void s.session.onText(say('How far away is the moon?'));
      await flush();
      if (i > 1) expect(judged()).toBe(i);   // the line has reached the judge without waiting for the forecast
      await s.clock.advance(LIVE_WAIT_MS);
      await flush();
      expect(judged()).toBe(i);
    }
  });
});
