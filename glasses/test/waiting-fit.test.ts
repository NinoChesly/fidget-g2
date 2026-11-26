// The answer to who is waiting, which a tap on a dark lens brings, fits the home card in the lens font: at its most words it
// takes two of the card's four rows, three when its words are long, and the sentence on what is due today still fits under it.
import { describe, expect, it } from 'vitest';
import { WAITING_WORDS } from '../../server/src/writer/prompts';
import { pretextMeasure, wordsShown } from '../src/renderer';

const ROW = 556;   // the width of the home card's words, in px

/** The rows a text takes in the home card's words: lines break only at spaces, as the lens shows them. */
function rows(text: string): number {
  let count = 0;
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line === '' ? word : `${line} ${word}`;
    if (line !== '' && pretextMeasure.width(next) > ROW) {
      count += 1;
      line = word;
    } else {
      line = next;
    }
  }
  return line === '' ? count : count + 1;
}

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

// Answers of the shape the writer is asked for, each of the most words it may have: as it answers the sample inbox, and one
// whose words are long.
const USUAL = [
  "Mia asks if you're on your way, and Anna asks if you're still on for 6 tonight. Jonas and Leo wrote too.",
  "Jonas wants to know what time game night starts on Sunday, and Leo asks what you're bringing. Mia and Anna wrote too.",
];
const WORDY = "Sophia wants to confirm which platform her train arrives tomorrow, and Jonas asks whether Leo's game night is happening. Anna wrote too.";
// The home card's last sentence at its longest: a promise of ten words, and more of them due.
const DUE = 'Due today: Send Sophia the photos from the lake by this evening, and 2 more.';

describe('the answer to who is waiting, on the home card', () => {
  it('is measured at its most words', () => {
    for (const text of [...USUAL, WORDY]) expect(words(text), text).toBe(WAITING_WORDS);
  });

  it('takes two rows of the lens font, about 62 characters each', () => {
    for (const text of USUAL) expect(rows(text), text).toBe(2);
    expect(Math.round(ROW / (pretextMeasure.width(USUAL.join(' ')) / USUAL.join(' ').length))).toBeGreaterThanOrEqual(60);
  });

  it('takes three when its words are long', () => {
    expect(rows(WORDY)).toBe(3);
  });

  it('leaves room for the sentence on what is due today within the card\'s four rows', () => {
    for (const text of [...USUAL, WORDY]) {
      const whole = `${text} ${DUE}`;
      expect(rows(whole), text).toBeLessThanOrEqual(4);
      expect(wordsShown(pretextMeasure, whole), text).toBe(whole.length);
    }
  });
});
