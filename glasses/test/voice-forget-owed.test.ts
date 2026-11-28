// "Forget my voice" pressed while no session is open never reaches the server, which would keep his print. The phone keeps a mark
// that a forget is owed, and the next session is told he has no clip (the `clip` message with none), once, right after its hello;
// then the mark goes. With nothing owed, a session with no clip is told nothing, as before: another device of the same account may
// hold one.
import { describe, expect, it } from 'vitest';
import type { ClientMessage } from '@fidget/shared';
import { openSession, type WebSocketLike } from '../src/session';
import { FORGET_KEY, KEY, createVoice } from '../src/voice';
import { fakeClock } from './fake-clock';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const CLIP = btoa('x'.repeat(96_000));

function voiceWith(o: { online: boolean; stored?: Record<string, string>; keeps?: boolean }) {
  const store = new Map(Object.entries(o.stored ?? {}));
  const told: (string | null)[] = [];
  let online = o.online;
  const voice = createVoice({
    store: { get: async (k) => store.get(k) ?? '', set: async (k, v) => void store.set(k, v) },
    clock: fakeClock(0), keeps: o.keeps ?? true, show: () => undefined,
    told: (pcm) => { told.push(pcm); return online; },
    send: () => online, out: () => undefined, lens: () => undefined, mic: () => undefined,
  });
  return { voice, store, told, goOnline: () => { online = true; } };
}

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
  sent(): ClientMessage[] { return this.written.map((x) => JSON.parse(x) as ClientMessage); }
}

describe('a forget owed to the server', () => {
  it('pressed with no session: the phone keeps the mark, the next session is told he has no clip once, and the mark goes', async () => {
    const v = voiceWith({ online: false, stored: { [KEY]: CLIP } });
    await v.voice.start();
    v.voice.forget();
    await flush();
    expect(v.store.get(KEY)).toBe('');
    expect(v.store.get(FORGET_KEY)).toBe('1');
    expect(v.voice.owed()).toBe(true);
    const clock = fakeClock(0);
    const sockets: Socket[] = [];
    openSession({
      url: 'ws://127.0.0.1/session', hello: () => ({ mode: 'sample', listen: 'always', zone: 'UTC' }),
      socket: () => { const s = new Socket(); sockets.push(s); return s; },
      clock, onEvent: () => {}, onLink: () => {}, clip: v.voice.clip, forget: v.voice.forgetOwed,
    });
    sockets[0].open();
    expect(sockets[0].sent()).toEqual([expect.objectContaining({ t: 'hello' }), { t: 'clip' }]);
    await flush();
    expect(v.voice.owed()).toBe(false);
    expect(v.store.get(FORGET_KEY)).toBe('');
    sockets[0].drop();
    clock.advance(1_000);
    sockets.at(-1)!.open();
    expect(sockets.at(-1)!.sent().map((m) => m.t)).toEqual(['hello']);   // not on every start
  });

  it('is kept across a restart of the app', async () => {
    const v = voiceWith({ online: false, stored: { [FORGET_KEY]: '1' } });
    await v.voice.start();
    expect(v.voice.owed()).toBe(true);
  });

  it('pressed with a session open, it reaches the server, and nothing is owed', async () => {
    const v = voiceWith({ online: true, stored: { [KEY]: CLIP } });
    await v.voice.start();
    v.voice.forget();
    await flush();
    expect(v.told).toEqual([null]);
    expect(v.voice.owed()).toBe(false);
    expect(v.store.get(FORGET_KEY) ?? '').toBe('');
  });

  it('a voice taught again pays it: the new clip goes to the session and the mark goes', async () => {
    const v = voiceWith({ online: false, stored: { [FORGET_KEY]: '1' } });
    await v.voice.start();
    v.goOnline();
    v.voice.teach();
    for (let s = 0; s < 8; s++) {
      for (let i = 0; i < 10; i++) {
        const f = new Uint8Array(3200);
        const view = new DataView(f.buffer);
        for (let k = 0; k < 1600; k++) view.setInt16(k * 2, Math.round(8000 * Math.sin(k / 3)), true);
        v.voice.frame(f);
      }
      v.voice.event({ t: 'read', words: s === 7 ? 23 : 2 * (s + 1) });
    }
    await flush();
    expect(v.voice.clip()).not.toBeNull();
    expect(v.voice.owed()).toBe(false);
    expect(v.store.get(FORGET_KEY)).toBe('');
  });

  it('with nothing owed and no clip, a new session is told nothing about the clip', () => {
    const v = voiceWith({ online: true });
    const sockets: Socket[] = [];
    openSession({
      url: 'ws://127.0.0.1/session', hello: () => ({ mode: 'sample', listen: 'always', zone: 'UTC' }),
      socket: () => { const s = new Socket(); sockets.push(s); return s; },
      clock: fakeClock(0), onEvent: () => {}, onLink: () => {}, clip: v.voice.clip, forget: v.voice.forgetOwed,
    });
    sockets[0].open();
    expect(sockets[0].sent().map((m) => m.t)).toEqual(['hello']);
  });
});
