// The pass that writes notes while he knows voices: each line says whose voice it was in, a model reads which unnamed voices the
// lines introduce before the notes are written, and each note keeps who said it. With voices off the pass is as it was.
import { describe, expect, it } from 'vitest';
import { INTRO_SYSTEM, NOTE_MODEL, NOTE_SYSTEM, PRINTS_SYSTEM, introUser, labelsOf, noteUser, readIntroductions, writeNotes, type Heard } from '../src/memory/notes';
import { NoteStore } from '../src/memory/store';
import { fakeAi, memorySql } from './memory-fakes';

const NOW = Date.parse('2026-11-30T17:05:00Z');
const PEOPLE = ['Mia Korhonen', 'Anna Virtanen', 'Sophia Lind', 'Jonas Berg', 'Leo Salminen', 'Sofia Marin'];
const CTX = { name: 'Robin', people: PEOPLE, now: NOW, zone: 'Europe/Helsinki' };
let n = 0;
const newId = () => `n${(n += 1)}`;
const unnamed = (id: string) => ({ id, name: null });

describe('the labels of a pass with voices', () => {
  const lines: Heard[] = [
    { who: 'self', text: 'Come in!', at: NOW },
    { who: 'other', text: "Hi, I'm Leo.", at: NOW, voice: unnamed('a') },
    { who: 'other', text: 'This smells amazing.', at: NOW, voice: unnamed('b') },
    { who: 'other', text: 'Jonas is coming too.', at: NOW, voice: { id: 'c', name: 'Mia' } },
    { who: 'other', text: 'Great.', at: NOW },
    { who: 'other', text: 'So hungry.', at: NOW, voice: unnamed('a') },
  ];
  it('the wearer, a known voice by its name, an unnamed one by its number in the pass, and someone he could not tell', () => {
    const { label, voiceOf } = labelsOf(lines);
    expect(lines.map(label)).toEqual(['The wearer', 'Voice 1', 'Voice 2', 'Mia', 'Someone else', 'Voice 1']);
    expect([voiceOf('Voice 1'), voiceOf('voice 2'), voiceOf('Mia'), voiceOf('Voice 3'), voiceOf('Someone else')]).toEqual(['a', 'b', 'c', null, null]);
    expect(noteUser({ ...CTX, prints: true }, [], lines)).toContain('Voice 1: «Hi, I\'m Leo.»\nVoice 2: «This smells amazing.»\nMia: «Jonas is coming too.»\nSomeone else: «Great.»');
    expect(introUser(lines)).toBe(["The lines, oldest first:", 'The wearer: «Come in!»', "Voice 1: «Hi, I'm Leo.»", 'Voice 2: «This smells amazing.»', 'Mia: «Jonas is coming too.»', 'Someone else: «Great.»', 'Voice 1: «So hungry.»'].join('\n'));
  });
  it('with voices off the lines are told as they were, whatever voices they carry', () => {
    expect(noteUser(CTX, [], lines)).toContain('Someone else: «Hi, I\'m Leo.»\nSomeone else: «This smells amazing.»\nSomeone else: «Jonas is coming too.»');
  });
});

describe('the introductions a model read', () => {
  it('a voice\'s own name is clear; presented or greeted by name is a hint; anything else is none', () => {
    expect(readIntroductions({ response: { voices: [
      { voice: 'Voice 1', name: 'Leo', how: 'own' }, { voice: 'Voice 2', name: ' Jonas ', how: 'greeted' }, { voice: 'Voice 3', name: 'Mia', how: 'presented' },
      { voice: 'Voice 4', name: 'Anna', how: 'mentioned' }, { voice: 'Voice 5', name: '', how: 'own' }, { voice: 7, name: 'x', how: 'own' },
    ] } })).toEqual([{ voice: 'Voice 1', name: 'Leo', clear: true }, { voice: 'Voice 2', name: 'Jonas', clear: false }, { voice: 'Voice 3', name: 'Mia', clear: false }]);
    expect(readIntroductions({ response: 'Here: {"voices":[{"voice":"Voice 1","name":"Leo","how":"own"}]}' })).toEqual([{ voice: 'Voice 1', name: 'Leo', clear: true }]);
    for (const out of [null, 'no', { response: { voices: 'x' } }]) expect(readIntroductions(out)).toEqual([]);
  });
});

describe('a pass with voices', () => {
  it('asks who is introduced first, names that voice, and the notes are written with its name and keep who said them', async () => {
    const s = new NoteStore(memorySql());
    const ai = fakeAi([
      { voices: [{ voice: 'Voice 1', name: 'Leo', how: 'own' }] },
      { notes: [{ about: 'Leo', note: 'Leo just got back from the lake.', by: 'Leo' }, { about: 'you', note: 'You plan to cook pasta tonight.', by: 'the wearer' }] },
    ]);
    const named: [string, string, boolean][] = [];
    const lines: Heard[] = [
      { who: 'other', text: "Hi, I'm Leo, we just got back from the lake.", at: NOW, voice: unnamed('a') },
      { who: 'self', text: "I'm cooking pasta tonight.", at: NOW + 1000 },
    ];
    const notes = await writeNotes(s, ai, lines, { ...CTX, prints: true }, newId, async (id, name, clear) => { named.push([id, name, clear]); return name; });
    expect(named).toEqual([['a', 'Leo', true]]);
    const asked = ai.calls.filter((c) => c.model === NOTE_MODEL).map((c) => (c.input.messages as { content: string }[]));
    expect(asked[0][0].content).toBe(INTRO_SYSTEM);
    expect(asked[1][0].content).toBe(PRINTS_SYSTEM);
    expect(asked[1][1].content).toContain("Leo: «Hi, I'm Leo, we just got back from the lake.»");
    expect(notes.map((x) => [x.text, x.by, x.yours])).toEqual([['Leo just got back from the lake.', 'Leo', undefined], ['You plan to cook pasta tonight.', undefined, true]]);
    expect(s.list().find((k) => k.by === 'Leo')?.voice).toBe('a');
  });

  it('a voice he knows: asked about too (a known voice may give another name), and its first-person fact is kept as theirs', async () => {
    const s = new NoteStore(memorySql());
    const ai = fakeAi([{ voices: [] }, { notes: [{ about: 'Leo', note: "Leo's birthday is on 14 December.", by: 'Leo' }] }]);
    const named: string[] = [];
    const notes = await writeNotes(s, ai, [{ who: 'other', text: "Don't forget, my birthday's the fourteenth of December.", at: NOW, voice: { id: 'a', name: 'Leo' } }], { ...CTX, prints: true }, newId, async (_id, name) => { named.push(name); return null; });
    expect(ai.calls.filter((c) => c.model === NOTE_MODEL)).toHaveLength(2);
    expect(named).toEqual([]);
    expect(notes).toMatchObject([{ about: 'Leo Salminen', text: "Leo's birthday is on 14 December.", by: 'Leo' }]);
  });

  it('one voice introduced as two people names nobody; a known voice that gives another name is told, and its lines are nobody\'s', async () => {
    const s = new NoteStore(memorySql());
    const ai = fakeAi([
      { voices: [{ voice: 'Voice 1', name: 'Leo', how: 'own' }, { voice: 'Voice 1', name: 'Mia', how: 'own' }, { voice: 'Leo', name: 'Anna', how: 'own' }] },
      { notes: [] },
    ]);
    const told: [string, string, boolean][] = [];
    await writeNotes(s, ai, [
      { who: 'other', text: "Hi, I'm Leo.", at: NOW, voice: unnamed('a') },
      { who: 'other', text: "And I'm Mia.", at: NOW, voice: unnamed('a') },
      { who: 'other', text: "Hi, I'm Anna.", at: NOW, voice: { id: 'k', name: 'Leo' } },
    ], { ...CTX, prints: true }, newId, async (id, name, clear) => { told.push([id, name, clear]); return null; });
    expect(told).toEqual([['k', 'Anna', true]]);
    const asked = ai.calls.filter((c) => c.model === NOTE_MODEL).map((c) => (c.input.messages as { content: string }[]))[1][1].content;
    expect(asked).toContain("Voice 1: «Hi, I'm Leo.»");
    expect(asked).toContain("Voice 2: «Hi, I'm Anna.»");
  });

  it('a note from a voice he could not tell says nothing of who said it; an introduction of a known name or of the wearer names nothing', async () => {
    const s = new NoteStore(memorySql());
    const ai = fakeAi([
      { voices: [{ voice: 'Voice 2', name: 'Mia', how: 'own' }, { voice: 'The wearer', name: 'Robin', how: 'own' }] },
      { notes: [{ about: 'none', note: 'Someone is allergic to nuts.', by: 'someone else' }] },
    ]);
    const named: string[] = [];
    const notes = await writeNotes(s, ai, [
      { who: 'other', text: "I'm allergic to nuts.", at: NOW },
      { who: 'other', text: 'Nice.', at: NOW, voice: unnamed('a') },
    ], { ...CTX, prints: true }, newId, async (_id, name) => { named.push(name); return name; });
    expect(named).toEqual([]);
    expect(notes[0].by).toBeUndefined();
    expect(notes[0].yours).toBeUndefined();
  });

  it('with voices off: the same prompt, the same schema, no question of introductions, and nothing of who said it', async () => {
    const s = new NoteStore(memorySql());
    const ai = fakeAi([{ notes: [{ about: 'Leo', note: "Leo's birthday is on 14 December.", by: 'Leo' }] }]);
    const notes = await writeNotes(s, ai, [{ who: 'other', text: "Leo's birthday is the fourteenth of December.", at: NOW, voice: { id: 'a', name: 'Leo' } }], CTX, newId, async () => 'Leo');
    const calls = ai.calls.filter((c) => c.model === NOTE_MODEL);
    expect(calls).toHaveLength(1);
    expect((calls[0].input.messages as { content: string }[])[0].content).toBe(NOTE_SYSTEM);
    expect((calls[0].input.response_format as { json_schema: { properties: Record<string, unknown> } }).json_schema.properties).not.toHaveProperty('voices');
    expect(notes[0]).toEqual({ id: notes[0].id, at: new Date(NOW).toISOString(), about: 'Leo Salminen', mine: false, text: "Leo's birthday is on 14 December." });
  });
});
