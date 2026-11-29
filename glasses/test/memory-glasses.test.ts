// Who the wearer is on the phone, and his notes as the server tells them.
import { describe, expect, it } from 'vitest';
import type { ClientMessage, Note, ServerEvent } from '@fidget/shared';
import { parseClientMessage } from '@fidget/shared';
import { ME, NAME, createMemory, type MemoryView } from '../src/memory';

const LEO: Note = { id: 'n1', at: '2026-11-24T12:05:00.000Z', about: 'Leo Salminen', mine: false, text: "Leo's birthday is on Saturday." };
const GAME: Note = { id: 'n2', at: '2026-11-25T09:00:00.000Z', about: null, mine: true, text: 'You will get Leo a board game.' };

function rig(o: { stored?: Record<string, string>; keeps?: boolean; account?: string } = {}) {
  const store = new Map(Object.entries(o.stored ?? {}));
  const sent: ClientMessage[] = [];
  const views: MemoryView[] = [];
  const m = createMemory({
    store: { get: async (k) => store.get(k) ?? '', set: async (k, v) => { store.set(k, v); } },
    keeps: o.keeps ?? true, send: (msg) => { sent.push(msg); return true; }, show: (v) => views.push(v),
    ...(o.account !== undefined ? { account: async () => o.account! } : {}),
  });
  return { m, store, sent, views, last: () => views.at(-1)! };
}

describe('the wearer\'s secret id', () => {
  it('is made once, kept, and carried by every hello; the server takes it', async () => {
    const r = rig();
    await r.m.start();
    const me = r.store.get(ME)!;
    expect(me).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(r.m.hello()).toEqual({ me });
    const hello = parseClientMessage(JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC', ...r.m.hello() }));
    expect(hello).toMatchObject({ me });
    const again = rig({ stored: { [ME]: me } });
    await again.m.start();
    expect(again.m.hello()).toEqual({ me });
  });

  it('two phones make two ids', async () => {
    const a = rig();
    const b = rig();
    await a.m.start();
    await b.m.start();
    expect(a.store.get(ME)).not.toBe(b.store.get(ME));
  });

  it('while a script plays there is none: nothing is read or stored', async () => {
    const r = rig({ keeps: false, stored: { [ME]: 'AbCdEfGhIjKlMnOpQrStUv12' } });
    await r.m.start();
    expect(r.m.hello()).toEqual({});
  });
});

describe('the wearer\'s name', () => {
  it('his own, or else the Even account\'s; the hello carries it, and he can change it', async () => {
    const r = rig({ account: '  Robin  ' });
    await r.m.start();
    expect(r.m.hello()).toMatchObject({ name: 'Robin' });
    r.m.setName('Robin K');
    expect(r.store.get(NAME)).toBe('Robin K');
    expect(r.sent).toEqual([{ t: 'name', name: 'Robin K' }]);
    expect(r.m.hello()).toMatchObject({ name: 'Robin K' });
    const own = rig({ stored: { [NAME]: 'R.' }, account: 'Robin' });
    await own.m.start();
    expect(own.m.hello()).toMatchObject({ name: 'R.' });
  });
});

describe('the notes on the phone', () => {
  it('the list the server gives, a new one on top as it is written, one forgotten, all forgotten, the switch', async () => {
    const r = rig();
    await r.m.start();
    expect(r.last().notes).toBeNull();
    r.m.event({ t: 'notes', notes: [LEO], on: true, name: 'Robin' });
    expect(r.last()).toEqual({ notes: [LEO], on: true, name: 'Robin' });
    r.m.event({ t: 'noted', note: GAME });
    expect(r.last().notes).toEqual([GAME, LEO]);
    r.m.forget('n1');
    expect(r.sent.at(-1)).toEqual({ t: 'forget', id: 'n1' });
    expect(r.last().notes).toEqual([GAME]);
    r.m.remember(false);
    expect(r.sent.at(-1)).toEqual({ t: 'remember', on: false });
    expect(r.last().on).toBe(false);
    r.m.forget();
    expect(r.sent.at(-1)).toEqual({ t: 'forget' });
    expect(r.last().notes).toEqual([]);
  });
});

describe('a script that shows the notes', () => {
  it('gets an id of its own for the run, kept nowhere; any other script gets none', async () => {
    const r = rig({ keeps: false });
    const fresh = createMemory({ store: { get: async () => '', set: async () => { throw new Error('nothing is stored'); } }, keeps: false, fresh: true, send: () => true, show: () => {} });
    await r.m.start();
    await fresh.start();
    expect(r.m.hello()).toEqual({});
    expect(fresh.hello().me).toMatch(/^[A-Za-z0-9_-]{24}$/);
  });
});

describe('another inbox', () => {
  it('shows nothing of the memory it had until the server tells the other one: the notes and the voices go', async () => {
    const r = rig();
    await r.m.start();
    r.m.event({ t: 'notes', notes: [{ id: 'n1', at: '2026-11-25T10:00:00Z', about: 'Leo Salminen', mine: false, text: "Leo's birthday is on 14 December." }], on: true });
    r.m.event({ t: 'prints', on: true, known: [{ id: 'v1', name: 'Leo', about: 'Leo Salminen', at: '2026-11-25T10:00:00Z' }], heard: [] } satisfies ServerEvent);
    expect(r.last().notes?.length).toBe(1);
    expect(r.last().voices?.known.length).toBe(1);
    r.m.switched();
    expect(r.last().notes).toBeNull();
    expect(r.last().voices).toBeUndefined();
    expect(r.sent).toEqual([]);   // nothing is forgotten on the server: the sample's memory is there for the sample inbox
    // the other inbox's memory, once the server tells it
    r.m.event({ t: 'notes', notes: [], on: true });
    expect(r.last().notes).toEqual([]);
  });
});

