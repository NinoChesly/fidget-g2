// The gallery's people are the sample inbox's: whoever a card is about, wrote a message on it, is looked up for it or is
// named in a promise has one of its six names, surname and all, and the row of networks still shows each label.
import { describe, expect, it } from 'vitest';
import type { Bubble, Person, Source } from '@fidget/shared';
import { screenFor } from '../src/screens';
import { SCRIPTS } from '../src/script';
import type { Card } from '../src/types';
import { SAMPLE_CHATS } from '../../server/src/inbox/sample-data';

const cards = SCRIPTS.gallery.flatMap((x) => ('show' in x ? [x.show] : []));
const NAMES = new Set(SAMPLE_CHATS.map((c) => c.name));
const FIRST = new Set(SAMPLE_CHATS.map((c) => c.name.split(' ')[0]));
const AT = { now: new Date(), zone: 'UTC', listen: 'always' as const, record: false };

const of = (p: Person | null | undefined): string[] => (p ? [p.name] : []);
const wrote = (...bubbles: (Bubble | undefined)[]): string[] => bubbles.flatMap((b) => (b !== undefined && !b.mine ? [b.from] : []));
const said = (s: Source | null): string[] => (s === null ? [] : [...(s.mine ? [] : [s.from]), ...wrote(...s.thread)]);
const looked = (name: string | undefined): string[] => (name === undefined || name === '' ? [] : [name]);

/**
 * Every whole name a card holds: whose chat it is, who wrote the messages on it, whose chat he looks in, whose message a
 * draft took its facts from, who wrote while it waited, and who today's trail names.
 */
function people(card: Card): string[] {
  switch (card.k) {
    case 'catch':
      return [...of(card.person), ...wrote(card.reply?.message, ...(card.reply?.more ?? []), ...(card.reply?.newer ?? [])), ...looked(card.looking)];
    case 'draft':
      return [
        ...of(card.person), ...wrote(card.answers, ...(card.more ?? []), ...(card.newer ?? [])), ...(card.uses ?? []).map((u) => u.from),
        ...(card.wrote ?? []).flatMap(of), ...looked(card.looking),
      ];
    case 'sent':
    case 'failed':
    case 'gone':
      return [...of(card.person), ...wrote(card.answers, ...(card.more ?? [])), ...(card.uses ?? []).map((u) => u.from)];
    case 'answer':
    case 'source':
      return [...of(card.person), ...said(card.source)];
    case 'incoming':
      return [...of(card.person), ...wrote(card.message), ...looked(card.looking)];
    case 'today':
      return card.entry === null || card.entry.who === null ? [] : [card.entry.who];
    case 'due':
      return of(card.pledge.person);
    case 'notfound':
      return of(card.person);
    default:
      return [];
  }
}

describe('the people of the gallery', () => {
  it('are the sample inbox\'s six, each by the whole name the inbox gives them, on every card', () => {
    const named = cards.flatMap((c) => people(c).map((name) => ({ k: c.k, name })));
    for (const { k, name } of named) expect(NAMES.has(name), `${name} on a ${k} card`).toBe(true);
    expect(new Set(named.map((n) => n.name))).toEqual(NAMES);
  });

  it('are the only ones a promise names: who it is with, and whoever its words speak of', () => {
    const DAYS = new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
    const OPENS = new Set(['Send', 'Call', 'They']);   // how a promise begins when it does not begin with who owes it
    const promises = cards.flatMap((c) => (c.k === 'pledge' ? [c.text] : c.k === 'due' ? [c.pledge.text] : []));
    expect(promises.length).toBeGreaterThan(10);
    for (const text of promises)
      for (const word of text.match(/\p{Lu}\p{Ll}+/gu) ?? []) expect(FIRST.has(word) || DAYS.has(word) || OPENS.has(word), `${word} in "${text}"`).toBe(true);
    for (const c of cards) if (c.k === 'due' && c.pledge.name !== null) expect(FIRST.has(c.pledge.name), c.pledge.name).toBe(true);
  });

  it('stand on the row of networks too: each of the eight other networks\' labels on a card of one of them, asked about by first name', () => {
    const ROW = ['whatsapp', 'linkedin', 'instagram', 'signal', 'line', 'tiktok', 'messenger', 'googlechat'];
    const LABELS = ['WhatsApp', 'LinkedIn', 'Instagram', 'Signal', 'LINE', 'TikTok', 'Messenger', 'Google Chat'];
    const row = cards.flatMap((c) => (c.k === 'catch' && c.person !== null && ROW.includes(c.person.network) ? [{ card: c, person: c.person }] : []));
    expect(row.map((r) => r.person.network)).toEqual(ROW);
    for (const [i, { card, person }] of row.entries()) {
      const first = person.name.split(' ')[0];
      expect(NAMES.has(person.name), person.name).toBe(true);
      expect(card.heard).toBe(`What did ${first} say about Friday?`);
      const s = screenFor(card, AT);
      expect([s.right.text, s.under.text, s.step.text]).toEqual([LABELS[i], `└  ${first}, on ${LABELS[i]}`, `└  looking in ${LABELS[i]}…`]);
    }
  });
});
