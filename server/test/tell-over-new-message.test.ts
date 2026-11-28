// A message to the writer of the new message on the lens, said while its card is up and read by the judge as a message to write
// (not as the answer to that message): the draft still answers the message on the lens, and goes to whom it went before.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Turn, type Around, type TurnDeps, type TurnStart } from '../src/engine/turn';
import type { InboxMessage, InboxPerson } from '../src/inbox/types';
import { NAMES, NOW, ZONE, recorder, recordingInbox, samplePerson, scriptedJev, scriptedWriter, type JevScript, type WriteScript } from './fakes';

const OWN = 'On my way, see you in ten!';
const OLDER = 'Are you on your way?';          // number 10 in Mia's chat, her newest before she wrote back
const BACK = 'Okay, see you soon!';            // what she wrote back, on the lens
/** The writer's first line, which the lens never sees, naming only her older message as what the draft answers. */
const OLDER_NAMED: WriteScript = { words: [OWN], steps: [{ head: ['answers', '10'] }] };

function rig(judge: JevScript['judge'], writes: WriteScript[] = [OLDER_NAMED]) {
  const { events, emit } = recorder();
  const writer = scriptedWriter(writes);
  let n = 0;
  const deps: TurnDeps = { inbox: recordingInbox(() => NOW, {}), jev: scriptedJev({ judge }), writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => `d${++n}` };
  return { deps, events, writer };
}

/** Her message as the session knows it whole: newer than everything the chat's read holds. */
const wroteBack = (person: InboxPerson): InboxMessage => ({ id: 'sample_in_1', mine: false, from: person.name, text: BACK, at: new Date(NOW.getTime() - 4_000).toISOString() });
const cardUp = (person: InboxPerson): (() => Around) => () => ({
  talk: [], shows: 'incoming', spokeAgoMs: 1_000, hushed: false, busy: false, before: null,
  incoming: { person, text: BACK, message: wroteBack(person) },
});
const start = (over: Partial<TurnStart>): TurnStart => ({ held: false, lens: null, ...over });
const of = <T extends ServerEvent['t']>(events: ServerEvent[], t: T) => events.flatMap((e) => (e.t === t ? [e as Extract<ServerEvent, { t: T }>] : []));

describe('a line read as a message to write, said over the new message of the person it goes to', () => {
  // The judge is sure the line asks for a message and reads it as no answer to the message on the lens.
  const TELL = { for_fidget: 0.93, verb: 'tell' as const, person: 'none', replies: 0.3 };

  it('overheard: the draft answers the message on the lens, not the older one its writer named, and its writer is told which', async () => {
    const mia = await samplePerson('s_mia');
    const { deps, events, writer } = rig(TELL);
    const end = await new Turn(deps, start({ lens: mia, around: cardUp(mia) })).final(OWN);
    expect(end).toMatchObject({ kind: 'draft', person: { chat: 's_mia' }, text: OWN });
    const job = writer.jobs[0];
    expect(job).toMatchObject({ kind: 'tell', to: 'Mia Korhonen', answering: 11 });
    expect(job.kind === 'tell' && job.chat.at(-1)?.text).toBe(BACK);
    expect(of(events, 'replying')).toEqual([expect.objectContaining({ person: expect.objectContaining({ chat: 's_mia' }), message: expect.objectContaining({ text: BACK }) })]);
    expect(of(events, 'draft')).toEqual([expect.objectContaining({ text: OWN, person: expect.objectContaining({ chat: 's_mia' }), answers: expect.objectContaining({ text: BACK }) })]);
    // the older one its writer named comes after it, as when the judge reads the line as her answer
    expect(of(events, 'draft')[0].more).toEqual([expect.objectContaining({ text: OLDER })]);
  });

  it('typed or held: the same', async () => {
    const mia = await samplePerson('s_mia');
    const { deps, events, writer } = rig(TELL);
    await new Turn(deps, start({ held: true, lens: mia, around: cardUp(mia) })).final(OWN);
    expect(writer.jobs[0]).toMatchObject({ kind: 'tell', to: 'Mia Korhonen', answering: 11 });
    expect(of(events, 'draft')).toEqual([expect.objectContaining({ text: OWN, answers: expect.objectContaining({ text: BACK }) })]);
  });

  it('a writer that names her new message itself answers it alone', async () => {
    const mia = await samplePerson('s_mia');
    const { deps, events } = rig(TELL, [{ words: [OWN], steps: [{ head: ['answers', '11'] }] }]);
    await new Turn(deps, start({ lens: mia, around: cardUp(mia) })).final(OWN);
    const [draft] = of(events, 'draft');
    expect(draft).toMatchObject({ answers: { text: BACK } });
    expect(draft).not.toHaveProperty('more');
  });

  it('with her name in it, it still goes to her and answers the message on the lens', async () => {
    const mia = await samplePerson('s_mia');
    const { deps, events } = rig({ for_fidget: 0.97, verb: 'tell', person: 's_mia', replies: 0.2 });
    await new Turn(deps, start({ lens: mia, around: cardUp(mia) })).final("Tell Mia I'm on my way, see you in ten.");
    expect(of(events, 'draft')).toEqual([expect.objectContaining({ person: expect.objectContaining({ chat: 's_mia' }), answers: expect.objectContaining({ text: BACK }) })]);
  });
});

describe('whom a message said over a new message goes to is as it was', () => {
  it('a message to someone else goes to them, is told nothing of the message on the lens, and answers none of it', async () => {
    const mia = await samplePerson('s_mia');
    const { deps, events, writer } = rig({ for_fidget: 0.97, verb: 'tell', person: 's_anna', replies: 0.2 }, [{ words: ["I'm on my way."] }]);
    const end = await new Turn(deps, start({ lens: mia, around: cardUp(mia) })).final("Tell Anna I'm on my way.");
    expect(end).toMatchObject({ kind: 'draft', person: { chat: 's_anna' } });
    expect(writer.jobs[0]).toMatchObject({ kind: 'tell', to: 'Anna Virtanen' });
    expect(writer.jobs[0]).not.toHaveProperty('answering');
    const job = writer.jobs[0];
    expect(job.kind === 'tell' && job.chat.some((m) => m.text === BACK)).toBe(false);
    expect(of(events, 'draft')[0]).not.toHaveProperty('answers');
  });

  it('with no new message on the lens, a message to the person on it answers what its writer names, as before', async () => {
    const mia = await samplePerson('s_mia');
    const { deps, events, writer } = rig({ for_fidget: 0.93, verb: 'tell', person: 'none' });
    const none = (): Around => ({ talk: [], shows: 'nothing', spokeAgoMs: 1_000, hushed: false, busy: false, before: null, incoming: null });
    await new Turn(deps, start({ lens: mia, around: none })).final(OWN);
    expect(writer.jobs[0]).not.toHaveProperty('answering');
    const [draft] = of(events, 'draft');
    expect(draft).toMatchObject({ person: { chat: 's_mia' }, answers: { text: OLDER } });
    expect(draft).not.toHaveProperty('more');
  });
});
