// The answer to who is waiting, which a tap on a dark lens brings, fits the home card in the lens font: held to its characters it
// takes at most two of the card's four rows, so a sentence on what is due today of two rows still fits under it.
import { describe, expect, it } from 'vitest';
import { SAMPLE_CHATS } from '../../server/src/inbox/sample-data';
import { WAITING_CHARS, WAITING_WORDS } from '../../server/src/writer/prompts';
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
const shownWhole = (text: string) => wordsShown(pretextMeasure, text) === text.length;

// Answers of the shape the writer is asked for, within its characters: as it answers the sample inbox.
const USUAL = [
  "Mia asks if you're on your way, and Anna asks if you're still on for 6 tonight. Jonas and Leo wrote too.",
  "Mia, in the yellow coat, asks if you're on your way, and Anna asks if you're still on for 6 tonight.",
];
// One of 22 words whose words are long, and what the server keeps of it: its last comma within the characters, as a full stop.
const WORDY = "Sophia wants to confirm which platform her train arrives tomorrow, and Jonas asks whether Leo's game night is happening. Anna wrote too.";
const WORDY_KEPT = 'Sophia wants to confirm which platform her train arrives tomorrow.';
// The home card's last sentence, of two rows: a promise of nine long words and more of them due; and shorter ones.
const DUE = [
  'Due today: Send Jonas the restaurant reservation confirmation before tomorrow afternoon, and 2 more.',
  'Due today: Send Sophia the photos from the lake by this evening, and 2 more.',
  'Due today: They send you the address.',
];

describe('the answer to who is waiting, on the home card', () => {
  it('takes at most two rows of the lens font whenever its words are within its characters', () => {
    // every run of whole words of the sample inbox's messages within the characters
    const all = SAMPLE_CHATS.flatMap((c) => c.lines.flatMap((l) => ('plan' in l ? l.plan.map((p) => p[1][2]) : [l[2]])))
      .join(' ').split(/\s+/).filter(Boolean);
    let runs = 0;
    for (let i = 0; i < all.length; i++) {
      let run = '';
      for (let j = i; j < all.length && `${run} ${all[j]}`.trim().length <= WAITING_CHARS; j++) run = `${run} ${all[j]}`.trim();
      expect(rows(run), run).toBeLessThanOrEqual(2);
      runs += 1;
    }
    expect(runs).toBeGreaterThan(200);
    for (const text of USUAL) {
      expect(text.length, text).toBeLessThanOrEqual(WAITING_CHARS);
      expect(rows(text), text).toBe(2);
    }
  });

  it('would take three rows at 22 long words, and push a due sentence of two rows past the card', () => {
    expect(words(WORDY)).toBe(WAITING_WORDS);
    expect(WORDY.length).toBeGreaterThan(WAITING_CHARS);
    expect(rows(WORDY)).toBe(3);
    expect(rows(DUE[0])).toBe(2);
    expect(shownWhole(`${WORDY} ${DUE[0]}`)).toBe(false);
  });

  it('leaves room for the sentence on what is due today within the card\'s four rows', () => {
    expect(WORDY_KEPT.length).toBeLessThanOrEqual(WAITING_CHARS);
    for (const text of [...USUAL, WORDY_KEPT]) {
      for (const due of DUE) {
        const whole = `${text} ${due}`;
        expect(rows(whole), whole).toBeLessThanOrEqual(4);
        expect(shownWhole(whole), whole).toBe(true);
      }
    }
  });
});
