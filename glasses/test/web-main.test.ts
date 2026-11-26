// @vitest-environment happy-dom
// The app in a browser, started as the page starts it: on the stand-in bridge, with the session on the page's own server,
// the lens drawn on the page, the tour's screens in the phone's column, and a line from the address waiting, unsent.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const sockets: { url: string; sent: string[] }[] = [];

class FakeSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readyState = 0;
  binaryType = 'blob';
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readonly sent: string[] = [];
  constructor(readonly url: string) {
    sockets.push(this);
  }
  send(data: unknown) {
    if (typeof data === 'string') this.sent.push(data);
  }
  close() {
    this.readyState = 3;
  }
  addEventListener() {}
  removeEventListener() {}
}

beforeAll(async () => {
  vi.stubGlobal('WebSocket', FakeSocket);
  localStorage.clear();
  history.replaceState(null, '', "/app/?say=Tell%20Mia%20I'm%20ten%20minutes%20late.");
  document.body.innerHTML = '<div id="app"></div>';
  // the whole app and its pictures load here, which can take a while on a busy machine
  await import('../src/web/main');
  // the session opens once the controller has started, a few turns later
  for (let i = 0; i < 50 && sockets.length === 0; i++) await new Promise((r) => setTimeout(r, 20));
}, 60_000);

afterAll(() => {
  vi.unstubAllGlobals();
});

describe('the app in a browser', () => {
  it('opens its session on the page\'s own server', () => {
    expect(sockets.map((s) => s.url)).toEqual([`ws://${location.host}/session`]);
  });

  it('puts the line from the address in the Try it field, and sends nothing of it', () => {
    const field = document.querySelector<HTMLInputElement>('.w-phone [data-section="try"] .fp-field');
    expect(field?.value).toBe("Tell Mia I'm ten minutes late.");
    expect(sockets.flatMap((s) => s.sent).some((m) => m.includes('ten minutes late'))).toBe(false);
  });

  it('draws the lens on the page and shows the first-run tour in the phone\'s column', async () => {
    for (let i = 0; i < 50 && document.querySelector('.w-lens text, .w-lens image') === null; i++) await new Promise((r) => setTimeout(r, 20));
    expect(document.querySelector('.w-lens svg')).not.toBeNull();
    expect(document.querySelector('.w-lens text, .w-lens image')).not.toBeNull();
    expect(document.querySelector('.w-tour .tp')).not.toBeNull();
  });
});
