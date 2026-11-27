// An answer that came from a note he kept says, under it, when that was heard.
import { describe, expect, it } from 'vitest';
import type { Person } from '@fidget/shared';
import { createController } from '../src/controller';
import { screenFor } from '../src/screens';
import { fakeClock } from './fake-clock';

const leo: Person = { name: 'Leo Salminen', network: 'discord', chat: 'c-leo', others: 0 };
const NOW = Date.parse('2026-11-25T12:00:00Z');
const AT = { now: new Date(NOW), zone: 'Europe/Helsinki', listen: 'always', record: false } as const;

async function lens() {
  const clock = fakeClock(NOW);
  const c = createController({
    set: () => {}, settled: () => true, redraw: () => {}, restyle: () => {}, hold: () => {},
    session: { send: () => true, reconnect: () => {} }, hear: () => {}, store: { get: async () => '', set: async () => {} },
    clock, today: () => '2026-11-25', zone: 'Europe/Helsinki', exit: () => {}, phone: () => {}, scripted: false,
  });
  await c.start();
  c.link(true);
  c.event({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
  return c;
}

describe('an answer from a note', () => {
  it('about someone: their name and network as any answer, and when it was heard under it', async () => {
    const c = await lens();
    c.event({ t: 'answer', text: 'On Saturday, 28 November.', person: leo, source: null, heard: '2026-11-24T12:05:00.000Z' });
    expect(c.card()).toMatchObject({ k: 'answer', heard: '2026-11-24T12:05:00.000Z', done: true });
    const s = screenFor(c.card(), AT);
    expect(s.title.text).toContain('Found it');
    expect(s.under.text).toBe('└  you heard it yesterday at 14:05');
    expect(s.right.text).not.toBe('');
  });

  it('about nobody: his own card, with the same line', async () => {
    const c = await lens();
    c.event({ t: 'answer', text: 'A board game.', person: null, source: null, heard: '2026-11-25T09:30:00.000Z' });
    const s = screenFor(c.card(), AT);
    expect(s.title.text.trim()).toBe('Fidget');
    expect(s.under.text).toBe('└  you heard it today at 11:30');
  });

  it('an answer from messages is as it was', async () => {
    const c = await lens();
    c.event({ t: 'answer', text: 'About 384,400 km.', person: null, source: null });
    expect(c.card()).not.toHaveProperty('heard');
    expect(screenFor(c.card(), AT).under.text).toBe('');
  });
});
