// The site's lens cards say what the words beside them say: each card's last screen, as the app's own screens make it.

import { describe, expect, it } from 'vitest';
import { screenFor } from '../../glasses/src/screens';
import type { Card, Screen } from '../../glasses/src/types';
import { cardsAt, pageNow } from '../src/cards';
import type { Beat } from '../src/lens';

const now = pageNow(new Date('2026-11-26T09:00:00'));
const cards = cardsAt(now);
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const shown = (card: Card): Screen => screenFor(card, { now, zone, listen: 'always', record: false });
const last = (beats: Beat[]): Card => beats[beats.length - 1].card;

describe("the site's lens cards", () => {
  it('pins their time to 14:05 on the day they are shown', () => {
    expect(now.getHours()).toBe(14);
    expect(now.getMinutes()).toBe(5);
  });

  it('answers the moon in the corner, under the question that was asked', () => {
    const s = shown(last(cards.moon));
    expect(s.words.full).toBe('About 384,400 km on average.');
    expect(s.under.text).toContain('How far away is the moon, actually?');
    expect(cards.hero).toBe(cards.moon);
  });

  it("puts the reply under Mia's message, as the film shows it, ready for a tap", () => {
    const card = last(cards.ready);
    expect(card.k).toBe('draft');
    if (card.k !== 'draft') return;
    expect(card.text).toBe('Stuck in traffic, twenty minutes at least.');
    expect(card.answers?.text).toBe('I got us the table by the window.');
    expect(card.person.name).toBe('Mia Korhonen');
    expect(shown(card).title.text).toContain('Mia');
  });

  it('answers from a note of two evenings ago, with who said it and when under it and no network', () => {
    const card = last(cards.remember);
    expect(card.k).toBe('answer');
    if (card.k !== 'answer') return;
    expect(card.text).toBe('Monday, 14 December.');
    expect(card.by).toBe('Leo');
    expect(card.source).toBeNull();
    expect(new Date(card.heard ?? 0).getTime()).toBe(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2, 19, 20).getTime());
    const s = shown(card);
    expect(s.right.text).toBe('');
    expect(s.words.full).toBe('Monday, 14 December.');
    // He knew the voice it was said in: the line under the answer names Leo, as the film's last card does.
    expect(JSON.stringify(s)).toContain('Leo said it');
    expect(JSON.stringify(s)).not.toContain('you heard it');
  });

  it("answers where Jonas said to meet from his own Telegram message, as the sample inbox has it", () => {
    const card = last(cards.find);
    expect(card.k).toBe('answer');
    if (card.k !== 'answer') return;
    expect(card.text).toBe('By the station clock, at 17:40.');
    expect(card.person?.name).toBe('Jonas Berg');
    expect(card.person?.network).toBe('telegram');
    expect(card.source?.text).toBe('Meet by the station clock at 17:40');
    expect(card.source?.network).toBe('telegram');
    const s = shown(card);
    expect(s.right.text).toBe('Telegram');
    expect(s.words.full).toBe('By the station clock, at 17:40.');
  });

  it('writes the promise down and says it comes back tonight', () => {
    const s = shown(last(cards.promise));
    expect(s.words.full).toBe('Send the photos tonight.');
    expect(s.under.text).toContain('tonight');
  });

  it('ends the send in its two seconds to stop it', () => {
    const s = shown(last(cards.send));
    expect(s.under.text).toBe('Sending. Swipe to stop.');
  });

  it("loops the hero through the whisper, Mia's reply, what he remembers and the promise, each read a while and then dark", () => {
    const kinds = cards.loop.map((b) => b.card.k);
    expect(kinds.filter((k) => k === 'dark')).toHaveLength(4);
    expect(kinds[kinds.length - 1]).toBe('dark');
    const resting = cards.loop.filter((b, i) => cards.loop[i + 1]?.card.k === 'dark');
    expect(resting.map((b) => b.card.k)).toEqual(['whisper', 'draft', 'answer', 'pledge']);
    for (const b of resting) expect(b.ms).toBeGreaterThanOrEqual(4000);
    for (const b of cards.loop) expect(b.ms).toBeGreaterThan(0);
  });
});
