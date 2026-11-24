import { describe, expect, it } from 'vitest';
import { CHUNK_BYTES, CHUNK_MS, HOLD_TAIL_MS, createEars, type Hearing } from '../src/ears';
import { fakeClock } from './fake-clock';

const ON: Hearing = { listen: 'always', held: false, record: false, front: true, worn: true, ready: true };

/** Lets the microphone's promises settle. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function voice(bytes: number, value = 7): Uint8Array {
  return new Uint8Array(bytes).fill(value);
}

function setup(opts: { refuse?: boolean } = {}) {
  const clock = fakeClock();
  const mic: boolean[] = [];
  const sent: Uint8Array[] = [];
  const reports: boolean[] = [];
  const ears = createEars({
    mic: async (on) => {
      mic.push(on);
      return on ? !opts.refuse : true;
    },
    out: (pcm) => sent.push(pcm),
    clock,
    onMic: (ok) => reports.push(ok),
  });
  return { clock, mic, sent, reports, ears };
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

describe('the ears: only the wearer leaves the phone', () => {
  it('passes a self frame on as it is', () => {
    const { ears, sent, clock } = setup();
    ears.want(ON);
    ears.frame(voice(320, 9), 'self');
    clock.advance(CHUNK_MS);
    expect(sent).toEqual([voice(320, 9)]);
  });

  it('sends an other frame of 320 bytes as 320 zeros', () => {
    const { ears, sent, clock } = setup();
    ears.want(ON);
    ears.frame(voice(320, 9), 'other');
    clock.advance(CHUNK_MS);
    expect(sent).toEqual([new Uint8Array(320)]);
  });

  it('passes unknown frames until a tagged frame is seen, and zeroes them after', () => {
    const { ears, sent, clock } = setup();
    ears.want(ON);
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
    ears.want(ON);
    ears.frame(voice(320, 4), 'other');
    ears.frame(voice(320, 5), 'unknown');
    clock.advance(CHUNK_MS);
    expect(sent).toEqual([new Uint8Array(640)]);
  });

  it('does not change the frame it was given', () => {
    const { ears, clock } = setup();
    ears.want(ON);
    const pcm = voice(320, 3);
    ears.frame(pcm, 'other');
    clock.advance(CHUNK_MS);
    expect(pcm).toEqual(voice(320, 3));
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
