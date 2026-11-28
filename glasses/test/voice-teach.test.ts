// Teaching Fidget the wearer's voice by reading the ready text out loud: his sound goes to the session marked as a reading, the
// reading's card stands on the lens with the words read so far, and the session says how far along the text it has come. Read to
// the end: the clip (from his first voiced word) is kept and given to the session, and the lens says so. Nothing of the text for ten
// seconds, or thirty in all: missed, and nothing kept. Forgetting empties it and tells the session.
import { describe, expect, it } from 'vitest';
import { CLIP_MAX_BYTES, READ_WORDS, parseClientMessage, type ClientMessage } from '@fidget/shared';
import { DONE_MS, KEY, MISSED_MS, NOTHING_MS, OWED, READING_MS, createVoice, type VoiceView } from '../src/voice';
import type { Card } from '../src/types';
import { fakeClock } from './fake-clock';

const ALL = READ_WORDS.length;

/** 100 ms of a steady tone loud enough to count as voiced, or of silence. */
function frame(voiced: boolean): Uint8Array {
  const out = new Uint8Array(3200);
  const view = new DataView(out.buffer);
  for (let i = 0; i < 1600; i += 1) view.setInt16(i * 2, voiced ? Math.round(8000 * Math.sin(i / 3)) : 0, true);
  return out;
}

function rig(o: { stored?: string; keeps?: boolean; refuses?: boolean; offline?: boolean; owed?: boolean } = {}) {
  const clock = fakeClock(0);
  const views: VoiceView[] = [];
  const told: (string | null)[] = [];
  const sent: ClientMessage[] = [];
  const out: number[] = [];
  const lens: (Card | null)[] = [];
  const mic: boolean[] = [];
  const store = new Map<string, string>(o.stored === undefined ? [] : [[KEY, o.stored]]);
  if (o.owed) store.set(OWED, '1');
  const voice = createVoice({
    store: {
      get: async (k) => store.get(k) ?? '',
      set: async (k, v) => { if (!o.refuses) store.set(k, v); },
    },
    clock, keeps: o.keeps ?? true, show: (v) => views.push(v), told: (pcm) => { told.push(pcm); return !o.offline; },
    send: (m) => { if (o.offline) return false; sent.push(m); return true; },
    out: (pcm) => out.push(pcm.length),
    lens: (c) => lens.push(c),
    mic: (on) => mic.push(on),
  });
  /** He reads: `seconds` of sound, voiced but for the first half second, and the session says how far each second came. */
  const read = (seconds: number, steps: number[]) => {
    for (let s = 0; s < seconds; s += 1) {
      for (let i = 0; i < 10; i += 1) voice.frame(frame(s > 0 || i >= 5));
      clock.advance(1000);
      if (steps[s] !== undefined) voice.event({ t: 'read', words: steps[s] });
    }
  };
  return { voice, clock, views, told, sent, out, lens, mic, store, read, last: () => views.at(-1), card: () => lens.at(-1) };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const STEPS = [3, 7, 9, 13, 16, 18, 22, ALL];

describe('teaching his voice by reading', () => {
  it('reads the text to the end: read on, his sound to the session, the words brightening, then kept, said on the lens, and read off', async () => {
    const r = rig();
    await r.voice.start();
    expect(r.last()).toEqual({ state: 'none', read: 0 });
    expect(r.voice.teach()).toBe(true);
    expect(r.sent).toEqual([{ t: 'read', on: true }]);
    expect(r.mic).toEqual([true]);
    expect(r.card()).toEqual({ k: 'reading', read: 0, state: 'reading' });
    expect(r.last()).toEqual({ state: 'learning', read: 0 });
    expect(r.voice.frame(frame(false))).toBe(true);   // nothing else hears it, not even its silence
    r.read(8, STEPS);
    expect(r.out.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(8 * 32_000);
    expect(r.lens).toContainEqual({ k: 'reading', read: 13, state: 'reading' });
    expect(r.views).toContainEqual({ state: 'learning', read: 13 });
    await flush();
    expect(r.card()).toEqual({ k: 'reading', read: ALL, state: 'done' });
    expect(r.sent.at(-1)).toEqual({ t: 'read', on: false });
    expect(r.mic.at(-1)).toBe(false);
    expect(r.last()).toEqual({ state: 'kept', read: 0 });
    const clip = r.voice.clip()!;
    expect(r.store.get(KEY)).toBe(clip);
    expect(r.told).toEqual([clip]);
    expect(parseClientMessage(JSON.stringify({ t: 'clip', pcm: clip }))).toEqual({ t: 'clip', pcm: clip });
    // The clip runs from his first voiced word: the half second of silence before it is not in it.
    expect(atob(clip).length).toBe(8 * 32_000 - 5 * 3200);
    r.clock.advance(DONE_MS);
    expect(r.card()).toBeNull();
    expect(r.voice.frame(frame(true))).toBe(false);   // the ears hear again
  });

  it('a word dropped or misheard is the session\'s to pass over: what it says is how far it came', async () => {
    const r = rig();
    r.voice.teach();
    r.read(8, [3, 6, 9, 13, 16, 17, ALL]);
    await flush();
    expect(r.card()).toMatchObject({ state: 'done' });
  });

  it('nothing more of the text for ten seconds: missed, nothing kept, and the lens and phone say so', async () => {
    const r = rig();
    r.voice.teach();
    r.read(3, [3, 7]);   // then another text, or he stops
    r.clock.advance(NOTHING_MS - 2000);
    expect(r.card()).toMatchObject({ state: 'reading' });
    r.clock.advance(1100);
    expect(r.card()).toEqual({ k: 'reading', read: 0, state: 'missed', again: true });
    expect(r.last()).toEqual({ state: 'missed', read: 0 });
    expect(r.sent.at(-1)).toEqual({ t: 'read', on: false });
    expect(r.voice.clip()).toBeNull();
    expect(r.told).toEqual([]);
    r.clock.advance(MISSED_MS);
    expect(r.card()).toBeNull();
  });

  it('another text moves nothing: ten seconds from the first frame, and it is missed', () => {
    const r = rig();
    r.voice.teach();
    r.read(10, [1]);
    r.clock.advance(1000);
    expect(r.card()).toMatchObject({ state: 'missed' });
  });

  it('thirty seconds in all, however slowly it comes along: missed', () => {
    const r = rig();
    r.voice.teach();
    r.read(29, Array.from({ length: 29 }, (_, i) => Math.min(ALL - 1, 1 + Math.floor(i * 0.75))));
    expect(r.card()).toMatchObject({ state: 'reading' });
    r.read(2, []);
    expect(r.card()).toMatchObject({ state: 'missed' });
    expect(READING_MS).toBe(30_000);
  });

  it('its clock waits for the first frame: a browser whose microphone is not on yet misses nothing', () => {
    const r = rig();
    r.voice.teach();
    r.clock.advance(60_000);
    expect(r.card()).toEqual({ k: 'reading', read: 0, state: 'reading' });
  });

  it('a second try: a tap on the missed card reads again from nothing, and that one can be kept', async () => {
    const r = rig();
    r.voice.teach();
    r.read(1, []);
    r.clock.advance(NOTHING_MS);
    expect(r.voice.input({ t: 'tap' })).toBe(true);
    expect(r.card()).toEqual({ k: 'reading', read: 0, state: 'reading' });
    expect(r.sent.filter((m) => m.t === 'read')).toEqual([{ t: 'read', on: true }, { t: 'read', on: false }, { t: 'read', on: true }]);
    r.read(8, STEPS);
    await flush();
    expect(r.card()).toMatchObject({ state: 'done' });
  });

  it('with two tries the second begins by itself after the first is missed, the lens going straight back to the text; two missed end it', () => {
    const r = rig();
    r.voice.teach({ tries: 2, tour: true });
    expect(r.card()).toEqual({ k: 'reading', read: 0, state: 'reading', skip: true });
    r.read(1, []);
    r.clock.advance(NOTHING_MS);
    expect(r.card()).toEqual({ k: 'reading', read: 0, state: 'missed' });
    const at = r.lens.length;
    r.clock.advance(MISSED_MS);
    expect(r.lens.slice(at)).toEqual([{ k: 'reading', read: 0, state: 'reading', skip: true }]);
    r.read(1, []);
    r.clock.advance(NOTHING_MS);
    expect(r.card()).toEqual({ k: 'reading', read: 0, state: 'missed' });
    r.clock.advance(MISSED_MS);
    expect(r.card()).toBeNull();
    expect(r.voice.reading()).toBe(false);
  });

  it('a swipe, or Stop, ends the try with nothing kept: a voice kept before stays, and the lens is given back', async () => {
    const r = rig();
    r.voice.teach();
    r.read(8, STEPS);
    await flush();
    const kept = r.voice.clip();
    r.clock.advance(DONE_MS);
    r.voice.teach();
    r.read(2, [3, 7]);
    expect(r.voice.input({ t: 'down' })).toBe(true);
    expect(r.card()).toBeNull();
    expect(r.last()).toEqual({ state: 'kept', read: 0 });
    expect(r.voice.clip()).toBe(kept);
    expect(r.sent.at(-1)).toEqual({ t: 'read', on: false });
    r.voice.teach();
    r.voice.stop();
    expect(r.card()).toBeNull();
    expect(r.voice.frame(frame(true))).toBe(false);
  });

  it('no session to hear it: it does not begin', () => {
    const r = rig({ offline: true });
    expect(r.voice.teach()).toBe(false);
    expect(r.voice.reading()).toBe(false);
    expect(r.lens).toEqual([]);
    expect(r.last()).toEqual({ state: 'missed', read: 0 });
  });

  it('keeps at most twelve seconds of a long reading', async () => {
    const r = rig();
    r.voice.teach();
    r.read(20, [...Array.from({ length: 19 }, (_, i) => 1 + i), ALL]);
    await flush();
    expect(atob(r.voice.clip()!).length).toBe(CLIP_MAX_BYTES);
  });

  it('where the phone will not store it, it is kept while the app runs, and the page says so', async () => {
    const r = rig({ refuses: true });
    r.voice.teach();
    r.read(8, STEPS);
    await flush();
    expect(r.last()).toEqual({ state: 'memory', read: 0 });
    expect(r.voice.clip()).not.toBeNull();
    expect(r.told).toHaveLength(1);
  });

  it('a kept voice is read at start; forget empties it and tells the session', async () => {
    const r = rig();
    r.voice.teach();
    r.read(8, STEPS);
    await flush();
    const again = rig({ stored: r.voice.clip()! });
    await again.voice.start();
    expect(again.last()).toEqual({ state: 'kept', read: 0 });
    expect(again.voice.clip()).toBe(r.voice.clip());
    again.voice.forget();
    await flush();
    expect(again.voice.clip()).toBeNull();
    expect(again.store.get(KEY)).toBe('');
    expect(again.told).toEqual([null]);
    expect(again.last()).toEqual({ state: 'none', read: 0 });
  });

  it('a forget no session could be told is owed: kept on the phone, and given once to the session that starts next', async () => {
    const taught = rig();
    taught.voice.teach();
    taught.read(8, STEPS);
    await flush();
    const r = rig({ stored: taught.voice.clip()!, offline: true });
    await r.voice.start();
    expect(r.voice.forgot()).toBe(false);
    r.voice.forget();
    await flush();
    expect(r.store.get(OWED)).toBe('1');
    // Fidget is closed and opened again: the mark is read, the next session is told once, and the mark is gone.
    const again = rig({ owed: true });
    await again.voice.start();
    expect(again.voice.forgot()).toBe(true);
    expect(again.voice.forgot()).toBe(false);
    await flush();
    expect(again.store.get(OWED)).toBe('');
  });

  it('a forget a session took is not owed, and a voice taught again owes nothing', async () => {
    const taught = rig();
    taught.voice.teach();
    taught.read(8, STEPS);
    await flush();
    const r = rig({ stored: taught.voice.clip()! });
    await r.voice.start();
    r.voice.forget();
    await flush();
    expect(r.voice.forgot()).toBe(false);
    expect(r.store.get(OWED) ?? '').toBe('');
    const owing = rig({ owed: true });
    await owing.voice.start();
    owing.voice.teach();
    owing.read(8, STEPS);
    await flush();
    expect(owing.voice.clip()).not.toBeNull();
    expect(owing.voice.forgot()).toBe(false);
  });

  it('a stored value that is no clip is none', async () => {
    const r = rig({ stored: 'not a clip' });
    await r.voice.start();
    expect(r.voice.clip()).toBeNull();
    expect(r.last()).toEqual({ state: 'none', read: 0 });
  });

  it('while a script plays nothing is read or stored', async () => {
    const r = rig({ stored: btoa('x'.repeat(96_000)), keeps: false });
    await r.voice.start();
    expect(r.voice.clip()).toBeNull();
    r.voice.teach();
    r.read(8, STEPS);
    await flush();
    expect(r.store.get(KEY)).toBe(btoa('x'.repeat(96_000)));
    expect(r.last()).toEqual({ state: 'memory', read: 0 });
  });

  it('the reading\'s own event is used by nothing else, even with no reading under way', () => {
    const r = rig();
    expect(r.voice.event({ t: 'read', words: 4 })).toBe(true);
    expect(r.voice.event({ t: 'pong' })).toBe(false);
    expect(r.voice.input({ t: 'tap' })).toBe(false);
  });
});
