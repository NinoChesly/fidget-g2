import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Turn, type Around, type TurnDeps, type TurnStart } from '../src/engine/turn';
import { UNDER_BAR, decide, type Signals } from '../src/engine/world';
import type { InboxMessage } from '../src/inbox/types';
import { NEAR, judgeQuestions, nearHits, scanQuestions, topHits } from '../src/jev/questions';
import type { WriteJob } from '../src/writer/prompts';
import { NAMES, NOW, ZONE, flush, recorder, recordingInbox, samplePerson, scriptedJev, scriptedWriter, type JevScript, type WriteScript } from './fakes';

const JONAS = 'Jonas Berg';
const message = (id: string, text: string, mine = false): InboxMessage => ({ id, mine, from: mine ? 'You' : JONAS, text, at: '2026-11-24T15:10:00Z' });

function rig(script: JevScript, writes: WriteScript[]) {
  const { events, emit } = recorder();
  const jev = scriptedJev(script);
  const writer = scriptedWriter(writes);
  const inbox = recordingInbox(() => NOW);
  let n = 0;
  const deps: TurnDeps = { inbox, jev, writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => `d${++n}` };
  return { deps, events, writer, jev, inbox };
}

const start = (over: Partial<TurnStart> = {}): TurnStart => ({ held: false, lens: null, ...over });
const texts = (job: WriteJob | undefined) => (job?.kind === 'ask' ? job.messages.map((m) => m.text) : []);
const words = (events: ServerEvent[]) => events.filter((e) => e.t === 'words');

const DINNER = "Dinner on Friday is at the little Thai place by the market, I booked a table for eight o'clock";
const BOATHOUSE = 'The venue is the old boathouse on Rantatie, doors at seven';
const ASKED = { judge: { for_fidget: 0.98, verb: 'ask', person: 's_sophia' } } as const;

describe('the scan of one chat', () => {
  it('counts, for a question about what someone said, what they said or asked about it, a question of theirs included', () => {
    const qs = scanQuestions([message('a', 'Is Leo still doing game night on Sunday? What time?'), message('b', 'See you there', true)], JONAS, 'UTC');
    for (const q of Object.values(qs)) {
      expect(q.type).toBe('noul');
      expect(q.criteria?.true).toBe(
        'This message answers the question or holds the fact it asks for, even in other words; or the question asks what someone said or asked about something, rather than for one fact, and this is what they said or asked about it.',
      );
      expect(q.criteria?.false).toBe('This message does not answer the question.');
    }
  });

  it('gives its best three at 0.3 or more beside the hits at the bar, hits included', () => {
    const msgs = ['a', 'b', 'c', 'd', 'e'].map((id) => message(id, id));
    const answers = { m0: { noul: 0.29 }, m1: { noul: 0.45 }, m2: { noul: 0.7 }, m3: { noul: 0.3 }, m4: { noul: 0.5 } };
    expect(NEAR).toEqual({ floor: 0.3, most: 3 });
    expect(topHits(answers, msgs).map((m) => m.id)).toEqual(['c']);
    expect(nearHits(answers, msgs).map((m) => m.id)).toEqual(['c', 'e', 'b']);
    expect(nearHits({ m0: { noul: 0.2 }, m1: 'yes' }, msgs)).toEqual([]);
  });
});

describe('a question about one chat whose answer scored just under the bar', () => {
  it('is read once more beside the best messages under the bar when the writer finds no answer in the hits, with its source', async () => {
    const { deps, events, writer } = rig({ ...ASKED, scan: { [BOATHOUSE]: 0.62, [DINNER]: 0.45 } }, [
      { result: { ok: false, why: 'notfound' } },
      { words: ['At eight, at the little Thai place by the market.'], steps: [{ head: ['from', '2'] }] },
    ]);
    const end = await new Turn(deps, start()).final('What time did Sophia say dinner was?');
    expect(writer.jobs).toHaveLength(2);
    expect(texts(writer.jobs[0])).toContain(BOATHOUSE);
    expect(texts(writer.jobs[0])).not.toContain(DINNER);
    expect(texts(writer.jobs[1])).toEqual(['That venue last year had terrible sound, I hope this one is better', DINNER, 'Where is the party again?', BOATHOUSE]);
    expect(events.at(-1)).toMatchObject({ t: 'answer', text: 'At eight, at the little Thai place by the market.', source: { text: DINNER } });
    expect(events.filter((e) => e.t === 'notfound')).toEqual([]);
    expect(words(events)).toEqual([{ t: 'words', text: 'At eight, at the little Thai place by the market.' }]);
    expect(end).toMatchObject({ kind: 'answer', person: { chat: 's_sophia' } });
  });

  it('is never read twice when the writer answers from the hits', async () => {
    const { deps, events, writer } = rig({ ...ASKED, scan: { [DINNER]: 0.8, [BOATHOUSE]: 0.45 } }, [
      { words: ['At eight, at the little Thai place by the market.'], steps: [{ head: ['from', '2'] }] },
    ]);
    await new Turn(deps, start()).final('What time did Sophia say dinner was?');
    expect(writer.jobs).toHaveLength(1);
    expect(texts(writer.jobs[0])).not.toContain(BOATHOUSE);
    expect(events.at(-1)).toMatchObject({ t: 'answer', source: { text: DINNER } });
  });

  it('says not found, with no writer, when no message passes the bar, whatever scored under it', async () => {
    const { deps, events, writer } = rig({ ...ASKED, scan: { [DINNER]: 0.45 } }, [{ words: ['At eight.'] }]);
    const end = await new Turn(deps, start()).final('What did Sophia say the hotel is called?');
    expect(writer.jobs).toHaveLength(0);
    expect(events.at(-1)).toMatchObject({ t: 'notfound', person: { chat: 's_sophia' } });
    expect(end).toEqual({ kind: 'nothing' });
  });

  it('says not found after one writer when nothing scored under the bar beside the hits', async () => {
    const { deps, events, writer } = rig({ ...ASKED, scan: { [BOATHOUSE]: 0.62 } }, [{ result: { ok: false, why: 'notfound' } }, { words: ['x'] }]);
    await new Turn(deps, start()).final('What time did Sophia say dinner was?');
    expect(writer.jobs).toHaveLength(1);
    expect(events.at(-1)).toMatchObject({ t: 'notfound', person: { chat: 's_sophia' } });
    expect(words(events)).toEqual([]);
  });

  it('says not found when the writer finds no answer beside the best messages under the bar either', async () => {
    const { deps, events, writer } = rig({ ...ASKED, scan: { [BOATHOUSE]: 0.62, [DINNER]: 0.45 } }, [{ result: { ok: false, why: 'notfound' } }]);
    await new Turn(deps, start()).final('What did Sophia say the hotel is called?');
    expect(writer.jobs).toHaveLength(2);
    expect(events.at(-1)).toMatchObject({ t: 'notfound', person: { chat: 's_sophia' } });
    expect(events.filter((e) => e.t === 'notfound')).toHaveLength(1);
  });

  it('leaves an overheard line\'s Skip as it is: no second read, and nothing lit', async () => {
    const band = { judge: { for_fidget: 0.5, verb: 'ask', person: 's_sophia' }, scan: { [BOATHOUSE]: 0.62, [DINNER]: 0.45 } } as const;
    const { deps, events, writer } = rig(band, [{ words: ['Skip.'] }, { words: ['At eight.'] }]);
    expect(await new Turn(deps, start()).final('So what time did Sophia say dinner was?')).toEqual({ kind: 'nothing' });
    expect(writer.jobs).toHaveLength(1);
    const job = writer.jobs[0];
    expect(job.kind === 'ask' && job.overheard).toBe(true);
    expect(events).toEqual([]);
  });

  it('shows the best message under the bar when the second read answers without naming its source', async () => {
    const answered = { words: ['At eight, at the little Thai place by the market.'] };
    for (const second of [answered, { ...answered, steps: [{ head: ['from', 'none'] }] }] as WriteScript[]) {
      const { deps, events, writer } = rig({ ...ASKED, scan: { [BOATHOUSE]: 0.62, [DINNER]: 0.45 } }, [{ result: { ok: false, why: 'notfound' } }, second]);
      await new Turn(deps, start()).final('What time did Sophia say dinner was?');
      expect(writer.jobs).toHaveLength(2);
      expect(events.at(-1), JSON.stringify(second.steps ?? null)).toMatchObject({ t: 'answer', source: { text: DINNER } });
    }
  });

  it('shows the best hit when the first read answers without naming its source', async () => {
    const { deps, events } = rig({ ...ASKED, scan: { [DINNER]: 0.8, [BOATHOUSE]: 0.45 } }, [{ words: ['At eight, at the little Thai place by the market.'] }]);
    await new Turn(deps, start()).final('What time did Sophia say dinner was?');
    expect(events.at(-1)).toMatchObject({ t: 'answer', source: { text: DINNER } });
  });
});

describe('a card already out when the writer of an overheard line replies Skip', () => {
  const ends = (events: ServerEvent[]) => events.filter((e) => e.t === 'dismiss' || e.t === 'answer' || e.t === 'notfound' || e.t === 'error' || e.t === 'words');

  it('is closed, for a line caught from its first words that the judge then scores just under its bar', async () => {
    const script = { partial: { for_fidget: 0.9, person: 's_sophia' }, judge: { for_fidget: 0.5, verb: 'ask', person: 's_sophia' }, scan: { [DINNER]: 0.9 } } as const;
    const { deps, events, writer } = rig(script, [{ words: ['Skip.'] }]);
    const turn = new Turn(deps, start());
    turn.partial('So did Sophia say when dinner');
    await flush();
    expect(events.map((e) => e.t)).toEqual(['catch', 'person']);
    expect(await turn.final('So did Sophia say when dinner is, I wonder')).toEqual({ kind: 'nothing' });
    const job = writer.jobs[0];
    expect(job.kind === 'ask' && job.overheard).toBe(true);
    expect(ends(events)).toEqual([{ t: 'dismiss', why: 'not_for_fidget' }]);
    expect(events.at(-1)).toEqual({ t: 'dismiss', why: 'not_for_fidget' });
  });

  it('is closed, for a line caught from its first words just after an answer', async () => {
    const script = { partial: { for_fidget: 0.9, person: 's_sophia' }, judge: { for_fidget: 0.8, verb: 'ask', person: 's_sophia' }, scan: { [DINNER]: 0.9 } } as const;
    const { deps, events, writer } = rig(script, [{ words: ['Skip.'] }]);
    const before = { question: 'What did I miss?', answer: 'Mia asks if you are on your way.', quiet: false, topic: 'inbox' as const, person: null };
    const around: Around = { talk: [], shows: 'answer', spokeAgoMs: 3_000, hushed: false, busy: false, before, incoming: null };
    const turn = new Turn(deps, start({ around: () => around }));
    turn.partial('So did Sophia say when dinner');
    await flush();
    await turn.final('So did Sophia say when dinner is, I wonder');
    const job = writer.jobs[0];
    expect(job.kind === 'ask' && job.overheard).toBe(true);
    expect(ends(events)).toEqual([{ t: 'dismiss', why: 'not_for_fidget' }]);
  });
});

describe('what a question is about', () => {
  it('reads what someone wants, with nothing in particular named, as what is new with them; what they want brought, done or told as one fact', () => {
    const about = judgeQuestions([]).about;
    expect(about.type).toBe('choice');
    const criteria = about.criteria as Record<string, string>;
    expect(criteria.summary).toBe('The viewer asks what is new with one person, what that person wants or is asking for now when the question names nothing in particular, whether they replied, wrote back or answered at all, the latest from them, to be caught up on them, or for a summary of what that person wrote.');
    expect(criteria.fact).toBe('The viewer asks for one thing a person wrote or said: a time, place, number, plan, detail or answer, what they want the viewer to bring, do or tell them, or whether they sent or said a particular thing.');
  });
});

describe('the questions asked of a whole line', () => {
  it('leaves out whether a line speaks to him by name when told to, and a draft\'s new message for a held line', () => {
    expect(judgeQuestions([])).toHaveProperty('named');
    expect(judgeQuestions([], { named: true })).toHaveProperty('named');
    expect(judgeQuestions([], { named: false })).not.toHaveProperty('named');
    const draft = { name: 'Mia Korhonen', text: 'Running ten minutes late.' };
    expect(judgeQuestions([], { draft })).toHaveProperty('new_message');
    expect(judgeQuestions([], { draft, held: false })).toHaveProperty('new_message');
    const held = judgeQuestions([], { draft, held: true });
    expect(held).not.toHaveProperty('new_message');
    expect(held).toHaveProperty('edits');
    expect(held).toHaveProperty('about_draft');
  });

  it('asks whether a line speaks to him by name only of the wearer\'s voice, not held, when it says his name', async () => {
    const nearby: Around = { talk: [], shows: 'nothing', spokeAgoMs: 2_000, hushed: false, busy: false, before: null, incoming: null };
    const cases: { line: string; start: TurnStart; named: boolean }[] = [
      { line: 'Fidget, what did Jonas say about Sunday?', start: start(), named: true },
      { line: 'Fidgit, what did Jonas say about Sunday?', start: start(), named: true },
      { line: 'What did Jonas say about Sunday?', start: start(), named: false },
      { line: 'Fidget, what did Jonas say about Sunday?', start: start({ held: true }), named: false },
      { line: 'Fidget, what did Jonas say about Sunday?', start: start({ voice: 'other', around: () => nearby }), named: false },
    ];
    for (const c of cases) {
      const { deps, jev } = rig({ judge: { for_fidget: 0.98, verb: 'ask', person: 's_jonas' } }, [{ result: { ok: false, why: 'notfound' } }]);
      await new Turn(deps, c.start).final(c.line);
      const judged = jev.calls.find((call) => 'verb' in call.questions);
      expect(judged, c.line).toBeDefined();
      expect('named' in judged!.questions, `${c.line} ${JSON.stringify(c.start)}`).toBe(c.named);
    }
  });

  it('asks whether a line beside a waiting draft is one more message only when it is not held', async () => {
    const mia = await samplePerson('s_mia');
    const waiting: Around = { talk: [], shows: 'draft', spokeAgoMs: 2_000, hushed: false, busy: true, before: null, incoming: null, draft: { person: mia, text: 'Running ten minutes late.' } };
    for (const held of [false, true]) {
      const { deps, jev } = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 's_leo' } }, [{ words: ['On my way.'] }]);
      await new Turn(deps, start({ held, around: () => waiting })).final('Tell Leo I am on my way.');
      const judged = jev.calls.find((call) => 'verb' in call.questions);
      expect('new_message' in judged!.questions, `held ${held}`).toBe(!held);
      expect('edits' in judged!.questions, `held ${held}`).toBe(true);
    }
  });
});

describe('a question about the wearer\'s messages just under the judge\'s bar', () => {
  const pick = (choice: string, p = 0.95) => ({ choice, confidence: p, probabilities: { [choice]: p } });
  const signals = (for_fidget: number, verb: string, about: string, over: Partial<Signals> = {}): Signals => ({
    answers: { for_fidget: { noul: for_fidget }, verb: pick(verb), about: pick(about), person: pick('none'), answerable: { noul: 0.05 }, pledge: { noul: 0.05 } },
    voice: 'self', held: false, nameAlone: false, saysName: false, person: false, stranger: false, shows: 'nothing', spokeAgoMs: null,
    hushed: false, busy: false, follow: null, incoming: false, drafting: false, ...over,
  });
  const UNDER = { act: 'messages', quiet: false, overheard: true, skip: true };

  it('goes to its writer, which may reply Skip, for the inbox, or for a fact from someone named or in the talk', () => {
    expect(UNDER_BAR).toBe(0.4);
    expect(decide(signals(0.5, 'ask', 'inbox'))).toEqual({ ...UNDER, about: 'inbox' });
    expect(decide(signals(0.4, 'ask', 'fact', { person: true }))).toEqual({ ...UNDER, about: 'fact' });
    expect(decide(signals(0.59, 'ask', 'fact', { person: true }))).toEqual({ ...UNDER, about: 'fact' });
  });

  it('stays as it was otherwise: at the bar, under the band, a fact from nobody, a message to write, a summary or promises', () => {
    expect(decide(signals(0.6, 'ask', 'fact', { person: true }))).toEqual({ act: 'messages', about: 'fact', quiet: false, overheard: true });
    expect(decide(signals(0.39, 'ask', 'inbox'))).toEqual({ act: 'dark' });
    expect(decide(signals(0.5, 'ask', 'fact'))).toEqual({ act: 'dark' });
    expect(decide(signals(0.5, 'tell', 'fact', { person: true }))).toEqual({ act: 'dark' });
    expect(decide(signals(0.5, 'none', 'inbox'))).toEqual({ act: 'dark' });
    expect(decide(signals(0.5, 'ask', 'summary', { person: true }))).toEqual({ act: 'dark' });
    expect(decide(signals(0.5, 'ask', 'promises', { person: true }))).toEqual({ act: 'dark' });
  });

  it('waits while something of the wearer\'s is going on or a new message is on the lens, and never comes from another voice', () => {
    expect(decide(signals(0.5, 'ask', 'inbox', { busy: true }))).toEqual({ act: 'dark' });
    expect(decide(signals(0.5, 'ask', 'inbox', { shows: 'incoming' }))).toEqual({ act: 'dark' });
    const other = signals(0.5, 'ask', 'fact', { voice: 'other', person: true, spokeAgoMs: 5_000 });
    other.answers.same_talk = { noul: 0.9 };
    expect(decide(other)).toEqual({ act: 'dark' });
  });

  it('lights nothing when its writer replies Skip, and comes whole once it has words', async () => {
    const script = { judge: { for_fidget: 0.5, verb: 'ask', person: 's_sophia' }, scan: { [DINNER]: 0.9 } } as const;
    const skipped = rig(script, [{ words: ['Skip.'] }]);
    expect(await new Turn(skipped.deps, start()).final('So what time did Sophia say dinner was?')).toEqual({ kind: 'nothing' });
    expect(skipped.events).toEqual([]);
    const job = skipped.writer.jobs[0];
    expect(job.kind === 'ask' && job.overheard).toBe(true);
    const answered = rig(script, [{ words: ['At eight.', 'At eight, at the little Thai place by the market.'], steps: [{ head: ['from', '2'] }] }]);
    await new Turn(answered.deps, start()).final('So what time did Sophia say dinner was?');
    expect(answered.events.map((e) => e.t)).toEqual(['catch', 'heard', 'person', 'words', 'words', 'answer']);
  });
});
