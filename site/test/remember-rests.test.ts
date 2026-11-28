// The site's memory card: once the answer is whole Fidget rests on it, as he does on the real lens, where the app sends
// such an answer whole.

import { describe, expect, it } from 'vitest';
import { motionFor, screenFor } from '../../glasses/src/screens';
import { cardsAt, pageNow } from '../src/cards';

const now = pageNow(new Date('2026-11-28T09:00:00'));
const cards = cardsAt(now);
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

describe('the card of what he remembers', () => {
  const card = cards.remember[cards.remember.length - 1].card;

  it('is a whole answer', () => {
    expect(card.k).toBe('answer');
    if (card.k !== 'answer') return;
    expect(card.done).toBe(true);
    expect(screenFor(card, { now, zone, listen: 'always', record: false }).streaming).toBeUndefined();
  });

  it('has Fidget hold up what he found and then stand still, never dig on', () => {
    const motion = motionFor(card);
    expect(motion?.pose).toBe('idea');
    expect(motion?.loop).toBe(false);
  });

  it('is the same card in the hero\'s loop', () => {
    const inLoop = cards.loop.find((b) => b.card.k === 'answer')?.card;
    expect(inLoop).toEqual(card);
  });
});
