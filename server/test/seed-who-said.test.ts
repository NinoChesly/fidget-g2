// The sample note of Leo's birthday carries who said it, so the answer that comes from it says "Leo said it" and when; the other
// sample notes carry nobody.
import { describe, expect, it } from 'vitest';
import type { Note, ServerEvent } from '@fidget/shared';
import { Turn, type TurnDeps, type TurnStart } from '../src/engine/turn';
import { SEED, seedNotes } from '../src/memory/seed';
import { NoteStore, wire } from '../src/memory/store';
import { NAMES, NOW, ZONE, recorder, recordingInbox, scriptedJev, scriptedWriter } from './fakes';
import { fakeAi, memorySql } from './memory-fakes';

const BIRTHDAY = "Leo's birthday is on 14 December.";
let n = 0;
const newId = () => `w${(n += 1)}`;

async function seeded(): Promise<Note[]> {
  const store = new NoteStore(memorySql());
  expect(await seedNotes(store, fakeAi(), NOW.getTime(), ZONE, newId)).toBe(true);
  return store.list().map(wire);
}

describe('who said a sample note', () => {
  it('Leo said his birthday; no other sample note names a voice', async () => {
    expect(SEED.filter((s) => s.by !== undefined).map((s) => [s.text, s.by])).toEqual([[BIRTHDAY, 'Leo']]);
    const notes = await seeded();
    expect(notes.find((x) => x.text === BIRTHDAY)).toMatchObject({ about: 'Leo Salminen', mine: false, by: 'Leo' });
    for (const x of notes.filter((x) => x.text !== BIRTHDAY)) {
      expect(x, x.text).not.toHaveProperty('by');
      expect(x, x.text).not.toHaveProperty('yours');
    }
  });

  it('the answer from it carries Leo and when it was heard, for the line under it on the lens', async () => {
    const notes = await seeded();
    const note = notes.find((x) => x.text === BIRTHDAY)!;
    const { events, emit } = recorder();
    const writer = scriptedWriter([{ words: ['Monday, 14 December.'], steps: [{ head: ['from', '1'] }] }]);
    const deps: TurnDeps = {
      inbox: recordingInbox(() => NOW, { scan: {} }), jev: scriptedJev({ judge: { for_fidget: 0.97, verb: 'ask', person: 's_leo' }, scan: {} }),
      writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId,
    };
    const start: TurnStart = { held: true, lens: null, notes: () => Promise.resolve([note]), wearer: () => null };
    await new Turn(deps, start).final("When is Leo's birthday?");
    const answer = events.at(-1) as Extract<ServerEvent, { t: 'answer' }>;
    expect(answer).toMatchObject({ t: 'answer', text: 'Monday, 14 December.', heard: note.at, by: 'Leo' });
    expect(answer).not.toHaveProperty('yours');
    // who said it is for the lens alone: the writer's request is the note's words, whom it is about and when
    expect(JSON.stringify(writer.jobs[0])).toContain(BIRTHDAY);
  });
});
