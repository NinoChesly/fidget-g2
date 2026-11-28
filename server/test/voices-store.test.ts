// The voices one wearer's memory keeps: on until turned off, unnamed ones held a few days, named by one clear introduction or two
// hints that agree, linked to the one person in the chats with that first name, and forgotten one by one or all at once.
import { describe, expect, it } from 'vitest';
import { NoteStore } from '../src/memory/store';
import { UNNAMED_MAX, UNNAMED_MS, VoiceStore, linkOf } from '../src/memory/voices';
import { learnVoice, printsOf } from '../src/memory/prints';
import { NOTE_MODEL } from '../src/memory/notes';
import { fakeAi, memorySql } from './memory-fakes';

const NOW = Date.parse('2026-11-30T17:05:00Z');
const PEOPLE = ['Mia Korhonen', 'Anna Virtanen', 'Sophia Lind', 'Jonas Berg', 'Leo Salminen', 'Sofia Marin'];
const PRINT = { print: Float32Array.from({ length: 192 }, (_, i) => Math.sin(i + 1)), secs: 3 };

function stores() {
  const sql = memorySql();
  return { notes: new NoteStore(sql), voices: new VoiceStore(sql) };
}

describe('VoiceStore', () => {
  it('is on until the wearer turns it off, and gives a session nothing while off', () => {
    const { voices } = stores();
    expect(voices.on).toBe(true);
    voices.heard('v1', "Hi, I'm Leo.", NOW, PRINT);
    expect(printsOf(voices, NOW).kept.map((c) => c.id)).toEqual(['v1']);
    voices.on = false;
    expect(voices.on).toBe(false);
    expect(printsOf(voices, NOW)).toEqual({ on: false, known: [], heard: [], kept: [] });
    voices.on = true;
    expect(voices.on).toBe(true);
  });

  it('keeps a voice as its print, numbers only, and the print the session grew', () => {
    const { voices } = stores();
    const p = Float32Array.from({ length: 192 }, (_, i) => Math.sin(i));
    voices.heard('v1', "Hi, I'm Leo.", NOW, { print: p, secs: 3.5 });
    expect(voices.get('v1', NOW)).toMatchObject({ secs: 3.5 });
    expect(Object.keys(voices.get('v1', NOW)!)).not.toContain('clip');
    expect([...voices.get('v1', NOW)!.print]).toEqual([...p]);
    const q = Float32Array.from({ length: 192 }, (_, i) => Math.cos(i));
    voices.again('v1', 'Again.', NOW + 1, NOW, { print: q, secs: 6 });
    expect([...voices.get('v1', NOW)!.print]).toEqual([...q]);
    expect(voices.get('v1', NOW)!.secs).toBe(6);
    voices.again('v1', 'And again.', NOW + 2, NOW);
    expect([...voices.get('v1', NOW)!.print]).toEqual([...q]);
  });

  it('drops a table from before prints, which kept each voice\'s sound, with its voices', () => {
    const sql = memorySql();
    sql.exec('CREATE TABLE voices (id TEXT PRIMARY KEY, name TEXT, about TEXT, clip BLOB NOT NULL, at INTEGER NOT NULL, named INTEGER, seen INTEGER NOT NULL, hints TEXT NOT NULL, lines TEXT NOT NULL)');
    sql.exec("INSERT INTO voices VALUES ('old', 'Leo', NULL, ?, 1, 1, 1, '{}', '[]')", new Uint8Array(64_000));
    const voices = new VoiceStore(sql);
    expect(voices.all(NOW)).toEqual([]);
    voices.heard('v1', "Hi, I'm Leo.", NOW, PRINT);
    expect(voices.all(NOW).map((v) => v.id)).toEqual(['v1']);
    expect(sql.exec('SELECT name FROM pragma_table_info(?)', 'voices').toArray().map((r) => r.name)).not.toContain('clip');
  });

  it('takes an unnamed voice into another as one voice: its print and lines join, and it goes; a named one is never taken', () => {
    const { voices } = stores();
    voices.heard('a', "Hi, I'm Leo.", NOW, PRINT);
    voices.heard('b', 'We just got back from the lake.', NOW + 5, PRINT);
    voices.fold('a', 'b', { print: PRINT.print, secs: 5.5 }, NOW);
    expect(voices.all(NOW).map((v) => v.id)).toEqual(['a']);
    expect(voices.get('a', NOW)).toMatchObject({ secs: 5.5, seen: NOW + 5, at: NOW });
    expect(voices.get('a', NOW)!.lines.map((l) => l.text)).toEqual(["Hi, I'm Leo.", 'We just got back from the lake.']);
    voices.heard('c', "Hi, I'm Mia.", NOW, PRINT);
    voices.name('c', 'Mia', true, PEOPLE, NOW);
    voices.fold('a', 'c', PRINT, NOW);
    expect(voices.get('c', NOW)?.name).toBe('Mia');
  });

  it('a voice known by one name that clearly gives another is two people heard as one: it names nobody', () => {
    const { voices } = stores();
    voices.heard('a', "Hi, I'm Leo.", NOW, PRINT);
    voices.name('a', 'Leo', true, PEOPLE, NOW);
    expect(voices.name('a', 'Leo', true, PEOPLE, NOW)).toBeNull();
    expect(voices.get('a', NOW)?.name).toBe('Leo');
    expect(voices.name('a', 'Mia', false, PEOPLE, NOW)).toBeNull();
    expect(voices.get('a', NOW)?.name).toBe('Leo');
    expect(voices.name('a', 'Mia', true, PEOPLE, NOW)).toBeNull();
    expect(voices.get('a', NOW)).toMatchObject({ name: null, about: null });
  });

  it('holds an unnamed voice with its line for the phone, and drops it once its days are over', () => {
    const { voices } = stores();
    voices.heard('v1', "Don't forget, my birthday's the fourteenth of December.", NOW, PRINT);
    expect(voices.wire(NOW)).toEqual({ known: [], heard: [{ id: 'v1', line: "Don't forget, my birthday's the fourteenth of December.", at: new Date(NOW).toISOString() }] });
    expect(voices.all(NOW + UNNAMED_MS - 1)).toHaveLength(1);
    expect(voices.all(NOW + UNNAMED_MS + 1)).toEqual([]);
  });

  it('holds at most so many unnamed voices, the newest', () => {
    const { voices } = stores();
    for (let i = 0; i < UNNAMED_MAX + 2; i += 1) voices.heard(`v${i}`, 'Hello there.', NOW + i, PRINT);
    const kept = voices.all(NOW + 100).map((v) => v.id);
    expect(kept).toHaveLength(UNNAMED_MAX);
    expect(kept).not.toContain('v0');
    expect(kept).toContain(`v${UNNAMED_MAX + 1}`);
  });

  it('one clear introduction names a voice; one hint does not; two hints that agree do', () => {
    const { voices } = stores();
    voices.heard('a', "Hi, I'm Leo.", NOW, PRINT);
    voices.heard('b', 'Hey, long time.', NOW, PRINT);
    expect(voices.name('a', 'Leo', true, PEOPLE, NOW)).toBe('Leo');
    expect(voices.name('b', 'Jonas', false, PEOPLE, NOW)).toBeNull();
    expect(voices.get('b', NOW)?.name).toBeNull();
    expect(voices.name('b', 'Mia', false, PEOPLE, NOW)).toBeNull();
    expect(voices.name('b', 'Jonas', false, PEOPLE, NOW)).toBe('Jonas');
    expect(voices.wire(NOW).known.map((k) => [k.name, k.about]).sort()).toEqual([['Jonas', 'Jonas Berg'], ['Leo', 'Leo Salminen']]);
  });

  it('a named voice keeps its name against a later introduction; only the wearer renames it', () => {
    const { voices } = stores();
    voices.heard('a', "Hi, I'm Leo.", NOW, PRINT);
    voices.name('a', 'Leo', true, PEOPLE, NOW);
    expect(voices.name('a', 'Jonas', true, PEOPLE, NOW)).toBeNull();
    expect(voices.name('a', 'Jonas', true, PEOPLE, NOW, true)).toBe('Jonas');
  });

  it('links a name to the one person in the chats with that first name; none, or two, is no link', () => {
    expect(linkOf('Leo', PEOPLE)).toBe('Leo Salminen');
    expect(linkOf('leo', PEOPLE)).toBe('Leo Salminen');
    expect(linkOf('Pekka', PEOPLE)).toBeNull();
    expect(linkOf('Leo', [...PEOPLE, 'Leo Virtanen'])).toBeNull();
  });

  it('an unnamed voice keeps its last three lines, and a named one none', () => {
    const { voices } = stores();
    voices.heard('a', "Hi, I'm Leo.", NOW, PRINT);
    voices.again('a', 'One.', NOW + 1, NOW);
    voices.again('a', 'Two.', NOW + 2, NOW);
    voices.again('a', 'Three.', NOW + 3, NOW);
    expect(voices.get('a', NOW)?.lines.map((l) => l.text)).toEqual(['One.', 'Two.', 'Three.']);
    voices.name('a', 'Leo', true, PEOPLE, NOW);
    voices.again('a', 'Four.', NOW + 4, NOW);
    expect(voices.get('a', NOW)?.lines).toEqual([]);
    expect(voices.get('a', NOW)?.seen).toBe(NOW + 4);
  });

  it('forgets one voice, or all', () => {
    const { voices } = stores();
    voices.heard('a', 'x y', NOW, PRINT);
    voices.heard('b', 'x y', NOW, PRINT);
    voices.forget('a');
    expect(voices.all(NOW).map((v) => v.id)).toEqual(['b']);
    voices.forgetAll();
    expect(voices.all(NOW)).toEqual([]);
  });
});

describe('notes and the voice that said them', () => {
  it('a note keeps who said it, and gives it to the phone; a forgotten voice\'s notes keep the name they have', () => {
    const { notes } = stores();
    notes.add({ id: 'n1', at: NOW, about: 'Leo Salminen', mine: false, text: "Leo's birthday is on 14 December.", vec: null, voice: 'a', by: 'Leo' });
    notes.add({ id: 'n2', at: NOW + 1, about: null, mine: true, text: 'You plan to get Leo a board game.', vec: null, yours: true });
    notes.add({ id: 'n3', at: NOW + 2, about: null, mine: false, text: 'Someone is allergic to nuts.', vec: null });
    const [n3, n2, n1] = notes.list();
    expect([n1.by, n1.voice, n2.yours, n3.by, n3.yours]).toEqual(['Leo', 'a', true, undefined, undefined]);
    notes.unvoice('a');
    expect(notes.list().find((n) => n.id === 'n1')).toMatchObject({ by: 'Leo' });
    expect(notes.byVoice('a')).toEqual([]);
  });

  it('the notes of a voice taken into another become that voice\'s, with its name', () => {
    const { notes } = stores();
    notes.add({ id: 'n1', at: NOW, about: null, mine: false, text: 'Someone just got back from the lake.', vec: null, voice: 'b' });
    notes.revoice('b', 'a', 'Leo');
    expect(notes.list()[0]).toMatchObject({ voice: 'a', by: 'Leo' });
    notes.add({ id: 'n2', at: NOW + 1, about: null, mine: false, text: 'Someone likes lasagne.', vec: null, voice: 'c' });
    notes.revoice('c', 'a', null);
    expect(notes.list()[0]).toMatchObject({ voice: 'a' });
    expect(notes.list()[0].by).toBeUndefined();
  });

  it('a voice that gets its name brings its notes with it: written again by the note model, with its name', async () => {
    const { notes, voices } = stores();
    voices.on = true;
    voices.heard('a', "Don't forget, my birthday's the fourteenth of December.", NOW, PRINT);
    notes.add({ id: 'n1', at: NOW, about: null, mine: false, text: "Someone's birthday is on 14 December.", vec: null, voice: 'a' });
    const ai = fakeAi([{ about: 'Leo', note: "Leo's birthday is on 14 December." }]);
    expect(await learnVoice(notes, voices, ai, 'a', 'Leo', true, PEOPLE, NOW, false)).toBe('Leo');
    expect(notes.list()[0]).toMatchObject({ text: "Leo's birthday is on 14 December.", about: 'Leo Salminen', by: 'Leo' });
    expect(ai.calls.filter((c) => c.model === NOTE_MODEL)).toHaveLength(1);
  });

  it('a hint alone names nothing and writes nothing again', async () => {
    const { notes, voices } = stores();
    voices.heard('a', 'Hey, long time.', NOW, PRINT);
    notes.add({ id: 'n1', at: NOW, about: null, mine: false, text: 'Someone is moving to Tampere.', vec: null, voice: 'a' });
    const ai = fakeAi();
    expect(await learnVoice(notes, voices, ai, 'a', 'Leo', false, PEOPLE, NOW, false)).toBeNull();
    expect(notes.list()[0].by).toBeUndefined();
    expect(ai.calls).toEqual([]);
  });
});
