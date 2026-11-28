// The reading that teaches his voice: the wire that starts and ends it, and how far what the speech to text heard has come
// along the ready text. The heard texts are what the session's speech to text gave for readings of the text by four voices.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '../src/protocol';
import { parseClientMessage } from '../src/protocol';
import { READ_SLACK, READ_SLACK_RUN, READ_TEXT, READ_WORDS, readSoFar, wordsOf } from '../src/reading';

const ALL = READ_WORDS.length;

describe('the wire', () => {
  it('starts and ends a reading with read on and off, and nothing else', () => {
    expect(parseClientMessage('{"t":"read","on":true}')).toEqual({ t: 'read', on: true });
    expect(parseClientMessage('{"t":"read","on":false}')).toEqual({ t: 'read', on: false });
    for (const raw of ['{"t":"read"}', '{"t":"read","on":"yes"}', '{"t":"read","on":1}']) expect(parseClientMessage(raw), raw).toBeNull();
    expect(parseClientMessage('{"t":"read","on":true,"text":"x"}')).toEqual({ t: 'read', on: true });
  });

  it('sends back only how many of the text\'s words were read', () => {
    const e: ServerEvent = { t: 'read', words: 12 };
    expect(Object.keys(e)).toEqual(['t', 'words']);
  });
});

describe('the ready text', () => {
  it('is the one the phone always asked for, in words compared without case or punctuation', () => {
    expect(READ_TEXT).toBe('The north wind and the sun were arguing which of them was stronger, when a traveller came along, wrapped in a warm cloak.');
    expect(ALL).toBe(23);
    expect(wordsOf('The North Wind- and the Sun, were…')).toEqual(['the', 'north', 'wind', 'and', 'the', 'sun', 'were']);
  });
});

describe('how far a reading has come', () => {
  it('a whole reading, in one line or two as the speech to text ends them, reaches the end', () => {
    expect(readSoFar('The North Wind and the Sun were arguing which of them was stronger when a traveler came along wrapped in a warm cloak.')).toBe(ALL);
    expect(readSoFar('The north wind and the sun were arguing which of them was stronger. When a traveler came along wrapped in a warm cloak.')).toBe(ALL);
  });

  it('follows the words as they come, a word still being said counting once it has begun', () => {
    expect(readSoFar('')).toBe(0);
    expect(readSoFar('The North Wind-')).toBe(3);
    expect(readSoFar('The North Wind and the Sun were arguing which')).toBe(9);
    expect(readSoFar('The north wind and the sun were arguing which of them was stronger. When a trav')).toBe(16);
    expect(readSoFar('The north wind and the sun were arguing which of them was stronger when a traveler came along wrapped in a warm')).toBe(ALL - 1);
  });

  it('passes over a word dropped or misheard, within the slack, and still reaches the end', () => {
    expect(readSoFar('The north wind and the sun were arguing which of them was stronger. When a traveler came wrapped in warm cloak.')).toBe(ALL);
    expect(readSoFar('The north wind and the sun were arguing which one of them was stronger when a traveler came over wrapped up in a warm coat.')).toBe(ALL);
    expect(READ_SLACK).toBe(3);
    expect(READ_SLACK_RUN).toBe(2);
  });

  it('stops counting past the slack: four words missed, or three in a row', () => {
    expect(readSoFar('The north wind and the sun were arguing which of them was stronger, when someone walked by, wearing a coat.')).toBeLessThan(ALL);
    expect(readSoFar('The north wind and the moon kept fighting which of them was stronger when a traveler came along wrapped in a warm cloak.')).toBeLessThan(ALL);
    expect(readSoFar('The cold breeze from the sun were arguing')).toBe(1);
  });

  it('another text, or talk, never comes along it', () => {
    expect(readSoFar('The quick brown fox jumps over the lazy dog. And then it ran away into the woods before anyone could see where it went.')).toBe(1);
    expect(readSoFar('Hey, so what are we doing this weekend? Do you wanna go to the lake or stay in town?')).toBe(0);
  });

  it('half of it read stays at half', () => {
    expect(readSoFar('The north wind and the sun were arguing which of them was stronger.')).toBe(13);
  });
});
