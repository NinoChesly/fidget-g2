// Speech to text slow to open: its socket's handshake never completes. An open gets five seconds, then counts as failed, so the
// wearer is told hearing is down and the wait before the next open follows. Fakes only: a connect that never resolves. No network.
import { describe, expect, it } from 'vitest';
import { fakeAnthropic, flush } from './fakes';
import { kinds, rig } from './session-rig';

const frame = () => new Uint8Array(3200).fill(7);   // 100 ms of sound

describe('a speech-to-text socket that never opens and never fails', () => {
  it('is given up after five seconds, and the wearer is told hearing is down', async () => {
    let opens = 0;
    const connect = () => { opens += 1; return new Promise<never>(() => {}); };
    const s = await rig({ anthropic: fakeAnthropic([{ words: [] }]), connect });
    s.session.onAudio(frame());
    await s.clock.advance(4_900);
    expect(kinds(s.events).filter((k) => k === 'error:speech')).toHaveLength(0);
    await s.clock.advance(200);
    expect(kinds(s.events).filter((k) => k === 'error:speech')).toHaveLength(1);
    expect(opens).toBe(1);
  });

  it('is tried again after the wait that follows a failed open: thirty seconds of talk are not lost in silence', async () => {
    let opens = 0;
    const connect = () => { opens += 1; return new Promise<never>(() => {}); };
    const s = await rig({ anthropic: fakeAnthropic([{ words: [] }]), connect });
    for (let ms = 0; ms < 30_000; ms += 500) {
      s.session.onAudio(frame());
      await s.clock.advance(500);
    }
    await flush();
    expect(opens).toBeGreaterThan(1);
    expect(kinds(s.events).filter((k) => k === 'error:speech').length).toBeGreaterThan(1);
  });

  it('that opens late, after it was given up, is closed and not used', async () => {
    let resolveOpen: (s: { send(): void; close(): void; addEventListener(): void }) => void = () => {};
    let closed = 0;
    const connect = () => new Promise<never>((resolve) => { resolveOpen = resolve as never; });
    const s = await rig({ anthropic: fakeAnthropic([{ words: [] }]), connect: connect as never });
    s.session.onAudio(frame());
    await s.clock.advance(5_100);
    resolveOpen({ send: () => {}, close: () => { closed += 1; }, addEventListener: () => {} });
    await flush();
    expect(closed).toBe(1);
  });
});
