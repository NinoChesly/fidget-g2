// A change the wearer speaks to the draft that waits, as its writer is told to make it: a change to the whole message (shorter,
// warmer, more formal) is made plainly, with what it tells kept, and an addition joins the message's own sentence.
import { describe, expect, it } from 'vitest';
import { systemFor, userFor, type WriteJob } from '../src/writer/prompts';

const DRAFT = 'Running about twenty minutes late, the train stopped outside the station.';
const CHANGE: Extract<WriteJob, { kind: 'tell' }> = { kind: 'tell', said: 'Make it shorter.', to: 'Mia Korhonen', network: 'telegram', chat: [], draft: DRAFT };

const FIRST = "The wearer's words are a change to it, not the message: write the whole message again with the change made.";
const ONE_THING = 'A change to one thing (a number, a time, a word) changes only that, and a removal takes out only that: the rest stays as it is.';
const ADDITION = 'An addition, as in "and say", "add that", "also" or "oh, and", joins the message as a person would write it, in the same sentence where it fits, and all it said stays, as in: I\'ve got the banner. with "add that I\'ve got the balloons" becomes: I\'ve got the banner and the balloons.';
const WHOLE = 'A change to the whole message, as in shorter, warmer or more formal, is the one change that touches all of it: write it anew that way, so that the difference is plain at a glance, and so that it still tells them what it told them.';
const SHORTER = 'Shorter is the shortest way a person in a hurry would still type it, about half the words, unless they ask for less: each thing it tells in fewer words, with no filler, a reason cut down to its gist and a detail they can do without left out, and every time, number and name kept, and a sorry or a thanks kept in a word, as in: I\'m going to be about an hour late because I had a puncture just outside town and had to wait for the tow truck. becomes: An hour late, I had a puncture. A message that only loses a word or two is not what they asked for.';
const TONE = 'Warmer or more formal changes how it sounds, in a few words of that kind, and adds no fact.';
const INSTEAD = 'Only "say ... instead", or a whole new message, replaces it.';

describe('a change to the draft that waits: what its writer is told', () => {
  const u = userFor(CHANGE, 'UTC');

  it('comes right after the waiting message, as one line, in this order', () => {
    expect(u).toContain(`The message waiting to be sent: «${DRAFT}»\n${[FIRST, ONE_THING, ADDITION, WHOLE, SHORTER, TONE, INSTEAD].join(' ')}\n`);
  });

  it('does not tell it to keep everything else the message says, nor to add an addition after it', () => {
    expect(u).not.toContain('keep everything else it says');
    expect(u).not.toContain('is added to it');
  });

  it('a change to the whole message writes it anew that way, plainly, and it still tells them what it told them', () => {
    expect(u).toContain(WHOLE);
  });

  it('shorter is about half the words, with every time, number and name kept, and a sorry or a thanks in a word', () => {
    expect(u).toContain('Shorter is the shortest way a person in a hurry would still type it, about half the words, unless they ask for less');
    expect(u).toContain('a reason cut down to its gist and a detail they can do without left out');
    expect(u).toContain('and every time, number and name kept, and a sorry or a thanks kept in a word');
    expect(u).toContain('A message that only loses a word or two is not what they asked for.');
  });

  it('its example of shorter is under half the words of the message it shortens', () => {
    const [, before, after] = /as in: (I'm going to be .+?) becomes: (An hour late.+?\.) A message/.exec(u) ?? [];
    const words = (text: string) => text.split(/\s+/).length;
    expect(words(before)).toBe(24);
    expect(words(after)).toBe(7);
    expect(words(after)).toBeLessThanOrEqual(words(before) / 2);
  });

  it('warmer or more formal changes how it sounds and adds no fact', () => {
    expect(u).toContain(TONE);
  });

  it('an addition joins the message as a person would write it, and all it said stays', () => {
    expect(u).toContain(ADDITION);
  });

  it('a change to one thing changes only that, a removal takes out only that, and only "instead" replaces the message', () => {
    expect(u).toContain(ONE_THING);
    expect(u).toContain(INSTEAD);
  });

  it('is told only when a draft waits, and never in what a message\'s writer is always told', () => {
    const { draft: _draft, ...fresh } = CHANGE;
    for (const part of [FIRST, WHOLE, 'Shorter is', TONE, INSTEAD]) {
      expect(userFor(fresh, 'UTC')).not.toContain(part);
      expect(systemFor('tell')).not.toContain(part);
    }
  });

  it('holds no em dash, and names neither the model nor its maker', () => {
    expect(u).not.toMatch(/\u2014|Claude|Anthropic|\bAI\b/);
  });
});
