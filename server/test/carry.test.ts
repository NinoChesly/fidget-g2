// What a session hands its successor at a renew: written within its limits, and read as data that is not trusted.

import { describe, expect, it } from 'vitest';
import { CARRY_MAX, carryOf } from '@fidget/shared';
import { readCarry, writeCarry, type Handover } from '../src/engine/carry';
import { NOW } from './fakes';

const T = NOW.getTime();
const MIA = { name: 'Mia Korhonen', network: 'telegram', chat: 's_mia', lastAt: null, unread: 0 };
const EMPTY: Handover = { talk: [], before: null, lens: null, shown: null, came: null, sample: null };

const FULL: Handover = {
  talk: [{ who: 'self', text: "I'm reading a book about the Romans at the moment.", at: T - 4_000 }, { who: 'other', text: 'Oh nice.', at: T - 2_000 }],
  before: { question: 'Who wrote Dune?', answer: 'Frank Herbert.', quiet: true, topic: 'world', person: null, who: 'self', at: T - 3_000 },
  lens: { person: MIA, at: T - 10_000 },
  shown: { kind: 'incoming', at: T - 2_000, ms: 12_000, texts: ['I got us the table by the window.', ''] },
  came: { person: MIA, text: 'I got us the table by the window.' },
  sample: { added: [{ chat: 's_mia', mine: true, text: 'Running ten minutes late, sorry!', at: T - 8_000 }], arrived: true },
};

/** Writes on one clock and reads on a later one, as the next session does. */
function across(h: Handover, later = 1_500): Handover | null {
  const raw = writeCarry(h, T);
  return raw === null ? null : readCarry(raw, T + later);
}

/** The wire form, to break by hand. */
function wire(h: Handover = FULL): Record<string, unknown> {
  return JSON.parse(writeCarry(h, T)!) as Record<string, unknown>;
}

describe('a carry', () => {
  it('is nothing when there is nothing to carry', () => {
    expect(writeCarry(EMPTY, T)).toBeNull();
  });

  it('places everything on the reader\'s clock by its age, the time on the way counted', () => {
    const got = across(FULL, 1_500)!;
    expect(got.talk).toEqual(FULL.talk);
    expect(got.before).toEqual(FULL.before);
    expect(got.lens).toEqual(FULL.lens);
    expect(got.shown).toEqual({ kind: 'incoming', at: T + 1_500, ms: 8_500, texts: FULL.shown!.texts });   // what is left of its time
    expect(got.came).toEqual(FULL.came);
    expect(got.sample).toEqual(FULL.sample);
  });

  it('is nothing at all when it says it was written in the future, or does not say when', () => {
    const w = wire();
    expect(readCarry(JSON.stringify({ ...w, at: T + 5_000 }), T)).toEqual(EMPTY);
    expect(readCarry(JSON.stringify({ ...w, at: undefined }), T)).toEqual(EMPTY);
    expect(readCarry(JSON.stringify({ ...w, at: 'now' }), T)).toEqual(EMPTY);
  });

  it('keeps the talk of the last 90 seconds, the answer before for its 15, and the lens while it lasts', () => {
    const old: Handover = {
      ...EMPTY,
      talk: [{ who: 'self', text: 'long ago', at: T - 90_000 }, { who: 'self', text: 'just now', at: T - 1_000 }],
      before: { ...FULL.before!, at: T - 15_000 },
      lens: { person: MIA, at: T - 30_000 },
      shown: { kind: 'answer', at: T - 10_000, ms: 10_000, texts: ['x'] },
    };
    const got = readCarry(writeCarry(old, T)!, T)!;
    expect(got.talk.map((l) => l.text)).toEqual(['just now']);
    expect(got.before).toBeNull();
    expect(got.lens).toBeNull();
    expect(got.shown).toBeNull();
  });

  it('drops what ran out on the way: a carry read late is stale', () => {
    const got = across(FULL, 15_500)!;
    expect(got.before).toBeNull();                 // its 15 seconds are up
    expect(got.shown).toBeNull();                  // the card's time is up
    expect(got.came).toBeNull();
    expect(got.lens).toEqual(FULL.lens);           // 4.5 seconds of it are left
    expect(across(FULL, 20_000)!.lens).toBeNull();
    expect(across(FULL, 100_000)?.talk ?? []).toEqual([]);
  });

  it('carries no message that came in without its card up', () => {
    expect(across({ ...FULL, shown: { ...FULL.shown!, kind: 'answer' } })!.came).toBeNull();
    expect(across({ ...FULL, shown: null })!.came).toBeNull();
  });

  it('cuts long words and keeps the newest when there is too much, so it always fits in 16 KB', () => {
    const long = 'word '.repeat(400);
    const many: Handover = {
      ...EMPTY,
      talk: Array.from({ length: 80 }, (_, i) => ({ who: 'self' as const, text: `${i} ${long}`, at: T - 80_000 + i * 1_000 })),
      sample: { added: Array.from({ length: 60 }, (_, i) => ({ chat: 's_mia', mine: true, text: `${i} ${long}`, at: T - 60_000 + i })), arrived: false },
    };
    const raw = writeCarry(many, T)!;
    expect(carryOf(raw)).toBe(raw);
    const got = readCarry(raw, T)!;
    expect(got.talk.length).toBeGreaterThan(0);
    expect(got.talk.at(-1)!.text.startsWith('79 ')).toBe(true);      // the newest stays
    expect(got.talk.every((l) => l.text.length <= 400)).toBe(true);
    expect(got.sample!.added.at(-1)!.text.startsWith('59 ')).toBe(true);
  });

  it('reads anything malformed as nothing: never an error', () => {
    for (const raw of ['', 'not json', '[]', 'null', '3', '{}', '{"v":2}', JSON.stringify({ ...wire(), v: 2 }), 'x'.repeat(CARRY_MAX + 1)]) {
      expect(() => readCarry(raw, T)).not.toThrow();
      expect(readCarry(raw, T)).toEqual(EMPTY);
    }
  });

  it('drops a bad line and keeps the good ones', () => {
    const w = wire();
    const good = (w.talk as unknown[])[0];
    const bad = [
      ['self', 'in the future', -1_000],
      ['someone', 'no such voice', 1_000],
      ['self', '', 1_000],
      ['self', 'x'.repeat(401), 1_000],
      ['self', 'a fraction', 1.5],
      ['self', 'too old', 90_000],
      'a string',
      ['self', 'more', 1_000, 'extra'],
      { who: 'self', text: 'an object', ago: 1_000 },
    ];
    const got = readCarry(JSON.stringify({ ...w, talk: [...bad, good] }), T)!;
    expect(got.talk).toEqual([{ who: 'self', text: "I'm reading a book about the Romans at the moment.", at: T - 4_000 }]);
  });

  it('drops the whole talk when it holds too many lines', () => {
    const w = wire();
    const line = (w.talk as unknown[])[0];
    expect(readCarry(JSON.stringify({ ...w, talk: Array.from({ length: 31 }, () => line) }), T)!.talk).toEqual([]);
    expect(readCarry(JSON.stringify({ ...w, talk: Array.from({ length: 30 }, () => line) }), T)!.talk).toHaveLength(30);
  });

  it('drops an answer before, a lens, a card or a sent message that is not whole, and keeps the rest', () => {
    const w = wire();
    const b = w.before as Record<string, unknown>;
    for (const before of [{ ...b, ago: -1 }, { ...b, topic: 'weather' }, { ...b, who: 'tv' }, { ...b, answer: 'x'.repeat(401) }, { ...b, quiet: 'yes' }, { ...b, person: { name: 'X' } }, { ...b, tell: false }, 'x']) {
      const got = readCarry(JSON.stringify({ ...w, before }), T)!;
      expect(got.before).toBeNull();
      expect(got.talk).toHaveLength(2);
    }
    const l = w.lens as Record<string, unknown>;
    for (const lens of [{ ...l, left: 0 }, { ...l, left: 30_001 }, { ...l, person: null }, { ...l, person: { ...MIA, chat: '' } }])
      expect(readCarry(JSON.stringify({ ...w, lens }), T)!.lens).toBeNull();
    const c = w.card as Record<string, unknown>;
    for (const card of [{ ...c, kind: 'draft' }, { ...c, left: -5 }, { ...c, left: 30_001 }, { ...c, texts: [] }, { ...c, texts: ['a', 'b', 'c'] }, { ...c, texts: [3] }]) {
      const got = readCarry(JSON.stringify({ ...w, card }), T)!;
      expect(got.shown).toBeNull();
      expect(got.came).toBeNull();
    }
    expect(readCarry(JSON.stringify({ ...w, card: { ...c, came: { text: 'no person' } } }), T)!.came).toBeNull();
    const s = w.sample as { added: Record<string, unknown>[]; arrived: boolean };
    const first = s.added[0];
    const added = [{ ...first, ago: -1 }, { ...first, mine: 'yes' }, { ...first, chat: '' }, { ...first, text: 'x'.repeat(501) }, { ...first, ago: 86_400_001 }, first];
    expect(readCarry(JSON.stringify({ ...w, sample: { added, arrived: true } }), T)!.sample).toEqual(FULL.sample);
    expect(readCarry(JSON.stringify({ ...w, sample: { added: Array.from({ length: 21 }, () => first), arrived: true } }), T)!.sample).toEqual({ added: [], arrived: true });
    expect(readCarry(JSON.stringify({ ...w, sample: { added: [first], arrived: 'yes' } }), T)!.sample).toEqual({ added: [{ ...FULL.sample!.added[0] }], arrived: false });
  });
});
