// A day an answer names, checked as it is rightly said on the day its line was said. A weekday's name stands for itself on any
// day; on that very day and on the day before it, people say other words for it ("today", "tonight"; "tomorrow"), and so does
// Fidget. The sample inbox's plans are written with weekdays' names, so on a Saturday "Tomorrow at six" is the right answer
// for Sunday at six, and the bench takes it.

import type { Holds } from './scenes.ts';

const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const TODAY = ['today', 'tonight', 'this morning', 'this afternoon', 'this evening'];

/** The weekday of an instant in a zone: 0 for Monday to 6 for Sunday, and -1 for a zone that cannot be read. */
function weekdayIn(ms: number, zone: string): number {
  try {
    return WEEKDAYS.indexOf(new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long' }).format(ms).toLowerCase());
  } catch {
    return -1;
  }
}

/**
 * The words that rightly name an expected word's day at `said` in the zone: the word itself, and for a weekday's name that is
 * that day there, or the day after it, the words people say for it. Any other word stands for itself alone.
 */
export function dayWords(word: string, said: number, zone: string): string[] {
  const day = WEEKDAYS.indexOf(word.toLowerCase());
  const today = day < 0 ? -1 : weekdayIn(said, zone);
  if (day < 0 || today < 0) return [word];
  if (day === today) return [word, ...TODAY];
  return day === (today + 1) % 7 ? [word, 'tomorrow'] : [word];
}

/** What a line must hold, each weekday's name widened to the words that rightly say it on the day the line was said. */
export function onTheDay(holds: Holds, said: number, zone: string): Holds {
  return holds.map((group) => [...new Set(group.flatMap((word) => dayWords(word, said, zone)))]);
}
