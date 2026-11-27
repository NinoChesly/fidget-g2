// The sample memory: a few invented notes from this week, for a wearer on the sample inbox whose memory never held a note.
import { describe, expect, it } from 'vitest';
import { SAMPLE_CHATS } from '../src/inbox/sample-data';
import { SEED, seedNotes, seededAt } from '../src/memory/seed';
import { NoteStore } from '../src/memory/store';
import { fakeAi, memorySql } from './memory-fakes';

const NOW = Date.parse('2026-11-27T10:00:00Z');   // 12:00 in Helsinki
let n = 0;
const newId = () => `s${(n += 1)}`;

describe('the sample memory', () => {
  it('each note heard that many days back at its time of day on the wearer\'s clock', () => {
    expect(new Date(seededAt(2, '19:20', NOW, 'Europe/Helsinki')).toISOString()).toBe('2026-11-25T17:20:00.000Z');
    expect(new Date(seededAt(1, '12:40', NOW, 'Asia/Tokyo')).toISOString()).toBe('2026-11-26T03:40:00.000Z');
    expect(new Date(seededAt(1, '12:40', NOW, 'Not/AZone')).toISOString()).toBe('2026-11-26T12:40:00.000Z');
    for (const s of SEED) expect(seededAt(s.days, s.time, NOW, 'Pacific/Auckland')).toBeLessThan(NOW);
  });

  it('stays true whatever day it is read: no weekday, about the sample\'s own people, and the board game for Leo\'s birthday', () => {
    const names = SAMPLE_CHATS.map((c) => c.name);
    for (const s of SEED) {
      expect(s.text, s.text).not.toMatch(/monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|yesterday/i);
      if (s.about !== null) expect(names, s.text).toContain(s.about);
    }
    expect(SEED.map((s) => s.text)).toEqual(expect.arrayContaining(["Leo's birthday is on 14 December.", 'You plan to get Leo a board game.']));
    // Jonas's desk is 214 and 4B is Sophia's neighbour in the sample inbox, and Sophia has a gig on the 12th: the notes say none of it.
    expect(SEED.map((s) => s.text).join(' ')).not.toMatch(/desk|4B|\b12\b/);
  });

  it('seeds a memory that never held a note, with embeddings, once: forgetting everything never brings it back', async () => {
    const s = new NoteStore(memorySql());
    expect(await seedNotes(s, fakeAi(), NOW, 'Europe/Helsinki', newId)).toBe(true);
    expect(s.list().map((k) => k.text).sort()).toEqual(SEED.map((x) => x.text).sort());
    expect(s.list().every((k) => k.vec !== null)).toBe(true);
    expect(await seedNotes(s, fakeAi(), NOW, 'Europe/Helsinki', newId)).toBe(false);
    s.forgetAll();
    expect(await seedNotes(s, fakeAi(), NOW, 'Europe/Helsinki', newId)).toBe(false);
    expect(s.count).toBe(0);
  });

  it('a memory that held notes before is not seeded; one whose embeddings did not come stays empty and is tried again', async () => {
    const held = new NoteStore(memorySql());
    held.add({ id: 'x', at: NOW, about: null, mine: true, text: 'You plan to call your mum.', vec: null });
    held.forget('x');
    expect(await seedNotes(held, fakeAi(), NOW, 'UTC', newId)).toBe(false);
    const s = new NoteStore(memorySql());
    const failing = fakeAi();
    failing.fail = true;
    await expect(seedNotes(s, failing, NOW, 'UTC', newId)).rejects.toThrow();
    expect(s.count).toBe(0);
    expect(s.held).toBe(false);
    expect(await seedNotes(s, fakeAi(), NOW, 'UTC', newId)).toBe(true);
  });
});
