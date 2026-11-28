// The wearer's taught voice goes to every new socket right after its hello: a reconnect's and a renew's alike, and none without one.
import { describe, expect, it } from 'vitest';
import type { ClientMessage } from '@fidget/shared';
import { openSession, type WebSocketLike } from '../src/session';
import { fakeClock } from './fake-clock';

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
  text(e: unknown): void { this.onmessage?.({ data: JSON.stringify(e) } as MessageEvent); }
  kinds(): string[] { return this.written.map((w) => (JSON.parse(w) as ClientMessage).t); }
}

function setup(clip: () => string | null) {
  const clock = fakeClock(0);
  const sockets: Socket[] = [];
  const session = openSession({
    url: 'ws://127.0.0.1/session', hello: () => ({ mode: 'sample', listen: 'always', zone: 'UTC' }),
    socket: () => { const s = new Socket(); sockets.push(s); return s; },
    clock, onEvent: () => {}, onLink: () => {}, clip,
  });
  return { session, sockets, clock };
}

describe('the clip on a new socket', () => {
  it('follows the hello on every socket, as it is then', () => {
    let clip: string | null = 'AAAA';
    const s = setup(() => clip);
    s.sockets[0].open();
    expect(s.sockets[0].kinds()).toEqual(['hello', 'clip']);
    expect(JSON.parse(s.sockets[0].written[1])).toEqual({ t: 'clip', pcm: 'AAAA' });
    s.sockets[0].text({ t: 'renew' });
    s.sockets[1].open();
    expect(s.sockets[1].kinds()).toEqual(['hello', 'clip']);
    clip = null;
    s.sockets[1].drop();
    s.clock.advance(1_000);
    s.sockets.at(-1)!.open();
    expect(s.sockets.at(-1)!.kinds()).toEqual(['hello']);
  });
});
