// The bench, for a draft that comes back to the lens once the card of the line that put it away has had its time.
import { describe, expect, it } from 'vitest';
import type { Person, ServerEvent } from '@fidget/shared';
import { readOutcomes } from '../conversation.ts';

const leo: Person = { name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 };
const DRAFT: ServerEvent = { t: 'draft', id: 'd1', person: leo, text: 'I can lend you the drill.' };

describe('a draft that comes back', () => {
  it('is no outcome of the line said last, and a send after it is a send of the draft that waited', () => {
    const says = ['Tell Leo I can lend him the drill.', "Wait, don't send it yet."];
    const sent = [0, 6_000];
    const log = [
      { at: 900, e: { t: 'catch', kind: 'tell' } as ServerEvent },
      { at: 901, e: { t: 'person', person: leo } as ServerEvent },
      { at: 902, e: DRAFT },
      { at: 6_800, e: { t: 'catch', kind: 'ask' } as ServerEvent },
      { at: 7_900, e: { t: 'notfound', person: leo } as ServerEvent },
      { at: 11_900, e: { ...DRAFT, age: 11_000 } as ServerEvent },
      { at: 13_000, e: { t: 'sendit', id: 'd1' } as ServerEvent },
    ];
    const { outcomes } = readOutcomes(says, sent, log);
    expect(outcomes.filter((o) => o.line === 1).map((o) => o.end)).toEqual(['notfound', 'sendit']);
    expect(outcomes.filter((o) => o.end === 'draft').map((o) => o.line)).toEqual([0]);
    expect(outcomes.find((o) => o.end === 'sendit')).toMatchObject({ waited: true });
  });
});
