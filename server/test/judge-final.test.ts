import { describe, expect, it } from 'vitest';
import type { InboxMessage } from '../src/inbox/types';
import { judgeQuestions, scanQuestions } from '../src/jev/questions';

const JONAS = 'Jonas Berg';
const message = (id: string, text: string, mine = false): InboxMessage => ({ id, mine, from: mine ? 'You' : JONAS, text, at: '2026-11-24T15:10:00Z' });

describe('the scan of one chat', () => {
  it('counts, for a question about what someone said, what they said or asked about it, a question of theirs included', () => {
    const qs = scanQuestions([message('a', 'Is Leo still doing game night on Sunday? What time?'), message('b', 'See you there', true)], JONAS, 'UTC');
    for (const q of Object.values(qs)) {
      expect(q.type).toBe('noul');
      expect(q.criteria?.true).toBe(
        'This message answers the question, or holds the fact it asks for. When the question asks what someone said, wrote or asked about something, rather than for one fact such as a time, a place or a number, it is also what they said, wrote or asked about it, a question of theirs included.',
      );
      expect(q.criteria?.false).toBe('This message does not answer the question.');
    }
  });
});

describe('what a question is about', () => {
  it('reads what someone wants or is asking for now as what is new with them, not as one fact', () => {
    const about = judgeQuestions([]).about;
    expect(about.type).toBe('choice');
    const criteria = about.criteria as Record<string, string>;
    expect(criteria.summary).toBe('The viewer asks what is new with one person, what that person wants or is asking for now, whether they replied, wrote back or answered at all, the latest from them, to be caught up on them, or for a summary of what that person wrote.');
    expect(criteria.fact).not.toContain('wants');
  });
});
