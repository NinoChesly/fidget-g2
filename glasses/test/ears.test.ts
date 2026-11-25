import { describe, expect, it } from 'vitest';
import { CHUNK_BYTES, CHUNK_MS, HOLD_TAIL_MS, LEVELS_MS, MIC_RETRY_MS, OTHER_HOLD_MS, QUIET_UNDER_DB, SWITCH_MS, createEars, type Hearing } from '../src/ears';
import { fakeClock } from './fake-clock';

const ON: Hearing = { listen: 'always', held: false, record: false, front: true, worn: true, ready: true, voices: 'all' };
const MINE: Hearing = { ...ON, voices: 'mine' };

/** Lets the microphone's promises settle. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function voice(bytes: number, value = 7): Uint8Array {
  return new Uint8Array(bytes).fill(value);
}

/** Made-up audio: 16-bit samples of one loudness, `db` dBFS (their RMS), as long as `bytes`. */
function tone(bytes: number, db: number): Uint8Array {
  const out = new Uint8Array(bytes);
  const view = new DataView(out.buffer);
  const amp = Math.round(32768 * 10 ** (db / 20));
  for (let i = 0; i + 1 < bytes; i += 2) view.setInt16(i, i % 4 === 0 ? amp : -amp, true);
  return out;
}

function setup(opts: { refuse?: boolean } = {}) {
  const clock = fakeClock();
  const mic: boolean[] = [];
  const sent: Uint8Array[] = [];
  const voices: string[] = [];
  const reports: boolean[] = [];
  const ears = createEars({
    mic: async (on) => {
      mic.push(on);
      return on ? !opts.refuse : true;
    },
    out: (pcm, who) => {
      sent.push(pcm);
      voices.push(who);
    },
    clock,
    onMic: (ok) => reports.push(ok),
  });
  return { clock, mic, sent, voices, reports, ears };
}

describe('the ears: when the microphone is on', () => {
  it('is on with the app in front, the glasses worn, the server ready, on the record and always listening', async () => {
    const { ears, mic, reports } = setup();
    ears.want(ON);
    await settle();
    expect(mic).toEqual([true]);
    expect(reports).toEqual([true]);
  });

  it('starts off, and stays off when the first state says off', async () => {
    const { ears, mic } = setup();
    ears.want({ ...ON, ready: false });
    await settle();
    expect(mic).toEqual([]);
  });

  const breaks: [string, Partial<Hearing>][] = [
    ['the app leaves the front', { front: false }],
    ['the glasses come off', { worn: false }],
    ['the server is not ready', { ready: false }],
    ['Fidget is off the record', { record: true }],
    ['listening is hold to talk and no hold is on', { listen: 'hold', held: false }],
  ];
  for (const [what, change] of breaks) {
    it(`goes off when ${what}, and on again when it comes back`, async () => {
      const { ears, mic } = setup();
      ears.want(ON);
      ears.want({ ...ON, ...change });
      await settle();
      expect(mic).toEqual([true, false]);
      ears.want(ON);
      await settle();
      expect(mic).toEqual([true, false, true]);
    });
  }

  it('is on in hold mode while a hold is on', async () => {
    const { ears, mic } = setup();
    ears.want({ ...ON, listen: 'hold' });
    ears.want({ ...ON, listen: 'hold', held: true });
    await settle();
    expect(mic).toEqual([true]);
  });

  it('calls the microphone once for the same state given twice', async () => {
    const { ears, mic } = setup();
    ears.want(ON);
    ears.want({ ...ON });
    await settle();
    expect(mic).toEqual([true]);
  });

  it('calls the microphone only when the answer changes, not for every field', async () => {
    const { ears, mic } = setup();
    ears.want(ON);
    ears.want({ ...ON, held: true });
    ears.want({ ...ON, held: false });
    await settle();
    expect(mic).toEqual([true]);
  });

  it('tells onMic when the glasses refuse the microphone', async () => {
    const { ears, reports } = setup({ refuse: true });
    ears.want(ON);
    await settle();
    expect(reports).toEqual([false]);
  });

  it('asks again a second later when the glasses refuse, at most three times, and says when it is on', async () => {
    const clock = fakeClock();
    const calls: boolean[] = [];
    const reports: boolean[] = [];
    let refusals = 2;
    const ears = createEars({
      mic: async (on) => {
        calls.push(on);
        if (on && refusals > 0) {
          refusals--;
          return false;
        }
        return true;
      },
      out: () => {},
      clock,
      onMic: (ok) => reports.push(ok),
    });
    ears.want(ON);
    await settle();
    expect(calls).toEqual([true]);
    clock.advance(MIC_RETRY_MS);
    await settle();
    clock.advance(MIC_RETRY_MS);
    await settle();
    expect(calls).toEqual([true, true, true]);
    expect(reports).toEqual([false, false, true]);
  });

  it('stops asking after three tries more, and does not ask once the microphone is no longer wanted', async () => {
    const { ears, mic, clock } = setup({ refuse: true });
    ears.want(ON);
    for (let i = 0; i < 6; i++) {
      await settle();
      clock.advance(MIC_RETRY_MS);
    }
    await settle();
    expect(mic).toEqual([true, true, true, true]);

    const second = setup({ refuse: true });
    second.ears.want(ON);
    await settle();
    second.ears.want({ ...ON, front: false });
    await settle();
    second.clock.advance(MIC_RETRY_MS * 3);
    await settle();
    expect(second.mic).toEqual([true, false]);
  });

  it('tells onMic false when turning the microphone on throws', async () => {
    const clock = fakeClock();
    const reports: boolean[] = [];
    const ears = createEars({
      mic: async () => {
        throw new Error('no microphone');
      },
      out: () => {},
      clock,
      onMic: (ok) => reports.push(ok),
    });
    ears.want(ON);
    await settle();
    expect(reports).toEqual([false]);
  });

  it('does not tell onMic about turning it off', async () => {
    const { ears, reports } = setup();
    ears.want(ON);
    await settle();
    ears.want({ ...ON, front: false });
    await settle();
    expect(reports).toEqual([true]);
  });
});

describe('the ears: the tail after a hold', () => {
  it(`keeps the microphone on for ${HOLD_TAIL_MS} ms after a hold ends in hold mode`, async () => {
    const { ears, mic, clock } = setup();
    ears.want({ ...ON, listen: 'hold', held: true });
    ears.want({ ...ON, listen: 'hold', held: false });
    clock.advance(599);
    await settle();
    expect(mic).toEqual([true]);
    clock.advance(1);
    await settle();
    expect(mic).toEqual([true, false]);
  });

  it('passes the wearer on during the tail, and sends what was waiting when it ends', async () => {
    const { ears, sent, clock } = setup();
    ears.want({ ...ON, listen: 'hold', held: true });
    ears.want({ ...ON, listen: 'hold', held: false });
    clock.advance(550);
    ears.frame(voice(320), 'self');
    clock.advance(50);
    expect(sent.map((c) => c.length)).toEqual([320]);
  });

  it('drops a frame that arrives after the tail', async () => {
    const { ears, sent, clock } = setup();
    ears.want({ ...ON, listen: 'hold', held: true });
    ears.want({ ...ON, listen: 'hold', held: false });
    clock.advance(600);
    ears.frame(voice(320), 'self');
    clock.advance(1000);
    expect(sent).toEqual([]);
  });

  it('a new hold inside the tail keeps the microphone on without a call', async () => {
    const { ears, mic, clock } = setup();
    ears.want({ ...ON, listen: 'hold', held: true });
    ears.want({ ...ON, listen: 'hold', held: false });
    clock.advance(300);
    ears.want({ ...ON, listen: 'hold', held: true });
    clock.advance(1000);
    await settle();
    expect(mic).toEqual([true]);
  });

  it('the app leaving the front inside the tail stops the microphone at once', async () => {
    const { ears, mic, clock } = setup();
    ears.want({ ...ON, listen: 'hold', held: true });
    ears.want({ ...ON, listen: 'hold', held: false });
    clock.advance(100);
    ears.want({ ...ON, listen: 'hold', held: false, front: false });
    await settle();
    expect(mic).toEqual([true, false]);
    clock.advance(1000);
    await settle();
    expect(mic).toEqual([true, false]);
  });

  it('has no tail when listening is always and a hold ends', async () => {
    const { ears, mic } = setup();
    ears.want({ ...ON, held: true });
    ears.want({ ...ON, held: false });
    await settle();
    expect(mic).toEqual([true]);
  });
});

describe('the ears: only my voice, and only the wearer leaves the phone', () => {
  it('passes a self frame on as it is', () => {
    const { ears, sent, voices, clock } = setup();
    ears.want(MINE);
    ears.frame(voice(320, 9), 'self');
    clock.advance(CHUNK_MS);
    expect(sent).toEqual([voice(320, 9)]);
    expect(voices).toEqual(['self']);
  });

  it('sends an other frame of 320 bytes as 320 zeros, in the wearer\'s voice', () => {
    const { ears, sent, voices, clock } = setup();
    ears.want(MINE);
    ears.frame(voice(320, 9), 'other');
    clock.advance(CHUNK_MS);
    expect(sent).toEqual([new Uint8Array(320)]);
    expect(voices).toEqual(['self']);
  });

  it('sends a loud other voice as silence too, whatever the wearer\'s level, in the same chunk as the wearer, as before', () => {
    const { ears, sent, voices, clock } = setup();
    ears.want(MINE);
    for (let i = 0; i < 5; i++) ears.frame(tone(320, -20), 'self');
    for (let i = 0; i < 5; i++) ears.frame(tone(320, -6), 'other');
    expect(sent).toHaveLength(1);
    const expected = new Uint8Array(3200);
    expected.set(tone(1600, -20), 0);
    expect(sent[0]).toEqual(expected);
    ears.frame(tone(320, -60), 'other');
    ears.frame(tone(320, -20), 'self');
    clock.advance(CHUNK_MS);
    const second = new Uint8Array(640);
    second.set(tone(320, -20), 320);
    expect(sent[1]).toEqual(second);
    expect(voices).toEqual(['self', 'self']);
  });

  it('passes unknown frames until a tagged frame is seen, and zeroes them after', () => {
    const { ears, sent, clock } = setup();
    ears.want(MINE);
    ears.frame(voice(320, 5), 'unknown');
    clock.advance(CHUNK_MS);
    expect(sent).toEqual([voice(320, 5)]);
    ears.frame(voice(320, 6), 'self');
    ears.frame(voice(320, 5), 'unknown');
    clock.advance(CHUNK_MS);
    const expected = new Uint8Array(640);
    expected.fill(6, 0, 320);
    expect(sent[1]).toEqual(expected);
  });

  it('zeroes unknown frames after an other frame too', () => {
    const { ears, sent, clock } = setup();
    ears.want(MINE);
    ears.frame(voice(320, 4), 'other');
    ears.frame(voice(320, 5), 'unknown');
    clock.advance(CHUNK_MS);
    expect(sent).toEqual([new Uint8Array(640)]);
  });

  it('does not change the frame it was given', () => {
    const { ears, clock } = setup();
    ears.want(MINE);
    const pcm = voice(320, 3);
    ears.frame(pcm, 'other');
    clock.advance(CHUNK_MS);
    expect(pcm).toEqual(voice(320, 3));
  });
});

describe('the ears: the whole conversation', () => {
  // A switch of voice counts once the new tag has held SWITCH_MS: frames of 100 ms, three of them, are past it.
  const run = (ears: ReturnType<typeof setup>['ears'], pcm: Uint8Array, role: 'self' | 'other' | 'unknown', n = 3) => {
    for (let i = 0; i < n; i++) ears.frame(pcm, role);
  };

  it('sends another voice on as it is, in the voice other, while no level of the wearer\'s is known', () => {
    const { ears, sent, voices, clock } = setup();
    ears.want(ON);
    run(ears, tone(3200, -50), 'other');
    clock.advance(CHUNK_MS);
    expect(sent).toEqual([tone(3200, -50), tone(3200, -50), tone(3200, -50)]);
    expect(voices).toEqual(['other', 'other', 'other']);
  });

  it('never mixes voices in a chunk: a change of voice sends what is waiting first', () => {
    const { ears, sent, voices, clock } = setup();
    ears.want(ON);
    ears.frame(voice(1600, 1), 'self');
    ears.frame(voice(4800, 3), 'other');
    ears.frame(voice(4800, 4), 'other');
    clock.advance(CHUNK_MS);
    expect(sent).toEqual([voice(1600, 1), voice(4800, 3), voice(4800, 4)]);
    expect(voices).toEqual(['self', 'other', 'other']);
  });

  it(`switches voice only once the new tag has held ${SWITCH_MS} ms: a tag that flickers leaves the sentence in one voice`, () => {
    const { ears, sent, voices, clock } = setup();
    ears.want(ON);
    for (let i = 0; i < 21; i++) ears.frame(voice(320, i % 2 === 0 ? 1 : 2), i % 2 === 0 ? 'self' : 'other');
    clock.advance(CHUNK_MS);
    expect(voices.every((v) => v === 'self')).toBe(true);
    expect(sent.reduce((n, c) => n + c.length, 0)).toBe(6720);
    ears.frame(voice(320 * 24, 2), 'other');   // 240 ms: not yet
    expect(voices.every((v) => v === 'self')).toBe(true);
    ears.frame(voice(320, 2), 'other');        // 250 ms: the frames of the new voice go in it, from its first
    clock.advance(CHUNK_MS);
    expect(voices.at(-1)).toBe('other');
    expect(sent.filter((_, i) => voices[i] === 'other').reduce((n, c) => n + c.length, 0)).toBe(320 * 25);
  });

  it('takes an unknown frame as the wearer\'s until a tagged frame is seen, and a voiced one as another voice after', () => {
    const { ears, sent, voices, clock } = setup();
    ears.want(ON);
    ears.frame(voice(320, 5), 'unknown');
    clock.advance(CHUNK_MS);
    ears.frame(voice(320, 6), 'self');
    run(ears, voice(3200, 7), 'unknown');
    clock.advance(CHUNK_MS);
    expect(sent).toEqual([voice(320, 5), voice(320, 6), voice(3200, 7), voice(3200, 7), voice(3200, 7)]);
    expect(voices).toEqual(['self', 'self', 'other', 'other', 'other']);
  });

  it('keeps a quiet unknown frame in the voice that is speaking, so the pause after the wearer\'s sentence reaches his stream', () => {
    const { ears, voices, clock } = setup();
    ears.want(ON);
    run(ears, tone(3200, -20), 'self');
    run(ears, tone(3200, -70), 'unknown', 5);
    clock.advance(CHUNK_MS);
    expect(voices).toEqual(Array(8).fill('self'));
    run(ears, tone(3200, -20), 'other');
    run(ears, tone(3200, -70), 'unknown', 5);
    clock.advance(CHUNK_MS);
    expect(voices.slice(8)).toEqual(Array(8).fill('other'));
  });

  it('while the temple is held, takes every frame as the wearer\'s, whatever the glasses tagged it: the held line keeps all its words', () => {
    const { ears, sent, voices, clock } = setup();
    ears.want({ ...ON, listen: 'hold', held: true });
    run(ears, voice(3200, 9), 'other');
    ears.frame(voice(320, 9), 'self');
    run(ears, voice(3200, 9), 'unknown');
    clock.advance(CHUNK_MS);
    expect(voices.every((v) => v === 'self')).toBe(true);
    expect(sent.every((chunk) => chunk.every((b) => b === 9))).toBe(true);
  });

  it('with only the wearer\'s voice, a frame tagged as another voice is silence even while the temple is held: it never leaves the phone', () => {
    for (const listen of ['always', 'hold'] as const) {
      const { ears, sent, voices, clock } = setup();
      ears.want({ ...MINE, listen, held: true });
      run(ears, voice(3200, 9), 'other');
      ears.frame(voice(320, 9), 'self');
      clock.advance(CHUNK_MS);
      expect(voices.every((v) => v === 'self')).toBe(true);
      expect(sent.slice(0, 3)).toEqual([new Uint8Array(3200), new Uint8Array(3200), new Uint8Array(3200)]);
      expect(sent[3]).toEqual(voice(320, 9));
    }
  });

  it('in hold to talk, a frame tagged as another voice in the tail after the hold is still sent as silence', async () => {
    const { ears, sent, clock } = setup();
    ears.want({ ...ON, listen: 'hold', held: true });
    ears.want({ ...ON, listen: 'hold', held: false });
    await settle();
    ears.frame(voice(320, 9), 'other');
    clock.advance(CHUNK_MS);
    expect(sent).toEqual([new Uint8Array(320)]);
  });

  it(`sends another voice more than ${QUIET_UNDER_DB} dB under the median of the wearer's voiced chunks as silence of the same length`, () => {
    const { ears, sent, voices, clock } = setup();
    ears.want(ON);
    // The wearer at -20, -20 and -50 dBFS: the last is not voiced, so the median is -20.
    for (const db of [-20, -20, -50]) {
      ears.frame(tone(3200, db), 'self');
      clock.advance(100);
    }
    run(ears, tone(3200, -47), 'other');   // 27 dB under: across the room
    expect(voices.slice(3)).toEqual(['other', 'other', 'other']);
    expect(sent.slice(3)).toEqual([new Uint8Array(3200), new Uint8Array(3200), new Uint8Array(3200)]);
    clock.advance(1000);
    run(ears, tone(3200, -45), 'other');   // 25 dB under: in the conversation
    expect(sent.slice(6)).toEqual([tone(3200, -45), tone(3200, -45), tone(3200, -45)]);
  });

  it(`once another voice passes, passes it for ${OTHER_HOLD_MS} ms, so the soft ends of its words are not cut`, () => {
    const { ears, sent, clock } = setup();
    ears.want(ON);
    ears.frame(tone(3200, -20), 'self');
    run(ears, tone(3200, -30), 'other');
    clock.advance(OTHER_HOLD_MS - 1);
    ears.frame(tone(3200, -60), 'other');
    expect(sent.at(-1)).toEqual(tone(3200, -60));
    clock.advance(1);
    ears.frame(tone(3200, -60), 'other');
    expect(sent.at(-1)).toEqual(new Uint8Array(3200));
  });

  it('keeps the median of the last 30 seconds only, and of the voiced chunks only', () => {
    const { ears, sent, clock } = setup();
    ears.want(ON);
    for (let i = 0; i < 3; i++) ears.frame(tone(3200, -10), 'self');
    clock.advance(LEVELS_MS - 1000);
    ears.frame(tone(3200, -30), 'self');
    run(ears, tone(3200, -45), 'other');   // under -10 by 35, under -30 by 15; the median of -10, -10, -10, -30 is -10
    expect(sent.at(-1)).toEqual(new Uint8Array(3200));
    clock.advance(1001);
    ears.frame(tone(3200, -45), 'other');   // the loud chunks are older than 30 s: the median is -30
    expect(sent.at(-1)).toEqual(tone(3200, -45));
    clock.advance(LEVELS_MS);
    run(ears, tone(3200, -70), 'self', 5);
    run(ears, tone(3200, -80), 'other');   // the wearer's quiet is not his voice: no level is known, so it goes as it is
    expect(sent.at(-1)).toEqual(tone(3200, -80));
  });

  it('sends nothing of another voice while the microphone should be off', () => {
    const { ears, sent, clock } = setup();
    ears.want({ ...ON, ready: false });
    ears.frame(tone(320, -20), 'other');
    clock.advance(1000);
    expect(sent).toEqual([]);
  });
});

describe('the ears: chunks', () => {
  it(`sends ten frames of 320 bytes as one chunk of ${CHUNK_BYTES}`, () => {
    const { ears, sent } = setup();
    ears.want(ON);
    for (let i = 0; i < 10; i++) ears.frame(voice(320, i + 1), 'self');
    expect(sent.length).toBe(1);
    expect(sent[0].length).toBe(3200);
    expect(sent[0][0]).toBe(1);
    expect(sent[0][3199]).toBe(10);
  });

  it(`sends a single frame ${CHUNK_MS} ms after it arrived`, () => {
    const { ears, sent, clock } = setup();
    ears.want(ON);
    ears.frame(voice(320), 'self');
    clock.advance(149);
    expect(sent).toEqual([]);
    clock.advance(1);
    expect(sent.map((c) => c.length)).toEqual([320]);
  });

  it('times the chunk from the first waiting frame', () => {
    const { ears, sent, clock } = setup();
    ears.want(ON);
    ears.frame(voice(320), 'self');
    clock.advance(100);
    ears.frame(voice(320), 'self');
    clock.advance(50);
    expect(sent.map((c) => c.length)).toEqual([640]);
  });

  it('does not send the same frames twice once a full chunk has gone', () => {
    const { ears, sent, clock } = setup();
    ears.want(ON);
    for (let i = 0; i < 10; i++) ears.frame(voice(320), 'self');
    clock.advance(1000);
    expect(sent.length).toBe(1);
  });
});

describe('the ears: frames while the microphone should be off', () => {
  it('drops frames that arrive while the microphone should be off', () => {
    const { ears, sent, clock } = setup();
    ears.want({ ...ON, ready: false });
    ears.frame(voice(320), 'self');
    clock.advance(1000);
    expect(sent).toEqual([]);
  });

  it('front: false stops the microphone and drops what was waiting', async () => {
    const { ears, sent, mic, clock } = setup();
    ears.want(ON);
    ears.frame(voice(320), 'self');
    ears.want({ ...ON, front: false });
    await settle();
    expect(mic).toEqual([true, false]);
    clock.advance(1000);
    expect(sent).toEqual([]);
  });

  it('going off the record drops what was waiting', () => {
    const { ears, sent, clock } = setup();
    ears.want(ON);
    ears.frame(voice(320), 'self');
    ears.want({ ...ON, record: true });
    ears.frame(voice(320), 'self');
    clock.advance(1000);
    expect(sent).toEqual([]);
  });
});
