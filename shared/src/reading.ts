// The text the wearer reads out loud so Fidget learns his voice, and how far a reading has come along it.
// The session's speech to text hears the reading; what it heard is followed word by word along the text, in order, with a
// little slack for a word misheard, dropped or added. Only the count of the text's words read so far goes back to the phone.

/** The text he reads: about eight seconds out loud. */
export const READ_TEXT = 'The north wind and the sun were arguing which of them was stronger, when a traveller came along, wrapped in a warm cloak.';

/** A text's words as they are compared: lower case, letters, digits and apostrophes only. */
export function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .split(/[^a-z0-9']+/)
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter((w) => w !== '');
}

/** The text's own words, as compared. */
export const READ_WORDS = wordsOf(READ_TEXT);

// The slack, measured on readings of the text by four voices through the session's own speech to text (scribe_v2_realtime,
// VAD at 0.3 s): a clean reading misses no word, one with two words left out misses two, and one read loosely ("which one of
// them", "came over", "wrapped up", "coat") misses two with its last word, never two in a row. Another text that begins with
// "The" met five of its words through the small ones ("the", "and") until no more than two in a row could be missed. So a
// reading may miss three of the text's words in all, two at most in a row, and no more.
export const READ_SLACK = 3;
export const READ_SLACK_RUN = 2;
// How far ahead in what was heard a word of the text is looked for: past one or two words heard that the text does not have.
const LOOK = 3;

/** One word heard for one word of the text: the same, the same but for one letter (traveler, traveller), or the start of it as it is still being said. */
function near(text: string, heard: string): boolean {
  if (text === heard) return true;
  if (heard.length >= 3 && text.startsWith(heard)) return true;
  if (text.length < 4 || heard.length < 4 || Math.abs(text.length - heard.length) > 1) return false;
  return edits(text, heard) <= 1;
}

/** The fewest single-letter edits from one word to the other, up to 2. */
function edits(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
    if (Math.min(...row) > 2) return 3;
  }
  return row[b.length];
}

/**
 * How many of the text's words a reading has read, from its start: up to and with the last word of the text it met in
 * order. A word of the text not heard (dropped, or misheard as another) counts against the slack; once more than READ_SLACK
 * are missed, or more than READ_SLACK_RUN in a row, nothing after counts. The text's last word, heard as another word at the very end, counts as read too: the
 * reading reached the end. The reading is whole when this is the text's length.
 */
export function readSoFar(heard: string, text: readonly string[] = READ_WORDS): number {
  const said = wordsOf(heard);
  let i = 0;          // the next word of the text
  let j = 0;          // the next word heard
  let missed = 0;
  let run = 0;        // words of the text missed in a row
  let reached = 0;
  while (i < text.length && j < said.length) {
    if (near(text[i], said[j])) {
      i++;
      j++;
      run = 0;
      reached = i;
      continue;
    }
    // A word heard that the text does not have, before the word it does: it is passed over.
    const ahead = said.slice(j + 1, j + 1 + LOOK).findIndex((w) => near(text[i], w));
    if (ahead >= 0) {
      j += ahead + 1;
      continue;
    }
    // The text's word was not said, or was heard as another word: it is missed.
    missed++;
    run++;
    if (missed > READ_SLACK || run > READ_SLACK_RUN) break;
    const dropped = i + 1 < text.length && near(text[i + 1], said[j]);
    i++;
    if (!dropped) j++;
    // The last word heard as another word, at the very end of the reading: the end is reached.
    if (i === text.length) reached = i;
  }
  return reached;
}
