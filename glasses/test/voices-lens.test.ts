// An answer from a note said in a voice he knows says whose it was under it: someone by name, or the wearer himself; a note from a
// voice he did not know keeps "you heard it".
import { describe, expect, it } from 'vitest';
import type { Person } from '@fidget/shared';
import { createController } from '../src/controller';
import { screenFor } from '../src/screens';
import { fakeClock } from './fake-clock';

const leo: Person = { name: 'Leo Salminen', network: 'discord', chat: 'c-leo', others: 0 };
// Friday 4 December 2026, noon in Helsinki; the note was heard on Wednesday at 19:20.
const NOW = Date.parse('2026-12-04T10:00:00Z');
const WED = '2026-12-02T17:20:00.000Z';
const AT = { now: new Date(NOW), zone: 'Europe/Helsinki', listen: 'always', record: false } as const;

async function lens() {
  const clock = fakeClock(NOW);
  const c = createController({
    set: () => {}, settled: () => true, redraw: () => {}, restyle: () => {}, hold: () => {},
    session: { send: () => true, reconnect: () => {} }, hear: () => {}, store: { get: async () => '', set: async () => {} },
    clock, today: () => '2026-12-04', zone: 'Europe/Helsinki', exit: () => {}, phone: () => {}, scripted: false,
  });
  await c.start();
  c.link(true);
  c.event({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
  return c;
}

describe('whose voice an answer from a note was in', () => {
  it('a voice he knows: "Leo said it on Wednesday at 19:20"', async () => {
    const c = await lens();
    c.event({ t: 'answer', text: 'Monday, 14 December.', person: leo, source: null, heard: WED, by: 'Leo' });
    const s = screenFor(c.card(), AT);
    expect(s.title.text).toContain('Found it');
    expect(s.words.text).toContain('Monday, 14 December.');
    expect(s.under.text).toBe('└  Leo said it on Wednesday at 19:20');
  });

  it('a full name is said by its first name', async () => {
    const c = await lens();
    c.event({ t: 'answer', text: 'Monday, 14 December.', person: leo, source: null, heard: WED, by: 'Leo Salminen' });
    expect(screenFor(c.card(), AT).under.text).toBe('└  Leo said it on Wednesday at 19:20');
  });

  it('the wearer\'s own words: "you said it"', async () => {
    const c = await lens();
    c.event({ t: 'answer', text: 'A board game.', person: null, source: null, heard: WED, yours: true });
    expect(screenFor(c.card(), AT).under.text).toBe('└  you said it on Wednesday at 19:20');
  });

  it('a voice he did not know, or voices off: "you heard it", as before', async () => {
    const c = await lens();
    c.event({ t: 'answer', text: 'Monday, 14 December.', person: leo, source: null, heard: WED });
    expect(c.card()).not.toHaveProperty('by');
    expect(screenFor(c.card(), AT).under.text).toBe('└  you heard it on Wednesday at 19:20');
  });
});
