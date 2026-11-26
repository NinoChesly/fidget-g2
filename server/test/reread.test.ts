// A question about one chat whose writer finds no answer in the scan's hits is read once more beside the best messages under the
// bar. That second reading answers only from a message about the thing asked, and says Not found otherwise: read again with more
// around them, the hits were answered from in place of the thing asked ("How many people did Sophia book for?" from what her
// tickets cost).
import { describe, expect, it } from 'vitest';
import { Turn, type TurnDeps } from '../src/engine/turn';
import { createWriter } from '../src/writer/claude';
import { systemFor, userFor, type WriteJob } from '../src/writer/prompts';
import { claudeStreams, wrote } from './fake-stream';
import { NAMES, NOW, ZONE, recorder, recordingInbox, scriptedJev, scriptedWriter, type JevScript, type WriteScript } from './fakes';

const REREAD = 'These messages were read for this question once already, and no answer was found in those that match it best: the ones that only come near it are here too. '
  + 'Answer only when a message is about the very thing the question asks and gives what is asked. '
  + 'Never work an answer out from a message about something else, such as its price, its count or its time. '
  + 'Otherwise reply exactly: Not found.';

const TICKETS = 'Tickets were 38 euros each so you owe me 76';
const PAY = "Thanks! I'll pay you back this week";
const ORDERED = 'Ordered one just now';
const DINNER = "Dinner on Friday is at the little Thai place by the market, I booked a table for eight o'clock";
const BOATHOUSE = 'The venue is the old boathouse on Rantatie, doors at seven';
const ASKED = { for_fidget: 0.98, verb: 'ask', person: 's_sophia' } as const;

const ASK: Extract<WriteJob, { kind: 'ask' }> = {
  kind: 'ask', question: 'How many people did Sophia book for?', who: 'Sophia Lind', network: 'telegram', now: '2026-11-26T13:00:00Z',
  messages: [
    { from: 'Sophia Lind', text: 'I got us into the gig on the 12th', at: '2026-11-20T09:00:00Z', mine: false },
    { from: 'Sophia Lind', text: TICKETS, at: '2026-11-20T09:02:00Z', mine: false },
  ],
};

function rig(script: JevScript, writes: WriteScript[]) {
  const { events, emit } = recorder();
  const writer = scriptedWriter(writes);
  const deps: TurnDeps = { inbox: recordingInbox(() => NOW), jev: scriptedJev(script), writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => 'd1' };
  return { deps, events, writer };
}

const texts = (job: WriteJob | undefined) => (job?.kind === 'ask' ? job.messages.map((m) => m.text) : []);

describe('the second reading of a question about one chat: what its writer is told', () => {
  it('answers only from a message about the very thing asked, works nothing out from another, and says Not found otherwise', () => {
    const u = userFor({ ...ASK, reread: true }, 'Europe/Helsinki');
    expect(u).toContain(`It is now Thursday 26 November 2026, 15:00 (Europe/Helsinki).\n${REREAD}\n\nMessages from the chat with «Sophia Lind» on telegram, oldest first, numbered:`);
  });

  it('is told none of it on the first reading', () => {
    const u = userFor(ASK, 'Europe/Helsinki');
    for (const part of ['read for this question once already', 'the very thing the question asks', 'work an answer out']) expect(u).not.toContain(part);
    expect(systemFor('ask')).not.toContain('read for this question once already');
  });

  it('comes after the line on several chats, when the question is answered from more than one', () => {
    const more = [{ who: 'Sofia Marin', network: 'telegram', messages: [{ from: 'Sofia Marin', text: 'The report deadline is the 15th', at: '2026-11-12T12:00:00Z', mine: false }] }];
    const u = userFor({ ...ASK, more, reread: true }, 'UTC');
    expect(u.indexOf('These messages come from more than one chat.')).toBeGreaterThan(0);
    expect(u.indexOf(REREAD)).toBeGreaterThan(u.indexOf('These messages come from more than one chat.'));
    expect(u.indexOf(REREAD)).toBeLessThan(u.indexOf('Messages from the chat with «Sophia Lind»'));
  });

  it('keeps the rules of any answer about one chat, and its Not found is still read as nothing found', async () => {
    const client = claudeStreams([wrote('from: none\nNot found.')]);
    const seen: string[] = [];
    expect(await createWriter({ client, zone: 'UTC', hedgeMs: 0 }).write({ ...ASK, reread: true }, (w) => seen.push(w))).toEqual({ ok: false, why: 'notfound' });
    expect(seen).toEqual([]);
    expect(client.calls[0].system).toBe(systemFor('ask'));
    expect(String((client.calls[0].messages as { content: string }[])[0].content)).toContain(REREAD);
  });

  it('holds no em dash, and names neither the model nor its maker', () => {
    expect(REREAD).not.toMatch(/\u2014|Claude|Anthropic|\bAI\b/);
  });
});

describe('the second reading of a question about one chat: the turn', () => {
  // As the judge scanned her chat for it: her tickets message and the wearer's answer at the bar, one more just under it.
  const BOOKED = { judge: ASKED, scan: { [TICKETS]: 0.79, [PAY]: 0.57, [ORDERED]: 0.51 } };

  it('marks only the second reading, which holds the messages under the bar beside the hits', async () => {
    const { deps, events, writer } = rig(BOOKED, [{ result: { ok: false, why: 'notfound' } }, { result: { ok: false, why: 'notfound' } }]);
    expect(await new Turn(deps, { held: true, lens: null }).final('How many people did Sophia book for?')).toEqual({ kind: 'nothing' });
    expect(writer.jobs).toHaveLength(2);
    expect(writer.jobs[0]).not.toHaveProperty('reread');
    expect(texts(writer.jobs[0])).toEqual(['I got us into the gig on the 12th', TICKETS, PAY]);
    expect(writer.jobs[1]).toMatchObject({ kind: 'ask', question: 'How many people did Sophia book for?', reread: true });
    expect(texts(writer.jobs[1])).toEqual(['Ha, get the small ones', ORDERED, 'I got us into the gig on the 12th', TICKETS, PAY]);
    expect(userFor(writer.jobs[1], ZONE)).toContain(REREAD);
    expect(userFor(writer.jobs[0], ZONE)).not.toContain('read for this question once already');
    expect(events.at(-1)).toMatchObject({ t: 'notfound', person: { chat: 's_sophia' } });
    expect(events.filter((e) => e.t === 'answer' || e.t === 'words')).toEqual([]);
  });

  it('still answers from a message under the bar that is about the thing asked', async () => {
    const { deps, events, writer } = rig({ judge: ASKED, scan: { [BOATHOUSE]: 0.62, [DINNER]: 0.45 } }, [
      { result: { ok: false, why: 'notfound' } },
      { words: ['Friday at eight, at the little Thai place by the market.'], steps: [{ head: ['from', '2'] }] },
    ]);
    await new Turn(deps, { held: true, lens: null }).final('What time did Sophia say dinner was?');
    expect(writer.jobs.map((j) => j.kind === 'ask' && j.reread === true)).toEqual([false, true]);
    expect(events.at(-1)).toMatchObject({ t: 'answer', text: 'Friday at eight, at the little Thai place by the market.', source: { text: DINNER } });
  });

  it('a question answered from the hits is read once, and never marked', async () => {
    const { deps, writer } = rig({ judge: ASKED, scan: { [TICKETS]: 0.9, [ORDERED]: 0.4 } }, [{ words: ['76 euros, for two tickets at 38 each.'], steps: [{ head: ['from', '2'] }] }]);
    await new Turn(deps, { held: true, lens: null }).final('How much do I owe Sophia for the tickets?');
    expect(writer.jobs).toHaveLength(1);
    expect(writer.jobs[0]).not.toHaveProperty('reread');
  });
});
