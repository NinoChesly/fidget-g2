// @vitest-environment happy-dom
// Many people behind one network: the server takes the socket, says it is busy and closes it. The app says so on the lens and
// the phone page, and waits about twenty seconds before it tries again. Fakes only: sockets driven by hand. No network.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { mountPhone, type PhoneState } from '../src/phone';
import { screenFor } from '../src/screens';
import type { Art } from '../src/types';
import { app, READY, type FakeSocket } from './app-link-rig';

const BUSY: ServerEvent = { t: 'error', kind: 'busy' };

/** The server refuses every socket the link opens: it opens, hears that the network is busy, and is closed by the server. */
const refuse = (s: FakeSocket) => queueMicrotask(() => { s.open(); s.event(BUSY); s.shut(); });

async function run(a: Awaited<ReturnType<typeof app>>, ms: number): Promise<void> {
  for (let t = 0; t < ms; t += 100) {
    await Promise.resolve();
    a.clock.advance(100);
  }
  await Promise.resolve();
}

describe('a session the server refused because too many people on the network are using it', () => {
  it('says so on the lens, in three lines, and not that the network is down', async () => {
    const a = await app(refuse);
    await run(a, 60_000);
    expect(a.lens()).toEqual(['Busy', 'Too many people here are trying Fidget.', 'It tries again by itself.']);
  });

  it('says the same on the phone page, in one line', async () => {
    const a = await app(refuse);
    await run(a, 10_000);
    expect(a.status()).toBe('busy');
    const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };
    document.body.innerHTML = '<div id="app"></div>';
    const root = document.getElementById('app') as HTMLElement;
    const none = () => {};
    const actions = { say: none, setKey: none, setListen: none, setVoices: none, setRecord: none, setPicked: none, clearTrail: none, again: none, donePledge: none };
    const page = mountPhone(root, actions, art, 'Europe/Helsinki', () => new Date('2026-11-25T12:00:00+02:00'));
    const state: PhoneState = { status: 'busy', mode: 'sample', listen: 'always', voices: 'all', record: false, keyProblem: 'none', people: [], everyone: false, trail: [], scripted: false, pledges: [] };
    page.update(state);
    expect(root.querySelector('[data-status]')?.textContent).toBe('Too many people here are trying Fidget. It tries again by itself.');
  });

  it('waits about twenty seconds between tries, not the four of a dropped link', async () => {
    const a = await app(refuse);
    await run(a, 59_000);
    expect(a.sockets.length).toBe(3);   // at 0, 20 and 40 s
  });

  it('keeps the card while it waits, and lets it go once a session is ready', async () => {
    let refusals = 2;
    const a = await app((s) => {
      if (refusals > 0) {
        refusals -= 1;
        refuse(s);
      } else queueMicrotask(() => { s.open(); s.event(READY); });
    });
    await run(a, 30_000);
    expect(a.lens()[0]).toBe('Busy');
    await run(a, 15_000);
    expect(a.sockets.length).toBe(3);
    expect(a.lens()).toEqual(['(dark)']);
    expect(a.status()).toBe('listening');
  });

  it('shows no number of seconds and no word the copy rules forbid', () => {
    const s = screenFor({ k: 'error', kind: 'busy' }, { now: new Date(0), zone: 'Europe/Helsinki', listen: 'always', record: false });
    const all = [s.title.text, s.words.full, s.under.text].join(' ');
    expect(all).not.toMatch(/\u2014|\bAI\b|Claude|\d/);
  });
});
