// What the wearer's plan for someone leaves in memory: the plan, as the wearer's own, and no note about that person that only
// follows from it; and each name as the lines say it, with no surname added from the list of people.
import { describe, expect, it } from 'vitest';
import { NOTE_MODEL, NOTE_SYSTEM, PRINTS_SYSTEM, writeNotes, type Heard } from '../src/memory/notes';
import { NoteStore } from '../src/memory/store';
import { SEED } from '../src/memory/seed';
import { fakeAi, memorySql } from './memory-fakes';

const NOW = Date.parse('2026-11-27T12:05:00Z');
const PEOPLE = ['Mia Korhonen', 'Anna Virtanen', 'Sophia Lind', 'Jonas Berg', 'Leo Salminen', 'Sofia Marin'];
const CTX = { name: 'Robin', people: PEOPLE, now: NOW, zone: 'Europe/Helsinki' };
const PROMISE = "I promise I'll send Anna the recipe tomorrow morning.";
const said = (text: string): Heard[] => [{ who: 'self', text, at: NOW - 1000 }];
let n = 0;
const newId = () => `p${(n += 1)}`;

const PLAN_KEPT = 'What the wearer says they themselves will, want to, mean to or should do is their own plan: write it as theirs, as in: You plan to get Leo a board game.';
const NO_FOLLOWING = "What the wearer plans for someone says nothing new about that person: never write a note about someone that only follows from the wearer's plan for them.";
const AS_IN = "The wearer: «I'll send Anna the recipe tomorrow morning» is one note only: You plan to send Anna the recipe tomorrow morning. It is never also a note that Anna needs or wants a recipe.";
const AS_SAID = 'Name only people the lines name, each as the lines say it: a first name stays a first name. The list of people is only for spelling a name the lines say, never for adding a surname to it; never take a name from it that the lines do not say.';

describe('what the note writer is told about a plan of the wearer\'s for someone', () => {
  it('keeps the plan as the wearer\'s own, and writes no note about the person that only follows from it', () => {
    for (const system of [NOTE_SYSTEM, PRINTS_SYSTEM]) {
      expect(system).toContain(PLAN_KEPT);
      expect(system).toContain(`${NO_FOLLOWING} ${AS_IN}`);
      // Something said of someone beside the plan for it is still two notes.
      expect(system).toContain('When one line gives both something about someone and what the wearer plans for it, write both');
    }
  });

  it('writes each name as the lines say it, the list of people only for its spelling', () => {
    for (const system of [NOTE_SYSTEM, PRINTS_SYSTEM]) {
      expect(system).toContain(AS_SAID);
      expect(system).not.toContain('The list of people is only for spelling a name the lines say; never');
    }
    // The sample notes name the sample's people the same way.
    expect(SEED.map((s) => s.text).join(' ')).not.toMatch(/Virtanen|Korhonen|Salminen|Lind\b|Berg\b|Marin\b/);
  });

  it('says both in a line of their own, with no dash', () => {
    const lines = NOTE_SYSTEM.split('\n');
    expect(lines).toContain(`${NO_FOLLOWING} ${AS_IN}`);
    expect(lines.some((l) => l.startsWith(AS_SAID))).toBe(true);
    expect(NOTE_SYSTEM).not.toContain('\u2014');
  });
});

describe('a pass on a promise the wearer makes to someone', () => {
  it('is asked with those instructions, and keeps the one note its model writes: the plan, about the wearer, Anna as the line says her', async () => {
    const s = new NoteStore(memorySql());
    const ai = fakeAi([{ notes: [{ about: 'you', note: 'You plan to send Anna the recipe tomorrow morning.' }] }]);
    const notes = await writeNotes(s, ai, said(PROMISE), CTX, newId);
    const messages = ai.calls.find((c) => c.model === NOTE_MODEL)!.input.messages as { role: string; content: string }[];
    expect(messages[0]).toEqual({ role: 'system', content: NOTE_SYSTEM });
    expect(messages[1].content).toContain(`The wearer: «${PROMISE}»`);
    expect(notes.map((x) => [x.about, x.mine, x.text])).toEqual([[null, true, 'You plan to send Anna the recipe tomorrow morning.']]);
    expect(s.list().map((k) => k.text)).toEqual(['You plan to send Anna the recipe tomorrow morning.']);
  });

  it('a note about Anna in her first name is filed under her as the chats write her, its words left as written', async () => {
    const s = new NoteStore(memorySql());
    const ai = fakeAi([{ notes: [{ about: 'Anna', note: 'Anna is allergic to nuts.' }] }]);
    const notes = await writeNotes(s, ai, said('Anna is allergic to nuts, remember that.'), CTX, newId);
    expect(notes.map((x) => [x.about, x.text])).toEqual([['Anna Virtanen', 'Anna is allergic to nuts.']]);
  });
});
