// The voices one wearer's memory keeps: off until turned on, unnamed ones held a few days, named by one clear introduction or two
// hints that agree, linked to the one person in the chats with that first name, and forgotten one by one or all at once.
import { describe, expect, it } from 'vitest';
import { NoteStore } from '../src/memory/store';
import { CLIP_MAX_BYTES, UNNAMED_MAX, UNNAMED_MS, VoiceStore, linkOf } from '../src/memory/voices';
import { learnVoice, printsOf } from '../src/memory/prints';
import { NOTE_MODEL } from '../src/memory/notes';
import { fakeAi, memorySql } from './memory-fakes';

const NOW = Date.parse('2026-11-30T17:05:00Z');
const PEOPLE = ['Mia Korhonen', 'Anna Virtanen', 'Sophia Lind', 'Jonas Berg', 'Leo Salminen', 'Sofia Marin'];
const pcm = (bytes: number, v = 1) => new Uint8Array(bytes).fill(v);

function stores() {
  const sql = memorySql();
  return { notes: new NoteStore(sql), voices: new VoiceStore(sql) };
}

describe('VoiceStore', () => {
  it('is off until the wearer turns it on, and keeps nothing a session is given while off', () => {
    const { voices } = stores();
    expect(voices.on).toBe(false);
    voices.heard('v1', pcm(64_000), "Hi, I'm Leo.", NOW);
    expect(printsOf(voices, NOW)).toEqual({ on: false, known: [], heard: [], clips: [] });
    voices.on = true;
    expect(voices.on).toBe(true);
    expect(printsOf(voices, NOW).clips.map((c) => c.id)).toEqual(['v1']);
    voices.on = false;
    expect(voices.on).toBe(false);
  });

  it('holds an unnamed voice with its line for the phone, and drops it once its days are over', () => {
    const { voices } = stores();
    voices.heard('v1', pcm(64_000), "Don't forget, my birthday's the fourteenth of December.", NOW);
    expect(voices.wire(NOW)).toEqual({ known: [], heard: [{ id: 'v1', line: "Don't forget, my birthday's the fourteenth of December.", at: new Date(NOW).toISOString() }] });
    expect(voices.all(NOW + UNNAMED_MS - 1)).toHaveLength(1);
    expect(voices.all(NOW + UNNAMED_MS + 1)).toEqual([]);
  });

  it('holds at most so many unnamed voices, the newest', () => {
    const { voices } = stores();
    for (let i = 0; i < UNNAMED_MAX + 2; i += 1) voices.heard(`v${i}`, pcm(32_000), 'Hello there.', NOW + i);
    const kept = voices.all(NOW + 100).map((v) => v.id);
    expect(kept).toHaveLength(UNNAMED_MAX);
    expect(kept).not.toContain('v0');
    expect(kept).toContain(`v${UNNAMED_MAX + 1}`);
  });

  it('one clear introduction names a voice; one hint does not; two hints that agree do', () => {
    const { voices } = stores();
    voices.heard('a', pcm(32_000), "Hi, I'm Leo.", NOW);
    voices.heard('b', pcm(32_000), 'Hey, long time.', NOW);
    expect(voices.name('a', 'Leo', true, PEOPLE, NOW)).toBe('Leo');
    expect(voices.name('b', 'Jonas', false, PEOPLE, NOW)).toBeNull();
    expect(voices.get('b', NOW)?.name).toBeNull();
    expect(voices.name('b', 'Mia', false, PEOPLE, NOW)).toBeNull();
    expect(voices.name('b', 'Jonas', false, PEOPLE, NOW)).toBe('Jonas');
    expect(voices.wire(NOW).known.map((k) => [k.name, k.about]).sort()).toEqual([['Jonas', 'Jonas Berg'], ['Leo', 'Leo Salminen']]);
  });

  it('a named voice keeps its name against a later introduction; only the wearer renames it', () => {
    const { voices } = stores();
    voices.heard('a', pcm(32_000), "Hi, I'm Leo.", NOW);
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

  it('a named voice\'s clip grows from the lines it is known by, up to its last eight seconds; an unnamed one keeps its last three lines', () => {
    const { voices } = stores();
    voices.heard('a', pcm(64_000, 1), "Hi, I'm Leo.", NOW);
    voices.again('a', 'One.', NOW + 1, null, NOW);
    voices.again('a', 'Two.', NOW + 2, null, NOW);
    voices.again('a', 'Three.', NOW + 3, null, NOW);
    expect(voices.get('a', NOW)?.lines.map((l) => l.text)).toEqual(['One.', 'Two.', 'Three.']);
    voices.name('a', 'Leo', true, PEOPLE, NOW);
    voices.again('a', 'Four.', NOW + 4, pcm(200_000, 2), NOW);
    const clip = voices.get('a', NOW)!.clip;
    expect(clip.length).toBe(CLIP_MAX_BYTES);
    expect(clip[clip.length - 1]).toBe(2);
    expect(clip[0]).toBe(1);
    expect(voices.get('a', NOW)?.seen).toBe(NOW + 4);
  });

  it('forgets one voice, or all', () => {
    const { voices } = stores();
    voices.heard('a', pcm(32_000), 'x y', NOW);
    voices.heard('b', pcm(32_000), 'x y', NOW);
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

  it('a voice that gets its name brings its notes with it: written again by the note model, with its name', async () => {
    const { notes, voices } = stores();
    voices.on = true;
    voices.heard('a', pcm(32_000), "Don't forget, my birthday's the fourteenth of December.", NOW);
    notes.add({ id: 'n1', at: NOW, about: null, mine: false, text: "Someone's birthday is on 14 December.", vec: null, voice: 'a' });
    const ai = fakeAi([{ about: 'Leo', note: "Leo's birthday is on 14 December." }]);
    expect(await learnVoice(notes, voices, ai, 'a', 'Leo', true, PEOPLE, NOW, false)).toBe('Leo');
    expect(notes.list()[0]).toMatchObject({ text: "Leo's birthday is on 14 December.", about: 'Leo Salminen', by: 'Leo' });
    expect(ai.calls.filter((c) => c.model === NOTE_MODEL)).toHaveLength(1);
  });

  it('a hint alone names nothing and writes nothing again', async () => {
    const { notes, voices } = stores();
    voices.heard('a', pcm(32_000), 'Hey, long time.', NOW);
    notes.add({ id: 'n1', at: NOW, about: null, mine: false, text: 'Someone is moving to Tampere.', vec: null, voice: 'a' });
    const ai = fakeAi();
    expect(await learnVoice(notes, voices, ai, 'a', 'Leo', false, PEOPLE, NOW, false)).toBeNull();
    expect(notes.list()[0].by).toBeUndefined();
    expect(ai.calls).toEqual([]);
  });
});
