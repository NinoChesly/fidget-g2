// Teaching Fidget the wearer's voice on the phone: eight seconds from his first voiced sound, heard by nothing else meanwhile, kept on
// the phone and given to the session; too little sound keeps nothing; forgetting empties it and tells the session.
import { describe, expect, it } from 'vitest';
import { parseClientMessage } from '@fidget/shared';
import { CLIP_BYTES, KEY, START_WAIT_MS, createVoice, type VoiceView } from '../src/voice';
import { fakeClock } from './fake-clock';

/** 20 ms of a steady tone loud enough to count as voiced, or of silence. */
function frame(voiced: boolean): Uint8Array {
  const out = new Uint8Array(640);
  const view = new DataView(out.buffer);
  for (let i = 0; i < 320; i += 1) view.setInt16(i * 2, voiced ? Math.round(8000 * Math.sin(i / 3)) : 0, true);
  return out;
}

function rig(o: { stored?: string; keeps?: boolean; refuses?: boolean } = {}) {
  const clock = fakeClock(0);
  const views: VoiceView[] = [];
  const told: (string | null)[] = [];
  const store = new Map<string, string>(o.stored === undefined ? [] : [[KEY, o.stored]]);
  const voice = createVoice({
    store: {
      get: async (k) => store.get(k) ?? '',
      set: async (k, v) => { if (!o.refuses) store.set(k, v); },
    },
    clock, keeps: o.keeps ?? true, show: (v) => views.push(v), told: (pcm) => told.push(pcm),
  });
  return { voice, clock, views, told, store, last: () => views.at(-1) };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('teaching his voice', () => {
  it('starts at his first voiced sound, keeps eight seconds, and swallows every frame meanwhile', async () => {
    const r = rig();
    await r.voice.start();
    expect(r.last()).toEqual({ state: 'none', heard: 0 });
    r.voice.teach();
    expect(r.last()).toEqual({ state: 'learning', heard: 0 });
    for (let i = 0; i < 20; i += 1) expect(r.voice.frame(frame(false))).toBe(true);   // silence before he begins: swallowed, not kept
    let swallowed = 0;
    for (let i = 0; i < CLIP_BYTES / 640; i += 1) if (r.voice.frame(frame(i % 5 !== 4))) swallowed += 1;
    expect(swallowed).toBe(CLIP_BYTES / 640);
    await flush();
    expect(r.last()).toEqual({ state: 'kept', heard: 0 });
    expect(r.views.some((v) => v.state === 'learning' && v.heard === 3000)).toBe(true);
    const clip = r.voice.clip()!;
    expect(atob(clip).length).toBe(CLIP_BYTES);
    expect(r.store.get(KEY)).toBe(clip);
    expect(r.told).toEqual([clip]);
    // The clip is one the wire takes, and frames after it reach the ears again.
    expect(parseClientMessage(JSON.stringify({ t: 'clip', pcm: clip }))).toEqual({ t: 'clip', pcm: clip });
    expect(r.voice.frame(frame(true))).toBe(false);
  });

  it('with no voiced sound in the first seconds it ends with nothing kept', async () => {
    const r = rig();
    await r.voice.start();
    r.voice.teach();
    r.clock.advance(START_WAIT_MS);
    expect(r.last()).toEqual({ state: 'quiet', heard: 0 });
    expect(r.voice.frame(frame(true))).toBe(false);
    expect(r.voice.clip()).toBeNull();
    expect(r.told).toEqual([]);
  });

  it('too little voiced sound in the eight seconds keeps nothing', async () => {
    const r = rig();
    r.voice.teach();
    r.voice.frame(frame(true));
    for (let i = 1; i < CLIP_BYTES / 640; i += 1) r.voice.frame(frame(i < 100));
    await flush();
    expect(r.last()).toEqual({ state: 'quiet', heard: 0 });
    expect(r.voice.clip()).toBeNull();
  });

  it('Stop ends the try, and a voice kept before stays', async () => {
    const r = rig();
    r.voice.teach();
    for (let i = 0; i < CLIP_BYTES / 640; i += 1) r.voice.frame(frame(true));
    await flush();
    const kept = r.voice.clip();
    r.voice.teach();
    r.voice.frame(frame(true));
    r.voice.stop();
    expect(r.last()).toEqual({ state: 'kept', heard: 0 });
    expect(r.voice.clip()).toBe(kept);
    expect(r.voice.frame(frame(true))).toBe(false);
  });

  it('where the phone will not store it, it is kept while the app runs, and the page says so', async () => {
    const r = rig({ refuses: true });
    r.voice.teach();
    for (let i = 0; i < CLIP_BYTES / 640; i += 1) r.voice.frame(frame(true));
    await flush();
    expect(r.last()).toEqual({ state: 'memory', heard: 0 });
    expect(r.voice.clip()).not.toBeNull();
    expect(r.told).toHaveLength(1);
  });

  it('a kept voice is read at start; forget empties it and tells the session', async () => {
    const r = rig();
    r.voice.teach();
    for (let i = 0; i < CLIP_BYTES / 640; i += 1) r.voice.frame(frame(true));
    await flush();
    const again = rig({ stored: r.voice.clip()! });
    await again.voice.start();
    expect(again.last()).toEqual({ state: 'kept', heard: 0 });
    expect(again.voice.clip()).toBe(r.voice.clip());
    again.voice.forget();
    await flush();
    expect(again.voice.clip()).toBeNull();
    expect(again.store.get(KEY)).toBe('');
    expect(again.told).toEqual([null]);
    expect(again.last()).toEqual({ state: 'none', heard: 0 });
  });

  it('a stored value that is no clip is none', async () => {
    const r = rig({ stored: 'not a clip' });
    await r.voice.start();
    expect(r.voice.clip()).toBeNull();
    expect(r.last()).toEqual({ state: 'none', heard: 0 });
  });

  it('while a script plays nothing is read or stored', async () => {
    const r = rig({ stored: btoa('x'.repeat(96_000)), keeps: false });
    await r.voice.start();
    expect(r.voice.clip()).toBeNull();
    r.voice.teach();
    for (let i = 0; i < CLIP_BYTES / 640; i += 1) r.voice.frame(frame(true));
    await flush();
    expect(r.store.get(KEY)).toBe(btoa('x'.repeat(96_000)));
    expect(r.last()).toEqual({ state: 'memory', heard: 0 });
  });
});
