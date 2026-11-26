// A line spoken to him that names someone the inbox has is a question about their messages when the judge reads it as a request
// about messages and not as something he can answer from what he knows, whatever else it was less sure of. Namesakes the judge
// splits between count together, in the rule and in the pick.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Turn, type TurnDeps, type TurnStart } from '../src/engine/turn';
import { decide, type Act, type Signals } from '../src/engine/world';
import type { Jev } from '../src/jev/client';
import { NAMES, NOW, ZONE, recorder, recordingInbox, scriptedJev, scriptedWriter, type JevScript, type WriteScript } from './fakes';

/** A choice answer as the judge gives it: its likeliest option, and the probability of every option. */
function split(probabilities: Record<string, number>) {
  const [choice, p] = Object.entries(probabilities).sort((a, b) => b[1] - a[1])[0];
  return { choice, confidence: p, probabilities };
}

/** The judge's answers to one line: its yes or no readings, and its three choices with every option's probability. */
interface Read { for_fidget: number; answerable: number; pledge?: number; verb: Record<string, number>; about: Record<string, number>; person: Record<string, number> }

const TRAIN = "When does Sophia's train get in?";
const TRAIN_MESSAGE = 'My train gets in tomorrow at 16:42, platform 3';
// The judge's answers to the typed train question in two plays through a server on 26 November 2026, as it gave them.
const PLAY_SURE: Read = {
  for_fidget: 0.91, answerable: 0.03, pledge: 0.01,
  verb: { ask: 0.61, tell: 0.08, scratch: 0, off_record: 0, none: 0.31 }, about: { fact: 0.6, summary: 0, inbox: 0, world: 0.4, promises: 0 },
  person: { s_sophia: 0.74, s_sofia: 0.06, none: 0.2 },
};
const PLAY_SPLIT: Read = {
  for_fidget: 0.88, answerable: 0.03, pledge: 0.01,
  verb: { ask: 0.55, tell: 0.1, scratch: 0, off_record: 0, none: 0.35 }, about: { fact: 0.6, summary: 0, inbox: 0, world: 0.4, promises: 0 },
  person: { s_sophia: 0.58, s_sofia: 0.09, none: 0.33 },
};
// Two earlier plays that ended at the world writer logged only for_fidget (0.72 and 0.73) and answerable (0.03 and 0.04). With those
// scores, the two readings that reach the world writer: nothing the judge is sure of but that the line is for him, with the pick
// under its bar even together; and the line read as about the world at its bar.
const PLAY_UNSURE: Read = {
  for_fidget: 0.72, answerable: 0.03,
  verb: { ask: 0.5, tell: 0.08, scratch: 0, off_record: 0, none: 0.42 }, about: { fact: 0.55, summary: 0, inbox: 0, world: 0.45, promises: 0 },
  person: { s_sophia: 0.45, s_sofia: 0.07, none: 0.48 },
};
const PLAY_WORLD: Read = { ...PLAY_UNSURE, for_fidget: 0.73, answerable: 0.04, about: { fact: 0.35, summary: 0, inbox: 0, world: 0.65, promises: 0 } };

function answersOf(r: Read): Record<string, unknown> {
  return {
    for_fidget: { noul: r.for_fidget }, named: { noul: 0.02 }, answerable: { noul: r.answerable }, pledge: { noul: r.pledge ?? 0.01 }, open_reply: { noul: 0.01 },
    verb: split(r.verb), about: split(r.about), person: split(r.person),
  };
}

/** A typed line that names someone the inbox has, with a dark lens and nothing going on. */
function typed(r: Read, over: Partial<Signals> = {}): Signals {
  return {
    answers: answersOf(r), voice: 'self', held: true, nameAlone: false, saysName: false, person: true, stranger: false, shows: 'nothing', spokeAgoMs: null,
    hushed: false, busy: false, follow: null, incoming: false, drafting: false, ...over,
  };
}

const THEIRS: Act = { act: 'messages', about: 'fact', quiet: false, overheard: false };
const HIS: Act = { act: 'world', quiet: false };

// ---- a turn on the sample inbox ----

type RigOptions = JevScript & { writes?: WriteScript[]; read?: Read };

/** A turn's deps whose judge answers the main call's three choices as `read` gives them, and everything else from the script. */
function rig(opts: RigOptions) {
  const { events, emit } = recorder();
  const scripted = scriptedJev(opts);
  const read = opts.read;
  const jev: Jev = read === undefined ? scripted : {
    async ask(state, questions, t) {
      const out = await scripted.ask(state, questions, t);
      if (!('verb' in questions)) return out;
      // Only the people the question offers have a probability.
      const offered = (questions.person as { criteria: Record<string, string> }).criteria;
      const person = Object.fromEntries(Object.entries(read.person).filter(([key]) => key in offered));
      return { ...out, answers: { ...out.answers, ...answersOf(read), person: split(person) } };
    },
  };
  const writer = scriptedWriter(opts.writes ?? {});
  const inbox = recordingInbox(() => NOW);
  let n = 0;
  const deps: TurnDeps = { inbox, jev, writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => `d${++n}` };
  return { deps, events, writer, calls: scripted.calls, inbox };
}

const start = (over: Partial<TurnStart> = {}): TurnStart => ({ held: true, lens: null, ...over });
const drafts = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'draft' ? [e] : []));
const persons = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'person' ? [e.person.chat] : []));
/** The chats the judge scanned for a question, in order. */
const scanned = (r: ReturnType<typeof rig>) => r.inbox.reads.filter((x) => x.limit === 100 && x.before === undefined).map((x) => x.chat);
const ANSWER: WriteScript = { words: ['Tomorrow at 16:42, platform 3.'], steps: [{ head: ['from', '2'] }] };

describe('typed "When does Sophia\'s train get in?", on the judge\'s recorded answers', () => {
  it('is a question about her messages in every play: sure of her, split with her namesake, sure of nothing but that it is for him, or read as about the world', () => {
    for (const play of [PLAY_SURE, PLAY_SPLIT, PLAY_UNSURE, PLAY_WORLD]) expect(decide(typed(play)), JSON.stringify(play.person)).toEqual(THEIRS);
  });

  it('by his name it is the same, and heard with no name it is one only once the judge counts her and her namesake together', () => {
    const named = (r: Read) => ({ ...typed(r, { held: false, saysName: true }), answers: { ...answersOf(r), named: { noul: 0.95 } } });
    for (const play of [PLAY_SPLIT, PLAY_UNSURE, PLAY_WORLD]) expect(decide(named(play))).toEqual(THEIRS);
    // Overheard, nothing is taken for a question on the inbox's match alone: the judge must read someone offered at its bar.
    expect(decide(typed(PLAY_SPLIT, { held: false }))).toEqual({ act: 'messages', about: 'fact', quiet: false, overheard: true });
    expect(decide(typed(PLAY_UNSURE, { held: false }))).toEqual({ act: 'dark' });
    expect(decide(typed(PLAY_WORLD, { held: false }))).toEqual({ act: 'dark' });
  });

  it('a turn on the split play reads her chat and answers from her train message: the world writer is never asked', async () => {
    const r = rig({ read: PLAY_SPLIT, scan: { [TRAIN_MESSAGE]: 0.95 }, writes: [ANSWER] });
    const end = await new Turn(r.deps, start()).final(TRAIN);
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['ask']);
    expect(r.writer.jobs[0]).toMatchObject({ who: 'Sophia Lind', question: TRAIN });
    expect(end).toMatchObject({ kind: 'answer', person: { chat: 's_sophia' } });
    expect(r.events.at(-1)).toMatchObject({ t: 'answer', text: 'Tomorrow at 16:42, platform 3.', person: { chat: 's_sophia', others: 1 }, source: { text: TRAIN_MESSAGE } });
    // The likelier of the two namesakes is the pick: her chat alone is scanned.
    expect(scanned(r)).toEqual(['s_sophia']);
  });

  it('a turn on the plays that reached the world writer: both namesakes\' chats are scanned, and the answer comes from hers', async () => {
    for (const read of [PLAY_UNSURE, PLAY_WORLD]) {
      const r = rig({ read, scan: { [TRAIN_MESSAGE]: 0.95 }, writes: [ANSWER] });
      await new Turn(r.deps, start()).final(TRAIN);
      expect(r.writer.jobs.map((j) => j.kind)).toEqual(['ask']);
      expect(scanned(r).sort()).toEqual(['s_sofia', 's_sophia']);
      expect(r.events.at(-1)).toMatchObject({ t: 'answer', person: { chat: 's_sophia' }, source: { text: TRAIN_MESSAGE } });
    }
  });
});

describe('what the rule leaves to him', () => {
  it('a question he can answer stays his, though the inbox has the name: "When was Sophia Loren born?"', async () => {
    const loren: Read = { ...PLAY_UNSURE, for_fidget: 0.3, answerable: 0.95, person: { s_sophia: 0.04, s_sofia: 0.02, none: 0.94 } };
    expect(decide(typed(loren))).toEqual(HIS);
    expect(decide(typed({ ...loren, for_fidget: 0.8 }))).toEqual(HIS);
    const r = rig({ read: loren, writes: [{ words: ['In 1934.'] }] });
    await new Turn(r.deps, start()).final('When was Sophia Loren born?');
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['chat']);
  });

  it('a line the judge does not read as a request about messages stays his, though a word of it sounds like a name the inbox has', async () => {
    // "line" is one letter from Lind, so the inbox matches Sophia Lind; the judge reads nobody, and nothing about messages.
    const queue: Read = {
      for_fidget: 0.08, answerable: 0.12,
      verb: { ask: 0.2, tell: 0.02, scratch: 0, off_record: 0, none: 0.78 }, about: { fact: 0.1, summary: 0, inbox: 0, world: 0.9, promises: 0 },
      person: { s_sophia: 0.03, none: 0.97 },
    };
    expect(decide(typed(queue))).toEqual(HIS);
    expect(decide(typed({ ...queue, about: { fact: 0.55, summary: 0, inbox: 0, world: 0.45, promises: 0 } }))).toEqual(HIS);
    const r = rig({ read: queue, writes: [{ words: ['I cannot see the queue from here.'] }] });
    await new Turn(r.deps, start()).final('Is the line long at the bakery?');
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['chat']);
    expect(persons(r.events)).toEqual([]);
  });

  it('a line that names nobody the inbox has stays his, whatever the judge reads', () => {
    expect(decide(typed(PLAY_UNSURE, { person: false }))).toEqual(HIS);
    expect(decide(typed(PLAY_WORLD, { person: false }))).toEqual(HIS);
  });

  it('beside a new message on the lens, a held question about someone is still answered, and a remark that fits nothing is still left alone', () => {
    const up = { shows: 'incoming' as const, incoming: true };
    expect(decide(typed(PLAY_UNSURE, up))).toEqual(THEIRS);
    expect(decide(typed(PLAY_WORLD, up))).toEqual(THEIRS);
    // Not read as a request about messages, with no verb and nothing he can answer: most likely meant for the message's writer.
    expect(decide(typed({ ...PLAY_UNSURE, for_fidget: 0.2 }, up))).toEqual({ act: 'dark' });
  });

  it('a message to write, a promise and a follow-up still come first', () => {
    const tell = { ...PLAY_WORLD, verb: { ask: 0.05, tell: 0.9, scratch: 0, off_record: 0, none: 0.05 } };
    expect(decide(typed(tell))).toEqual({ act: 'tell', overheard: false });
    expect(decide(typed({ ...PLAY_WORLD, pledge: 0.9 }))).toEqual({ act: 'pledge', quiet: false });
    const after = typed(PLAY_WORLD, { follow: 'card' });
    after.answers.follows = { noul: 0.8 };
    expect(decide(after)).toEqual({ act: 'follow', quiet: false, overheard: false });
  });
});

describe('namesakes never cancel each other out', () => {
  const TELL = { for_fidget: 0.97, verb: 'tell' as const, person: 'none' };
  const tellRead = (person: Record<string, number>): Read => ({
    for_fidget: 0.97, answerable: 0.02,
    verb: { ask: 0.02, tell: 0.95, scratch: 0, off_record: 0, none: 0.03 }, about: { fact: 0.9, summary: 0, inbox: 0, world: 0.1, promises: 0 }, person,
  });

  it('"Tell Sophia I\'m late." with the judge split between Sophia Lind and Sofia Marin is a draft to the likelier of them, the other a swipe away', async () => {
    const cases = [[{ s_sophia: 0.38, s_sofia: 0.3, none: 0.32 }, 's_sophia'], [{ s_sophia: 0.29, s_sofia: 0.4, none: 0.31 }, 's_sofia']] as const;
    for (const [person, chat] of cases) {
      const r = rig({ judge: TELL, read: tellRead(person), writes: [{ words: ["I'm late."] }] });
      const end = await new Turn(r.deps, start()).final("Tell Sophia I'm late.");
      expect(end, chat).toMatchObject({ kind: 'draft', person: { chat } });
      expect(drafts(r.events)[0].person, chat).toMatchObject({ chat, others: 1 });
    }
  });

  it('nobody under the bar is a pick, alone or together: the line goes to the more recent of the chats it may mean', async () => {
    const r = rig({ judge: TELL, read: tellRead({ s_sophia: 0.25, s_sofia: 0.3, none: 0.45 }), writes: [{ words: ["I'm late."] }] });
    expect(await new Turn(r.deps, start()).final("Tell Sophia I'm late.")).toMatchObject({ kind: 'draft', person: { chat: 's_sophia' } });
  });

  it('two different people are not namesakes: a pick split between them picks neither, and a question scans both chats', async () => {
    const read: Read = {
      for_fidget: 0.95, answerable: 0.02,
      verb: { ask: 0.9, tell: 0.05, scratch: 0, off_record: 0, none: 0.05 }, about: { fact: 0.9, summary: 0, inbox: 0, world: 0.1, promises: 0 },
      person: { s_jonas: 0.5, s_leo: 0.45, none: 0.05 },
    };
    const r = rig({ read, scan: { 'Game night moved to Sunday, my place at six': 0.9 }, writes: [{ words: ['Leo moved it to Sunday at six.'], steps: [{ head: ['from', '1'] }] }] });
    await new Turn(r.deps, start()).final('What did Leo and Jonas say about Sunday?');
    expect(scanned(r).sort()).toEqual(['s_jonas', 's_leo']);
  });

  it('the name the judge is surest of wins, not the one person it gives most to', async () => {
    // Mia alone 0.36; the name Sophia, as either of the two people found for it, 0.64.
    const r = rig({ judge: TELL, read: tellRead({ s_mia: 0.36, s_sophia: 0.34, s_sofia: 0.3, none: 0 }), writes: [{ words: ['Mia is late.'] }] });
    expect(await new Turn(r.deps, start()).final('Tell Sophia that Mia is late.')).toMatchObject({ kind: 'draft', person: { chat: 's_sophia' } });
  });

  it('the pick from the first words of a line counts them together too', async () => {
    const r = rig({ partial: { for_fidget: 0.95, person: 'none' }, judge: { for_fidget: 0.97, verb: 'tell', person: 's_sofia' }, writes: [{ words: ["I'm late."] }] });
    const inner = r.deps.jev;
    r.deps.jev = {
      async ask(state, questions, t) {
        const out = await inner.ask(state, questions, t);
        if ('verb' in questions || !('asks' in questions) || !('person' in questions)) return out;
        return { ...out, answers: { ...out.answers, person: split({ s_sofia: 0.42, s_sophia: 0.3, none: 0.28 }) } };
      },
    };
    const turn = new Turn(r.deps, start({ held: false }));
    turn.partial('Tell Sofia I');
    for (let i = 0; i < 20; i += 1) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    // The catch and Sofia Marin are on the lens before the line has ended.
    expect(persons(r.events)).toEqual(['s_sofia']);
    await turn.final("Tell Sofia I'm late.");
    expect(drafts(r.events)).toEqual([expect.objectContaining({ person: expect.objectContaining({ chat: 's_sofia', others: 1 }) })]);
  });
});
