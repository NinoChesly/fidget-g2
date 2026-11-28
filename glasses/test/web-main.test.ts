// @vitest-environment happy-dom
// The app in a browser, started as the page starts it with a line in the address: on the stand-in bridge, with the session
// on the page's own server, the lens drawn on the page, the line waiting unsent with the focus on Say it, and the tour held
// back for this visit.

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
  history.replaceState(null, '', "/app/?say=Tell%20Mia%20I'm%20ten%20minutes%20late.");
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

describe('the app in a browser', () => {
  it('opens its session on the page\'s own server', () => {
    expect(sockets.map((s) => s.url)).toEqual([`ws://${location.host}/session`]);
  });

  it('puts the line from the address in the Try it field, and sends nothing of it', () => {
    const field = document.querySelector<HTMLInputElement>('.w-phone [data-section="try"] .fp-field');
    expect(field?.value).toBe("Tell Mia I'm ten minutes late.");
    expect(sockets.flatMap((s) => s.sent).some((m) => m.includes('ten minutes late'))).toBe(false);
  });

  it('words the line under Try it for the browser, never for glasses', () => {
    const note = document.querySelector('.w-phone [data-section="try"] .fp-note');
    expect(note?.textContent).toBe('Or click Talk to him and say it.');
  });

  it('has the focus on Say it, and says the line is ready', () => {
    expect(document.activeElement?.textContent).toBe('Say it');
    const note = document.querySelector<HTMLElement>('.w-note');
    expect([note?.hidden, note?.textContent]).toEqual([false, 'Your line is ready. Press Say it.']);
  });

  it('draws the lens on the page and holds the tour back for this visit, so the next plain one is still offered it', async () => {
    for (let i = 0; i < 50 && document.querySelector('.w-lens text, .w-lens image') === null; i++) await new Promise((r) => setTimeout(r, 20));
    expect(document.querySelector('.w-lens svg')).not.toBeNull();
    expect(document.querySelector('.w-lens text, .w-lens image')).not.toBeNull();
    await new Promise((r) => setTimeout(r, 200));
    expect(document.querySelector('.w-tour .tp')).toBeNull();
    expect(localStorage.getItem('fidget.tour')).toBeNull();
  });

  it('stops saying the line is ready once the field changes', () => {
    const field = document.querySelector<HTMLInputElement>('.w-phone [data-section="try"] .fp-field')!;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    expect(document.querySelector<HTMLElement>('.w-note')?.hidden).toBe(true);
    expect(sockets.flatMap((s) => s.sent).some((m) => m.includes('ten minutes late'))).toBe(false);
  });
});
