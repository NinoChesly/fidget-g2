// The tour's step for his voice, G4b: after G3's tap wakes him and G4 shows it, before G5's first line, he reads the ready text
// out loud so Fidget knows his voice. The tour and the reading together, as the app puts them: the reading's card through the lens
// the tour watches. Read: the done moment, then G5. Skipped (the phone's Skip, a swipe, or his help after a while with nothing
// read), or missed twice: on to G5 with nothing kept. Also the ears, which open the microphone for a reading with no hold, and a
// new socket, which is told a reading is under way.
import { describe, expect, it } from 'vitest';
import { READ_TEXT, READ_WORDS, type ClientMessage } from '@fidget/shared';
import { createEars, type Hearing } from '../src/ears';
import { openSession, type WebSocketLike } from '../src/session';
import { HELP_ACT_MS, HELP_MS, createTour } from '../src/tour';
import { CORNER, PHONE } from '../src/tour-copy';
import { copyFor, type TourView } from '../src/tour-phone';
import type { Card } from '../src/types';
import { DONE_MS, MISSED_MS, READING_MS, createVoice } from '../src/voice';
import { fakeClock } from './fake-clock';

const ALL = READ_WORDS.length;
const silence = () => new Uint8Array(3200);
/** 100 ms of a steady tone loud enough to count as voiced. */
function voiced(): Uint8Array {
  const out = new Uint8Array(3200);
  const view = new DataView(out.buffer);
  for (let i = 0; i < 1600; i += 1) view.setInt16(i * 2, Math.round(8000 * Math.sin(i / 3)), true);
  return out;
}

function world(o: { listen?: 'always' | 'hold'; kept?: boolean; note?: string } = {}) {
  const clock = fakeClock(0);
  const sent: ClientMessage[] = [];
  const mic: boolean[] = [];
  const views: (TourView | null)[] = [];
  const steps: string[] = [];
  const w = {
    clock, sent, mic, views, steps,
    card: { k: 'dark' } as Card,
    tour: null as unknown as ReturnType<typeof createTour>,
    /** A card on the lens, as the controller puts it: the tour sees it. */
    show(c: Card) {
      w.card = c;
      w.tour.seen(c);
    },
    lines: () => null as readonly [string, string] | null,
    boxes: [] as (readonly [string, string] | null)[],
  };
  const voice = createVoice({
    store: { get: async () => '', set: async () => undefined },
    clock, keeps: false, show: () => undefined, told: () => true,
    send: (m) => { sent.push(m); return true; },
    out: () => undefined,
    lens: (c) => {
      if (c !== null) w.show(c);
      else if (w.card.k === 'reading') w.show({ k: 'dark' });
    },
    mic: (on) => mic.push(on),
  });
  w.tour = createTour({
    clock,
    store: { get: async () => '', set: async () => undefined },
    keeps: true,
    look: (l) => w.boxes.push(l?.box?.lines ?? null),
    splash: () => Promise.resolve(),
    put: (c) => void (w.card = c),
    card: () => w.card,
    settled: () => true,
    input: () => undefined,
    say: () => true,
    pass: () => undefined,
    drop: () => undefined,
    keep: () => undefined,
    online: () => true,
    touring: () => undefined,
    reschedule: () => undefined,
    listen: () => o.listen ?? 'always',
    voices: () => 'all',
    setListen: () => undefined,
    setVoices: () => undefined,
    phone: (v) => views.push(v),
    lensCard: () => undefined,
    reached: (where) => steps.push(where),
    read: () => o.kept !== true && voice.teach({ tries: 2, tour: true }),
    unread: () => voice.stop(),
    ...(o.note === undefined ? {} : { readNote: o.note }),
  });
  return { ...w, voice, w, box: () => w.boxes.at(-1) ?? null };
}

/** From a first open, on the phone's buttons, through G3's tap and G4, to G4b. */
async function toG4b(o: Parameters<typeof world>[0] = {}) {
  const r = world(o);
  await r.tour.start('stored');
  for (let i = 0; i < 8; i++) r.tour.act();
  r.clock.advance(300 + 6000);
  r.tour.act();               // G3: tap for me
  r.clock.advance(3000);      // G4's moment
  return r;
}

/** He reads: a second of sound, then the session says how far he came. */
function read(r: ReturnType<typeof world>, steps: number[]) {
  for (const words of steps) {
    for (let i = 0; i < 10; i++) r.voice.frame(voiced());
    r.clock.advance(1000);
    r.voice.event({ t: 'read', words });
  }
}

describe('the tour\'s step for his voice', () => {
  for (const listen of ['always', 'hold'] as const) {
    it(`comes after G4 and before G5, in ${listen === 'always' ? 'always listening' : 'hold to talk'}: he asks, the card stands, the microphone is on with no hold`, async () => {
      const r = await toG4b({ listen });
      expect(r.w.steps).toEqual(['G1', 'P1', 'P1b', 'P2', 'P3', 'P3b', 'P4', 'P5', 'G2', 'G3', 'G4', 'G4b']);
      expect(r.w.card).toEqual({ k: 'reading', read: 0, state: 'reading', skip: true });
      expect(r.box()).toEqual(CORNER.read);
      expect(r.sent).toEqual([{ t: 'read', on: true }]);
      expect(r.mic).toEqual([true]);
      expect(r.views.at(-1)).toMatchObject({ screen: 'G4b' });
    });
  }

  it('read to the end: his words light up, he is pleased, and once the lens is given back it is G5', async () => {
    const r = await toG4b();
    read(r, [3, 9, 13, 18]);
    expect(r.w.card).toEqual({ k: 'reading', read: 18, state: 'reading', skip: true });
    read(r, [ALL]);
    expect(r.w.card).toMatchObject({ state: 'done' });
    expect(r.box()).toEqual(CORNER.readGot);
    expect(r.tour.step()).toBe('G4b');
    r.clock.advance(DONE_MS);
    expect(r.tour.step()).toBe('G5');
    expect(r.sent.filter((m) => m.t === 'read')).toEqual([{ t: 'read', on: true }, { t: 'read', on: false }]);
    expect(r.voice.clip()).not.toBeNull();
  });

  it('the phone\'s Skip, or a swipe on the lens, skips it: nothing kept, read off, on to G5', async () => {
    for (const how of ['phone', 'down', 'up'] as const) {
      const r = await toG4b();
      read(r, [3]);
      if (how === 'phone') r.tour.act();
      else expect(r.tour.input({ t: how })).toBe(true);
      expect(r.tour.step(), how).toBe('G5');
      expect(r.sent.at(-1)).toEqual({ t: 'read', on: false });
      expect(r.mic.at(-1)).toBe(false);
      expect(r.voice.clip()).toBeNull();
      expect(r.w.card).toMatchObject({ k: 'tour' });   // G5's prompt
    }
  });

  it('a tap is the reading\'s: nothing while he reads, and once more at once on a missed try, where the hint says so', async () => {
    const r = await toG4b();
    expect(r.tour.input({ t: 'tap' })).toBe(false);
    expect(r.voice.input({ t: 'tap' })).toBe(true);
    expect(r.tour.step()).toBe('G4b');
    read(r, [2]);
    r.clock.advance(10_000);
    expect(r.w.card).toEqual({ k: 'reading', read: 0, state: 'missed', again: true, skip: true });
    expect(r.voice.input({ t: 'tap' })).toBe(true);
    expect(r.w.card).toEqual({ k: 'reading', read: 0, state: 'reading', skip: true });
    expect(r.box()).toEqual(CORNER.read);
    expect(r.tour.step()).toBe('G4b');
  });

  it('nothing read for a while: he offers to skip it himself, and the tour goes on by itself (the idle path)', async () => {
    const r = await toG4b();
    r.clock.advance(HELP_MS);
    expect(r.box()).toEqual(CORNER.shyRead);
    r.clock.advance(HELP_ACT_MS);
    expect(r.tour.step()).toBe('G5');
    expect(r.voice.clip()).toBeNull();
  });

  it('the same while the microphone hears only silence: the first try is missed, the second begins, and the help still skips it', async () => {
    const r = await toG4b();
    for (let s = 0; s < 20 && r.tour.step() === 'G4b'; s++) {
      for (let i = 0; i < 10; i++) r.voice.frame(silence());
      r.clock.advance(1000);
    }
    expect(r.tour.step()).toBe('G5');
    expect(r.boxes).toContainEqual(CORNER.readMissed);
  });

  it('missed twice while he reads on but never to the end: once more by itself, then on to G5 with nothing kept', async () => {
    const r = await toG4b();
    const slow = (n: number) => Array.from({ length: n }, (_, i) => 1 + Math.floor(i / 2));
    read(r, slow(READING_MS / 1000));
    expect(r.w.card).toEqual({ k: 'reading', read: 0, state: 'missed', again: true, skip: true });
    expect(r.box()).toEqual(CORNER.readMissed);
    r.clock.advance(MISSED_MS);
    expect(r.w.card).toEqual({ k: 'reading', read: 0, state: 'reading', skip: true });
    expect(r.box()).toEqual(CORNER.read);
    read(r, slow(READING_MS / 1000));
    expect(r.box()).toEqual(CORNER.readNever);
    expect(r.tour.step()).toBe('G4b');
    r.clock.advance(MISSED_MS);
    expect(r.tour.step()).toBe('G5');
    expect(r.voice.clip()).toBeNull();
    expect(r.sent.filter((m) => m.t === 'read').map((m) => (m as { on: boolean }).on)).toEqual([true, false, true, false]);
  });

  it('with a voice kept already, or no microphone to read with, the step is passed over', async () => {
    const r = await toG4b({ kept: true });
    expect(r.w.steps.slice(-2)).toEqual(['G4b', 'G5']);
    expect(r.sent).toEqual([]);
  });

  it('the phone shows the line, the text and Skip; a host whose microphone must be turned on says so in its own words', async () => {
    const r = await toG4b();
    expect(copyFor(r.views.at(-1)!)).toEqual({ line: 'Read this out loud, so I know your voice.', quiet: 'It is on your glasses too.', field: READ_TEXT, action: 'Skip', read: 0 });
    read(r, [9]);
    expect(r.views.at(-1)).toMatchObject({ screen: 'G4b', read: 9 });
    const b = await toG4b({ note: 'Click Talk to him, then read it out loud.' });
    expect(copyFor(b.views.at(-1)!)).toEqual({ ...PHONE.G4b, quiet: 'Click Talk to him, then read it out loud.', read: 0 });
    const h = await toG4b({ listen: 'hold' });
    expect(copyFor(h.views.at(-1)!).line).toBe(PHONE.G4b.line);   // no hold is asked for
  });
});

describe('the ears for a reading', () => {
  const ON: Hearing = { listen: 'always', held: false, record: false, front: true, worn: true, ready: true, voices: 'all' };
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const setup = () => {
    const mic: boolean[] = [];
    const ears = createEars({ mic: async (on) => { mic.push(on); return true; }, out: () => undefined, clock: fakeClock(), onMic: () => undefined });
    return { ears, mic };
  };

  it('open the microphone in hold to talk with no hold, and off the record, while he reads; then close it again', async () => {
    const { ears, mic } = setup();
    ears.want({ ...ON, listen: 'hold' });
    await settle();
    expect(mic).toEqual([]);
    ears.want({ ...ON, listen: 'hold', reading: true });
    await settle();
    expect(mic).toEqual([true]);
    ears.want({ ...ON, listen: 'hold', reading: false });
    await settle();
    expect(mic).toEqual([true, false]);
    ears.want({ ...ON, record: true, reading: true });
    await settle();
    expect(mic).toEqual([true, false, true]);
  });

  it('still need the glasses on and the app in front', async () => {
    const { ears, mic } = setup();
    ears.want({ ...ON, worn: false, reading: true });
    ears.want({ ...ON, front: false, reading: true });
    await settle();
    expect(mic).toEqual([]);
  });
});

describe('a new socket while he reads', () => {
  class Socket implements WebSocketLike {
    binaryType: BinaryType = 'blob';
    readyState = 0;
    bufferedAmount = 0;
    onopen: ((ev: Event) => void) | null = null;
    onmessage: ((ev: MessageEvent) => void) | null = null;
    onclose: ((ev: CloseEvent) => void) | null = null;
    onerror: ((ev: Event) => void) | null = null;
    readonly written: string[] = [];
    send(data: string | BufferSource): void { if (typeof data === 'string') this.written.push(data); }
    close(): void { this.readyState = 3; }
    open(): void { this.readyState = 1; this.onopen?.(new Event('open')); }
    drop(): void { this.readyState = 3; this.onclose?.({ code: 1006 } as CloseEvent); }
    kinds(): string[] { return this.written.map((x) => (JSON.parse(x) as ClientMessage).t); }
  }

  it('is told so right after its hello and the clip, so his reading never reaches it as a line', () => {
    let reading = true;
    const clock = fakeClock(0);
    const sockets: Socket[] = [];
    openSession({
      url: 'ws://127.0.0.1/session', hello: () => ({ mode: 'sample', listen: 'always', zone: 'UTC' }),
      socket: () => { const s = new Socket(); sockets.push(s); return s; },
      clock, onEvent: () => {}, onLink: () => {}, clip: () => 'AAAA', reading: () => reading,
    });
    sockets[0].open();
    expect(sockets[0].kinds()).toEqual(['hello', 'clip', 'read']);
    expect(JSON.parse(sockets[0].written[2])).toEqual({ t: 'read', on: true });
    reading = false;
    sockets[0].drop();
    clock.advance(1_000);
    sockets.at(-1)!.open();
    expect(sockets.at(-1)!.kinds()).toEqual(['hello', 'clip']);
  });
});
