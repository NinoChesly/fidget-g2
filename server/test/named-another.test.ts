// A line that names someone the inbox lacks beside someone it has: when the judge picks none of the people the inbox matched, it
// is asked on its own whether the line names someone else as the one it means. Read so, nobody matched is the person, whether the
// match came by sound alone ("lend" for Lind) or the line only speaks of them ("Tell Kim that Mia is coming.").
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import { Turn, type Around, type TurnDeps, type TurnStart } from '../src/engine/turn';
import { JevError, type Jev } from '../src/jev/client';
import { UNLISTED_BAR, unlistedQuestion } from '../src/jev/questions';
import { NAMES, NOW, ZONE, fakeAnthropic, fakeClock, jevFetch, recorder, recordingInbox, scriptedJev, scriptedWriter, type JevCall, type JevScript, type WriteScript } from './fakes';

// recent: whom the judge picks when it is asked on its own which of the recent chats a line means (none when left out).
type RigOptions = JevScript & { writes?: WriteScript[]; recent?: string; jev?: (inner: Jev) => Jev };

function rig(opts: RigOptions) {
  const { events, emit } = recorder();
  const scripted = scriptedJev(opts);
  const picking: Jev = {
    async ask(state, questions, t) {
      const q = questions.person;
      if (Object.keys(questions).length !== 1 || q?.type !== 'choice') return scripted.ask(state, questions, t);
      scripted.calls.push({ state, questions });
      const key = opts.recent !== undefined && opts.recent in q.criteria ? opts.recent : 'none';
      return { answers: { person: { choice: key, confidence: 0.9, probabilities: { [key]: 0.9 } } }, tokens: 100 };
    },
  };
  const writer = scriptedWriter(opts.writes ?? {});
  const inbox = recordingInbox(() => NOW);
  let n = 0;
  const deps: TurnDeps = { inbox, jev: opts.jev ? opts.jev(picking) : picking, writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => `d${++n}` };
  return { deps, events, writer, calls: scripted.calls, inbox };
}

const start = (over: Partial<TurnStart> = {}): TurnStart => ({ held: true, lens: null, ...over });
const heardAround = (): Around => ({ talk: [], shows: 'nothing', spokeAgoMs: null, hushed: false, busy: false, before: null, incoming: null });
const drafts = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'draft' ? [e] : []));
/** The main judge call: the one that asks the verb. */
const main = (calls: JevCall[]) => calls.find((c) => 'verb' in c.questions)!;
/** The judge asked on its own whether the line names someone else. */
const alone = (calls: JevCall[]) => calls.filter((c) => Object.keys(c.questions).join() === 'unlisted');
/** The judge asked on its own which of the recent chats the line means. */
const recentAsked = (calls: JevCall[]) => calls.filter((c) => Object.keys(c.questions).join() === 'person');

const DRILL = 'Tell Kim I can lend him the drill.';
const COMING = 'Tell Kim that Mia is coming.';
/** A message to write, the judge picking none of the people the inbox matched, and reading that the line names someone else. */
const TO_ANOTHER = { for_fidget: 0.97, verb: 'tell' as const, person: 'none', unlisted: 0.95 };

describe('a message to someone the inbox lacks, in a line the inbox matched someone else in', () => {
  it(`typed "${DRILL}", where "lend" sounds like Lind: no draft to Sophia, and the card says there is no Kim`, async () => {
    const r = rig({ judge: TO_ANOTHER, writes: [{ words: ['I can lend you the drill.'] }] });
    expect(await new Turn(r.deps, start()).final(DRILL)).toEqual({ kind: 'nothing' });
    expect(r.writer.jobs).toEqual([]);
    expect(drafts(r.events)).toEqual([]);
    expect(r.events.at(-1)).toEqual({ t: 'notfound', person: null, name: 'Kim' });
    // The inbox matched Sophia Lind, so the main call asks only who of those matched; the reading is asked on its own, of what
    // the judge was shown, with her listed.
    expect(Object.keys((main(r.calls).questions.person as { criteria: Record<string, string> }).criteria)).toEqual(['s_sophia', 'none']);
    expect(main(r.calls).questions).not.toHaveProperty('unlisted');
    expect(alone(r.calls)).toHaveLength(1);
    expect(alone(r.calls)[0].questions.unlisted).toEqual(unlistedQuestion(['Sophia Lind']));
    expect(alone(r.calls)[0].state).toEqual(main(r.calls).state);
    // As for any name the inbox lacks, the recent chats are asked whether it is one of them, misheard: all but the person matched,
    // whom the judge was offered and did not pick.
    expect(recentAsked(r.calls)).toHaveLength(1);
    expect(Object.keys((recentAsked(r.calls)[0].questions.person as { criteria: Record<string, string> }).criteria)).toEqual(['s_mia', 's_anna', 's_jonas', 's_leo', 's_sofia', 'none']);
  });

  it(`typed "${COMING}", which only speaks of Mia: no draft to Mia, and the card names Kim, not her`, async () => {
    const r = rig({ judge: TO_ANOTHER, writes: [{ words: ['Mia is coming.'] }] });
    expect(await new Turn(r.deps, start()).final(COMING)).toEqual({ kind: 'nothing' });
    expect(r.writer.jobs).toEqual([]);
    expect(r.events.at(-1)).toEqual({ t: 'notfound', person: null, name: 'Kim' });
    expect(alone(r.calls)[0].questions.unlisted).toEqual(unlistedQuestion(['Mia Korhonen']));
    // Mia, whom the line speaks of, is not offered among the recent chats: she cannot be picked for it by that way either.
    expect(Object.keys((recentAsked(r.calls)[0].questions.person as { criteria: Record<string, string> }).criteria)).not.toContain('s_mia');
  });

  it('the recent chats\' pick cannot bring back the person the line only speaks of', async () => {
    // A judge that would pick Mia among the recent chats, were she offered.
    const r = rig({ judge: TO_ANOTHER, recent: 's_mia', writes: [{ words: ['Mia is coming.'] }] });
    expect(await new Turn(r.deps, start()).final(COMING)).toEqual({ kind: 'nothing' });
    expect(r.writer.jobs).toEqual([]);
    expect(r.events.at(-1)).toEqual({ t: 'notfound', person: null, name: 'Kim' });
  });

  it('heard with nobody spoken to, both stay dark: nothing is written and nothing lights', async () => {
    for (const line of [DRILL, COMING]) {
      const r = rig({ judge: TO_ANOTHER, writes: [{ words: ['x'] }] });
      expect(await new Turn(r.deps, start({ held: false, around: heardAround })).final(line), line).toEqual({ kind: 'nothing' });
      expect(r.events, line).toEqual([]);
      expect(r.writer.jobs, line).toEqual([]);
    }
  });

  it('typed in lower case, the card names nobody', async () => {
    const r = rig({ judge: TO_ANOTHER, writes: [{ words: ['x'] }] });
    await new Turn(r.deps, start()).final('tell kim that mia is coming');
    expect(r.writer.jobs).toEqual([]);
    expect(r.events.at(-1)).toEqual({ t: 'notfound', person: null });
  });

  it('a name misheard beside a known one is picked from the recent chats: "Tell Yonas that Mia is coming." is a draft to Jonas', async () => {
    const r = rig({ judge: TO_ANOTHER, recent: 's_jonas', writes: [{ words: ['Mia is coming.'] }] });
    expect(await new Turn(r.deps, start()).final('Tell Yonas that Mia is coming.')).toMatchObject({ kind: 'draft', person: { chat: 's_jonas' }, text: 'Mia is coming.' });
    expect(r.writer.jobs[0]).toMatchObject({ kind: 'tell', to: 'Jonas Berg' });
  });

  it('a pick from the first words of the line does not stand against the whole line: the card that came up early is closed', async () => {
    const r = rig({ partial: { for_fidget: 0.95, person: 's_mia' }, judge: TO_ANOTHER, writes: [{ words: ['Mia is coming.'] }] });
    const turn = new Turn(r.deps, start({ held: false, around: heardAround }));
    turn.partial('Tell Kim that Mia');
    for (let i = 0; i < 20; i += 1) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    expect(r.events.map((e) => e.t)).toEqual(['catch', 'person']);
    expect(await turn.final(COMING)).toEqual({ kind: 'nothing' });
    expect(r.writer.jobs).toEqual([]);
    expect(r.events.at(-1)).toEqual({ t: 'dismiss', why: 'not_for_fidget' });
  });
});

describe('a question about someone the inbox lacks, in a line that speaks of someone it has', () => {
  it('typed "What did Kim say about Mia?" is not asked of Mia\'s chat, nor of the whole inbox: the card says there is no Kim', async () => {
    const r = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none', about: 'fact', unlisted: 0.95 }, writes: [{ words: ['x'] }] });
    expect(await new Turn(r.deps, start()).final('What did Kim say about Mia?')).toEqual({ kind: 'nothing' });
    expect(r.writer.jobs).toEqual([]);
    expect(r.events.at(-1)).toEqual({ t: 'notfound', person: null, name: 'Kim' });
    expect(r.inbox.reads).toEqual([]);
  });

  it('what is new with them is the same card: "What\'s new with Kim, has Mia said?"', async () => {
    const r = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none', about: 'summary', unlisted: 0.9 }, writes: [{ words: ['x'] }] });
    await new Turn(r.deps, start()).final("What's new with Kim, has Mia said?");
    expect(r.writer.jobs).toEqual([]);
    expect(r.events.at(-1)).toEqual({ t: 'notfound', person: null, name: 'Kim' });
  });
});

describe('what leaves a line with the person the inbox matched', () => {
  it('a reading under the bar: the line goes to the person matched', async () => {
    const r = rig({ judge: { ...TO_ANOTHER, unlisted: UNLISTED_BAR - 0.01 }, writes: [{ words: ["I'm late."] }] });
    expect(await new Turn(r.deps, start()).final('Tell Sofia I am late')).toMatchObject({ kind: 'draft', person: { chat: 's_sophia' } });
    expect(alone(r.calls)).toHaveLength(1);
    expect(recentAsked(r.calls)).toEqual([]);
  });

  it('a line that means the person matched and only speaks of someone else: "Tell Mia that Kim is coming." is a draft to Mia', async () => {
    const unsure = rig({ judge: { ...TO_ANOTHER, unlisted: 0.04 }, writes: [{ words: ['Kim is coming.'] }] });
    expect(await new Turn(unsure.deps, start()).final('Tell Mia that Kim is coming.')).toMatchObject({ kind: 'draft', person: { chat: 's_mia' } });
    // Picked at the bar, the question is never asked.
    const sure = rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia', unlisted: 0.95 }, writes: [{ words: ['Kim is coming.'] }] });
    expect(await new Turn(sure.deps, start()).final('Tell Mia that Kim is coming.')).toMatchObject({ kind: 'draft', person: { chat: 's_mia' } });
    expect(alone(sure.calls)).toEqual([]);
  });

  it('a judge that reads the line as meaning one of the people matched, split between them under the bar each: not asked at all', async () => {
    const between = (inner: Jev): Jev => ({
      async ask(state, questions, t) {
        const out = await inner.ask(state, questions, t);
        if (!('verb' in questions)) return out;
        return { ...out, answers: { ...out.answers, person: { choice: 's_jonas', confidence: 0.5, probabilities: { s_jonas: 0.5, s_leo: 0.45, none: 0.05 } } } };
      },
    });
    const r = rig({ judge: { ...TO_ANOTHER, verb: 'ask' }, jev: between, scan: { 'Game night moved to Sunday, my place at six': 0.9 }, writes: [{ words: ['Leo moved it to Sunday at six.'], steps: [{ head: ['from', '1'] }] }] });
    expect(await new Turn(r.deps, start()).final('What did Leo and Jonas say about Sunday?')).toMatchObject({ kind: 'answer' });
    expect(alone(r.calls)).toEqual([]);
  });

  it('a judge that cannot be read on its own: the line goes to the person matched', async () => {
    const down = (inner: Jev): Jev => ({
      ask: (state, questions, t) => (Object.keys(questions).join() === 'unlisted' ? Promise.reject(new JevError('down')) : inner.ask(state, questions, t)),
    });
    const r = rig({ judge: TO_ANOTHER, jev: down, writes: [{ words: ['Mia is coming.'] }] });
    expect(await new Turn(r.deps, start()).final(COMING)).toMatchObject({ kind: 'draft', person: { chat: 's_mia' } });
  });

  it('is asked only for a message or a question about one chat: a question about the whole inbox that speaks of someone is not', async () => {
    const r = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none', about: 'inbox', unlisted: 0.95 }, writes: [{ words: ['Mia and Anna wrote today.'] }] });
    await new Turn(r.deps, start()).final('Who wrote to me today, besides Mia?');
    expect(r.writer.jobs.map((j) => j.kind)).toEqual(['inbox']);
    expect(alone(r.calls)).toEqual([]);
  });
});

// ---- in a session ----

describe('in a session', () => {
  it(`typed "${COMING}" ends with the card that says there is no Kim, and nothing waits to be sent`, async () => {
    const clock = fakeClock(NOW);
    const { events, emit } = recorder();
    const anthropic = fakeAnthropic([{ words: ['answers: none\nMia is coming.'] }]);
    let n = 0;
    let inbox: ReturnType<typeof recordingInbox> | null = null;
    const deps: SessionDeps = {
      anthropic, jevKey: 'jk_test', fetch: jevFetch({ judge: TO_ANOTHER }), emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
      newId: () => { n += 1; return `d${n}`; },
      sampleOff: false, callBudget: 1000, hedgeMs: 60_000, earlyCatch: false, jevAllowed: async () => true,
      makeInbox: () => { inbox = recordingInbox(clock.now); return inbox; },
      connect: async () => { throw new Error('no speech in these tests'); }, sttKey: 'ek_test', stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 },
    };
    const session = new Session(deps);
    await session.onText('{"t":"hello","v":1,"mode":"sample","listen":"always","zone":"Europe/Helsinki","picked":[]}');
    const mark = events.length;
    await session.onText(JSON.stringify({ t: 'say', text: COMING }));
    expect(events.slice(mark).at(-1)).toEqual({ t: 'notfound', person: null, name: 'Kim' });
    expect(drafts(events)).toEqual([]);
    expect(anthropic.calls).toEqual([]);
    await session.onText(JSON.stringify({ t: 'send', draft: 'd1' }));
    expect(inbox!.sends).toEqual([]);
  });
});
