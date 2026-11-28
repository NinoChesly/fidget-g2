// @vitest-environment happy-dom
// The app in a browser on a plain visit, with no line in the address: the lens drawn on the page, the first-run tour's
// screens in the phone's column, nothing waiting in the Try it field and nothing said under the buttons.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const sockets: { url: string; sent: string[] }[] = [];

// The tour's pictures are made in the background once the splash starts; the file waits for them before it ends, so
// none is still being made when the page goes away.
const warming: Promise<void>[] = [];
vi.mock('../src/yard', async (actual) => {
  const yard = await actual<typeof import('../src/yard')>();
  return {
    ...yard,
    createYard: (...args: Parameters<typeof yard.createYard>) => {
      const made = yard.createYard(...args);
      return {
        ...made,
        prewarm: (frames: Parameters<typeof made.prewarm>[0]) => {
          const job = made.prewarm(frames);
          warming.push(job);
          return job;
        },
      };
    },
  };
});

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
  history.replaceState(null, '', '/app/');
  document.body.innerHTML = '<div id="app"></div>';
  // the whole app and its pictures load here, which can take a while on a busy machine
  await import('../src/web/main');
  // the session opens once the controller has started, a few turns later
  for (let i = 0; i < 50 && sockets.length === 0; i++) await new Promise((r) => setTimeout(r, 20));
}, 60_000);

afterAll(async () => {
  expect(warming.length).toBeGreaterThan(0);
  await Promise.all(warming);
  vi.unstubAllGlobals();
}, 60_000);

describe('the app in a browser, on a plain visit', () => {
  it('draws the lens on the page and shows the first-run tour in the phone\'s column', async () => {
    for (let i = 0; i < 50 && document.querySelector('.w-lens text, .w-lens image') === null; i++) await new Promise((r) => setTimeout(r, 20));
    expect(document.querySelector('.w-lens svg')).not.toBeNull();
    expect(document.querySelector('.w-lens text, .w-lens image')).not.toBeNull();
    for (let i = 0; i < 50 && document.querySelector('.w-tour .tp') === null; i++) await new Promise((r) => setTimeout(r, 20));
    expect(document.querySelector('.w-tour .tp')).not.toBeNull();
  });

  it('leaves the Try it field empty and says nothing under the buttons', () => {
    expect(document.querySelector<HTMLInputElement>('.w-phone [data-section="try"] .fp-field')?.value).toBe('');
    expect(document.querySelector<HTMLElement>('.w-note')?.hidden).toBe(true);
  });
});
