// The wearer's notes: how they are kept and found, and the pass that writes them, on a fake Workers AI.
import { describe, expect, it } from 'vitest';
import { EMBED_MODEL, LINES_MAX, NOTE_MODEL, NOTE_SYSTEM, noteUser, readNotes, recallNotes, writeNotes, type Heard } from '../src/memory/notes';
import { NOTES_MAX, NOTE_CHARS, NoteStore } from '../src/memory/store';
import { bag, fakeAi, memorySql } from './memory-fakes';

const NOW = Date.parse('2026-11-27T12:05:00Z');
const PEOPLE = ['Mia Korhonen', 'Anna Virtanen', 'Sophia Lind', 'Jonas Berg', 'Leo Salminen', 'Sofia Marin'];
const CTX = { name: 'Robin', people: PEOPLE, now: NOW, zone: 'Europe/Helsinki' };
const vec = (t: string) => Float32Array.from(bag(t));
const heard = (lines: [('self' | 'other'), string][]): Heard[] => lines.map(([who, text], i) => ({ who, text, at: NOW - (lines.length - i) * 1000 }));
let n = 0;
const newId = () => `n${(n += 1)}`;

describe('NoteStore', () => {
  it('keeps notes newest first, cut to their bounds, and the oldest go past the most it keeps', () => {
    const s = new NoteStore(memorySql());
    s.add({ id: 'a', at: 1, about: 'Leo Salminen', mine: false, text: "Leo's birthday is on Saturday.", vec: vec('leo birthday saturday') });
    s.add({ id: 'b', at: 2, about: null, mine: true, text: `  You   will get Leo a board game. ${'x'.repeat(300)}`, vec: null });
    const list = s.list();
    expect(list.map((k) => k.id)).toEqual(['b', 'a']);
    expect(list[0].text.length).toBe(NOTE_CHARS);
    expect(list[0].mine).toBe(true);
    expect(list[1].vec?.length).toBe(64);
    for (let i = 0; i < NOTES_MAX; i += 1) s.add({ id: `m${i}`, at: 10 + i, about: null, mine: false, text: 't', vec: null });
    expect(s.count).toBe(NOTES_MAX);
    expect(s.list().some((k) => k.id === 'a')).toBe(false);
  });

  it('forgets one, or all; remembers his name and whether notes are written (on until turned off)', () => {
    const s = new NoteStore(memorySql());
    s.add({ id: 'a', at: 1, about: null, mine: false, text: 'one', vec: null });
    s.add({ id: 'b', at: 2, about: null, mine: false, text: 'two', vec: null });
    s.forget('a');
    expect(s.list().map((k) => k.id)).toEqual(['b']);
    s.forgetAll();
    expect(s.count).toBe(0);
    expect(s.on).toBe(true);
    s.on = false;
    expect(s.on).toBe(false);
    expect(s.name).toBeNull();
    s.name = ' Robin ';
    expect(s.name).toBe('Robin');
    s.name = '';
    expect(s.name).toBeNull();
  });

  it('leans to a note that names the person in its words, as to one about them', () => {
    const s = new NoteStore(memorySql());
    const line = vec('what am I getting Leo board game');
    // Two notes as close to the line, one naming Leo in its words; it ranks first when the line names Leo, and only then.
    s.add({ id: 'other', at: NOW, about: null, mine: true, text: 'You plan a board game night.', vec: line });
    s.add({ id: 'leo', at: NOW, about: null, mine: true, text: 'You plan to get Leo a board game.', vec: line });
    expect(s.search(line, ['Leo Salminen'], NOW).map((k) => k.id)[0]).toBe('leo');
    expect(s.search(line, ['Mia Korhonen'], NOW).map((k) => k.id).sort()).toEqual(['leo', 'other']);
    expect(s.search(vec('nothing alike at all here'), ['Leo Salminen'], NOW)).toEqual([]);
  });

  it('the newest notes about a person or naming them, at most so many, whatever their closeness', () => {
    const s = new NoteStore(memorySql());
    s.add({ id: 'b', at: 2, about: 'Leo Salminen', mine: false, text: "Leo's birthday is on 14 December.", vec: null });
    s.add({ id: 'g', at: 3, about: null, mine: true, text: 'You plan to get Leo a board game.', vec: null });
    s.add({ id: 'a', at: 4, about: 'Anna Virtanen', mine: false, text: 'Anna is allergic to nuts.', vec: null });
    s.add({ id: 'l', at: 1, about: null, mine: false, text: 'Leona moved away.', vec: null });
    expect(s.about(['Leo Salminen'], 6).map((k) => k.id)).toEqual(['g', 'b']);
    expect(s.about(['Leo'], 1).map((k) => k.id)).toEqual(['g']);
    expect(s.about([], 6)).toEqual([]);
  });

  it('finds the notes that bear on a line, the one about a person the line names first, and none that do not', () => {
    const s = new NoteStore(memorySql());
    s.add({ id: 'leo', at: NOW - 3_600_000, about: 'Leo Salminen', mine: false, text: "Leo's birthday is on Saturday.", vec: vec("Leo's birthday is on Saturday.") });
    s.add({ id: 'anna', at: NOW, about: 'Anna Virtanen', mine: false, text: 'Anna is allergic to nuts.', vec: vec('Anna is allergic to nuts.') });
    expect(s.search(vec("When is Leo's birthday?"), ['Leo'], NOW).map((k) => k.id)).toEqual(['leo']);
    expect(s.search(vec('How far away is the moon?'), [], NOW)).toEqual([]);
    expect(s.says(vec("Leo's birthday is on Saturday"))).toBe(true);
    expect(s.says(vec('Mia moves to Tampere'))).toBe(false);
  });
});

describe('readNotes: what the model wrote', () => {
  it('takes at most three, with whom each is about: you is the wearer, none is nobody, a first name the chats know is kept whole', () => {
    expect(readNotes({ response: { notes: [{ about: 'you', note: 'You will get Leo a board game.' }, { about: 'Leo', note: "Leo's birthday is on Saturday." }, { about: 'none', note: 'Ramen next week.' }, { about: 'Mia', note: 'four' }] } }, PEOPLE)).toEqual([
      { about: null, mine: true, text: 'You will get Leo a board game.' },
      { about: 'Leo Salminen', mine: false, text: "Leo's birthday is on Saturday." },
      { about: null, mine: false, text: 'Ramen next week.' },
    ]);
  });

  it('a note left without its full stop gets one', () => {
    expect(readNotes({ response: { notes: [{ about: 'Anna', note: 'Anna is allergic to nuts' }, { about: 'you', note: 'Really?' }] } }).map((n) => n.text)).toEqual(['Anna is allergic to nuts.', 'Really?']);
  });

  it('reads JSON given as text, with words around it, and gives none for anything else', () => {
    expect(readNotes({ response: 'Sure! {"notes":[{"about":"Pekka","note":"Pekka plays chess."}]}' })).toEqual([{ about: 'Pekka', mine: false, text: 'Pekka plays chess.' }]);
    expect(readNotes({ choices: [{ message: { content: '{"notes":[]}' } }] })).toEqual([]);
    for (const out of [null, 'nope', { response: '{notes' }, { response: { notes: 'x' } }, { response: { notes: [{ about: 'you' }, 7] } }]) expect(readNotes(out)).toEqual([]);
  });
});

describe('writeNotes: a pass', () => {
  it('asks the note model with the lines quoted, the wearer\'s name and the time, and keeps what it writes with embeddings', async () => {
    const s = new NoteStore(memorySql());
    const ai = fakeAi([{ notes: [{ about: 'Leo', note: "Leo's birthday is on Saturday." }, { about: 'you', note: 'You will get Leo a board game.' }] }]);
    const notes = await writeNotes(s, ai, heard([['self', "Leo's birthday is on Saturday, I should get him a board game."], ['other', 'Nice, he loves those.']]), CTX, newId);
    expect(notes.map((x) => [x.about, x.mine, x.text])).toEqual([['Leo Salminen', false, "Leo's birthday is on Saturday."], [null, true, 'You will get Leo a board game.']]);
    expect(notes[0].at).toBe(new Date(NOW - 1000).toISOString());
    const ask = ai.calls.find((c) => c.model === NOTE_MODEL)!;
    const messages = ask.input.messages as { role: string; content: string }[];
    expect(messages[0]).toEqual({ role: 'system', content: NOTE_SYSTEM });
    expect(messages[1].content).toContain('The wearer is «Robin».');
    expect(messages[1].content).toContain("The wearer: «Leo's birthday is on Saturday, I should get him a board game.»");
    expect(messages[1].content).toContain('Someone else: «Nice, he loves those.»');
    expect(messages[1].content).toContain('It is now Friday, 27 November 2026 at 14:05.');
    expect(s.list().every((k) => k.vec !== null)).toBe(true);
    expect(ai.calls.filter((c) => c.model === EMBED_MODEL)).toHaveLength(1);   // nothing kept before: no search for related notes
  });

  it('shows the pass the related notes it already has, and keeps no note one kept already says', async () => {
    const s = new NoteStore(memorySql());
    s.add({ id: 'leo', at: NOW - 86_400_000, about: 'Leo Salminen', mine: false, text: "Leo's birthday is on Saturday.", vec: vec("Leo's birthday is on Saturday.") });
    const ai = fakeAi([{ notes: [{ about: 'Leo', note: "Leo's birthday is Saturday." }, { about: 'Leo', note: 'Leo loves board games.' }] }]);
    const notes = await writeNotes(s, ai, heard([['self', "Don't forget, Leo's birthday is Saturday, he loves board games."]]), CTX, newId);
    expect(notes.map((x) => x.text)).toEqual(['Leo loves board games.']);
    const user = (ai.calls.find((c) => c.model === NOTE_MODEL)!.input.messages as { content: string }[])[1].content;
    expect(user).toContain("1. «Leo's birthday is on Saturday.»");
  });

  it('reads at most the newest lines, and nothing while notes are off or with no lines', async () => {
    const s = new NoteStore(memorySql());
    const ai = fakeAi();
    const many = heard(Array.from({ length: LINES_MAX + 5 }, (_, i) => ['self', `line ${i}`] as ['self', string]));
    await writeNotes(s, ai, many, CTX, newId);
    const user = (ai.calls.find((c) => c.model === NOTE_MODEL)!.input.messages as { content: string }[])[1].content;
    expect(user).not.toContain('«line 4»');
    expect(user).toContain(`«line ${LINES_MAX + 4}»`);
    s.on = false;
    const off = fakeAi([{ notes: [{ about: 'you', note: 'x' }] }]);
    expect(await writeNotes(s, off, heard([['self', 'Leo is moving.']]), CTX, newId)).toEqual([]);
    expect(off.calls).toEqual([]);
    s.on = true;
    expect(await writeNotes(s, off, [], CTX, newId)).toEqual([]);
    expect(off.calls).toEqual([]);
  });

  it('a model that fails fails the pass: nothing is kept', async () => {
    const s = new NoteStore(memorySql());
    const ai = fakeAi();
    ai.fail = true;
    await expect(writeNotes(s, ai, heard([['self', 'Leo is moving.']]), CTX, newId)).rejects.toThrow();
    expect(s.count).toBe(0);
  });

  it('the user prompt names no one when the wearer has no name, and the time is his own zone\'s', () => {
    const text = noteUser({ ...CTX, name: null, zone: 'Asia/Tokyo' }, [], heard([['self', 'hi']]));
    expect(text).toContain('The wearer is not named.');
    expect(text).toContain('It is now Friday, 27 November 2026 at 21:05.');
  });
});

describe('recallNotes', () => {
  it('embeds the line and gives the notes that bear on it; with none kept it asks nothing', async () => {
    const s = new NoteStore(memorySql());
    const ai = fakeAi();
    expect(await recallNotes(s, ai, "When is Leo's birthday?", ['Leo'], NOW)).toEqual([]);
    expect(ai.calls).toEqual([]);
    s.add({ id: 'leo', at: NOW, about: 'Leo Salminen', mine: false, text: "Leo's birthday is on Saturday.", vec: vec("Leo's birthday is on Saturday.") });
    expect((await recallNotes(s, ai, "When is Leo's birthday?", ['Leo'], NOW)).map((x) => x.id)).toEqual(['leo']);
  });
});
