import { afterEach, describe, expect, it } from 'vitest';
import type { ClientMessage } from '@fidget/shared';
import { Client, NoNotes, wearerId } from '../client.ts';
import { playScene, report, type PlayOptions } from '../conversation.ts';
import type { Scene } from '../scenes.ts';
import { FakeServer } from './fake-server.ts';

let server: FakeServer | null = null;
afterEach(async () => {
  await server?.close();
  server = null;
});

const ID = /^[A-Za-z0-9_-]{22,64}$/;   // the shape the server takes for a wearer's id
const scene = (id: string): Scene => ({ id, kind: 'D', half: 'tune', lines: [{ voice: 'wearer', pause: 0, say: 'Okay focus', expect: { do: 'nothing' } }] });
const options = (url: string, more: Partial<PlayOptions> = {}): PlayOptions => ({ url, quietMs: 150, tailMaxMs: 1_000, zone: 'UTC', openTries: 1, ...more });
const hellos = () => (server?.received ?? []).filter((m): m is Extract<ClientMessage, { t: 'hello' }> => m.t === 'hello');

describe('a wearer\'s id', () => {
  it('has the shape the phone\'s has, and is new every time', () => {
    const ids = Array.from({ length: 50 }, wearerId);
    expect(ids.every((id) => ID.test(id) && id.length === 24)).toBe(true);
    expect(new Set(ids).size).toBe(50);
  });
});

describe('a scene played with memory', () => {
  it('names a wearer of its own in the hello, and says its first line only once his notes have come', async () => {
    const order: string[] = [];
    server = await FakeServer.start((m, reply) => {
      if (m.t === 'hello') setTimeout(() => order.push('notes'), 195);
      if (m.t === 'hello') reply({ t: 'notes', notes: [], on: true }, 200);
      if (m.t === 'say') order.push('say');
    });
    const a = await playScene(scene('a'), options(server.url, { memory: true }));
    const b = await playScene(scene('b'), options(server.url, { memory: true }));
    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
    const [first, second] = hellos();
    expect(first).toMatchObject({ t: 'hello', mode: 'sample', listen: 'always', voices: 'all' });
    expect(first.me).toMatch(ID);
    expect(second.me).toMatch(ID);
    expect(second.me).not.toBe(first.me);
    expect(first.name).toBeUndefined();
    expect(order).toEqual(['notes', 'say', 'notes', 'say']);
  });

  it('is a scene that could not be played when no notes come, with nothing said and no second try', async () => {
    server = await FakeServer.start(() => {});
    const r = await playScene(scene('a'), options(server.url, { memory: true, notesMs: 200, openTries: 3 }));
    expect(r.error).toContain('no notes came after ready');
    expect(r.lines).toEqual([]);
    expect(hellos()).toHaveLength(1);
    expect(server.received.some((m) => m.t === 'say')).toBe(false);
  });

  it('says so in the report', () => {
    expect(report([], { url: 'ws://x', at: 'x', quietMs: 5000, memory: true })).toContain('Every session named a wearer of its own');
    expect(report([], { url: 'ws://x', at: 'x', quietMs: 5000 })).not.toContain('wearer of its own');
  });
});

describe('a scene played without memory', () => {
  it('names no wearer and waits for no notes', async () => {
    server = await FakeServer.start(() => {});
    const r = await playScene(scene('a'), options(server.url));
    expect(r.error).toBeNull();
    expect(hellos()[0]).toEqual({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC', picked: [], voices: 'all' });
  });
});

describe('a session opened with a wearer\'s id', () => {
  it('is open once the notes are in its log', async () => {
    server = await FakeServer.start((m, reply) => { if (m.t === 'hello') reply({ t: 'notes', notes: [], on: true, name: 'Sam' }, 100); });
    const c = await Client.open(server.url, { t: 'hello', v: 1, mode: 'sample', listen: 'hold', zone: 'UTC', me: wearerId() });
    expect(c.log.map((l) => l.e.t)).toEqual(['ready', 'notes']);
    c.close();
  });

  it('fails with NoNotes when none come in the time given', async () => {
    server = await FakeServer.start(() => {});
    await expect(Client.open(server.url, { t: 'hello', v: 1, mode: 'sample', listen: 'hold', zone: 'UTC', me: wearerId() }, 6, 150)).rejects.toBeInstanceOf(NoNotes);
  });
});
