// A draft put away whose time on the lens ran out while it was away: once what stood in front of it has gone and had its time,
// the lens says once that it was not sent, in its place. Nothing comes back, and nothing is said twice.
import { describe, expect, it } from 'vitest';
import { DRAFT_LENS_MS, LIFE_MS, readMs, type ServerEvent } from '@fidget/shared';
import { BACK_MIN_MS } from '../src/engine/session';
import { flush } from './fakes';
import { CAT, ONE_MORE, PHARMACY, catOverAnna, drafts, heard, kinds, rig, send, typed, type Script } from './c4-rig';

const LATE = "I'm late.";
const MEET = 'By the station clock, today at 17:40.';
/** The answer's time on the lens, as the session counts it: its time to read, and the second the lens takes to show it whole. */
const MEET_MS = readMs([MEET]) + 1_000;
const lapses = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'lapsed' ? [e] : []));

/** "I'm late." to Mia waits; `after` ms later "What time did Jonas say to meet?" is typed and answered at once. */
async function askedAway(after: number, over: Script = {}) {
  const s = await rig({
    judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, scan: { 'Meet by the station clock at 17:40': 0.95 },
    lines: { tell: [{ words: [`answers: 10\n${LATE}`] }], ask: [{ words: [`from: 1\n${MEET}`] }] }, ...over,
  });
  await s.session.onText(typed("Tell Mia I'm late."));
  const d = drafts(s.events)[0];
  await s.clock.advance(after);
  s.script.judge = { for_fidget: 0.98, verb: 'ask', person: 's_jonas', sends: 0.05, drops: 0.05, edits: 0.05 };
  const mark = s.events.length;
  await s.session.onText(typed('What time did Jonas say to meet?'));
  await flush();
  expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: MEET });
  return { ...s, d, mark };
}

describe('a draft put away for a question, whose time ran out while the answer was up', () => {
  it('once the answer has had its time, the lens says once that it was not sent: its id, person and words, and no draft', async () => {
    const s = await askedAway(50_000);
    await s.clock.advance(MEET_MS - 1);
    expect(lapses(s.events)).toEqual([]);
    await s.clock.advance(1);
    expect(s.events.at(-1)).toEqual({ t: 'lapsed', id: s.d.id, person: s.d.person, text: LATE });
    await s.clock.advance(60_000);
    expect(lapses(s.events)).toHaveLength(1);
    expect(drafts(s.events.slice(s.mark))).toEqual([]);
    await s.session.onText(send(s.d.id));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    expect(s.sends).toEqual([]);
  });

  it(`it comes back while ${BACK_MIN_MS / 1000} s or more of its time on the lens are left; with less, it is said not sent`, async () => {
    const back = await askedAway(DRAFT_LENS_MS - BACK_MIN_MS - MEET_MS);
    await back.clock.advance(MEET_MS);
    expect(drafts(back.events.slice(back.mark))).toEqual([{ ...back.d, age: DRAFT_LENS_MS - BACK_MIN_MS }]);
    expect(lapses(back.events)).toEqual([]);

    const said = await askedAway(DRAFT_LENS_MS - BACK_MIN_MS - MEET_MS + 1);
    await said.clock.advance(MEET_MS);
    expect(drafts(said.events.slice(said.mark))).toEqual([]);
    expect(lapses(said.events)).toEqual([{ t: 'lapsed', id: said.d.id, person: said.d.person, text: LATE }]);
  });

  it('a new message that waited comes once the word has had its time', async () => {
    const SQUASH = 'Are you still up for squash at five?';
    const s = await askedAway(50_000, { hello: { picked: 'all', arrived: true, arrive: { chat: 's_leo', text: SQUASH, afterMs: 52_000 } } });
    await s.clock.advance(MEET_MS);
    expect(s.events.at(-1)).toMatchObject({ t: 'lapsed' });
    const at = s.events.length;
    await s.clock.advance(LIFE_MS.gone - 1);
    expect(kinds(s.events.slice(at))).not.toContain('incoming');
    await s.clock.advance(1);
    expect(s.events.slice(at).filter((e) => e.t === 'incoming')).toEqual([expect.objectContaining({ message: expect.objectContaining({ text: SQUASH }) })]);
  });

  it('going off the record from the menu meanwhile: nothing is said', async () => {
    const s = await askedAway(50_000);
    await s.session.onText('{"t":"record","off":true}');
    await s.session.onText('{"t":"record","off":false}');
    await s.clock.advance(MEET_MS + 30_000);
    expect(lapses(s.events)).toEqual([]);
  });

  it('a scratch meanwhile lets it go: nothing is said', async () => {
    const s = await askedAway(50_000);
    s.script.judge = { for_fidget: 0.97, verb: 'scratch', person: 'none' };
    await s.session.onText(typed('Scratch that.'));
    await s.clock.advance(MEET_MS + 30_000);
    expect(lapses(s.events)).toEqual([]);
  });
});

describe('a draft put away behind a new message\'s draft, whose time ran out while that one waited', () => {
  it('once that one is sent and its card has stood, the lens says once that it was not sent', async () => {
    const s = await catOverAnna();
    await s.clock.advance(DRAFT_LENS_MS - 4_000);
    expect(lapses(s.events)).toEqual([]);
    await s.session.onText(send(s.mia.id));
    await s.clock.advance(LIFE_MS.sent - 1);
    expect(lapses(s.events)).toEqual([]);
    await s.clock.advance(1);
    expect(s.events.at(-1)).toEqual({ t: 'lapsed', id: s.anna.id, person: s.anna.person, text: PHARMACY });
    expect(drafts(s.events.slice(s.mark))).toEqual([]);
  });

  it('once that one runs out too, on the lens and then on the server, the lens says once that the one behind was not sent', async () => {
    const s = await catOverAnna();
    await s.clock.advance(60_000 - 1);
    expect(lapses(s.events)).toEqual([]);
    await s.clock.advance(1);
    expect(lapses(s.events)).toEqual([{ t: 'lapsed', id: s.anna.id, person: s.anna.person, text: PHARMACY }]);
    await s.clock.advance(30_000);
    expect(lapses(s.events)).toHaveLength(1);
  });

  it('two whose times ran out: each said once, the newest first, each after the card in front of it has had its time', async () => {
    const s = await catOverAnna();
    await s.clock.advance(3_000);
    s.script.judge = ONE_MORE('s_leo');
    await s.session.onText(heard('Tell Leo I found his scarf.'));
    await flush();
    const leo = drafts(s.events).at(-1)!;
    expect(leo).toMatchObject({ person: { chat: 's_leo' } });
    await s.clock.advance(DRAFT_LENS_MS - 3_000);
    await s.session.onText(send(leo.id));
    await s.clock.advance(LIFE_MS.sent);
    expect(lapses(s.events)).toEqual([{ t: 'lapsed', id: s.mia.id, person: s.mia.person, text: CAT }]);
    await s.clock.advance(LIFE_MS.gone - 1);
    expect(lapses(s.events)).toHaveLength(1);
    await s.clock.advance(1);
    expect(lapses(s.events).map((e) => e.id)).toEqual([s.mia.id, s.anna.id]);
    expect(drafts(s.events.slice(s.mark)).map((d) => d.id)).toEqual([leo.id]);
  });
});

describe('a change that comes to nothing after the draft\'s time on the lens ran out', () => {
  it('the card the line put up closes, and the lens says once that the draft was not sent', async () => {
    const s = await rig({
      judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, confirm: 'Change.', rewritten: { 'Make it twenty.': 0.05 },
      lines: { tell: [{ words: [`answers: 10\n${LATE}`] }, { words: ['Make it twenty.'], hold: true }, { words: ['Make it twenty.'] }] },
      slowWriter: true,   // a change written for longer than the draft's time on the lens
    });
    await s.session.onText(typed("Tell Mia I'm late."));
    const d = drafts(s.events)[0];
    s.script.judge = { for_fidget: 0.4, verb: 'tell', person: 'none', edits: 0.38, sends: 0.1, drops: 0.1, new_message: 0.14 };
    const mark = s.events.length;
    void s.session.onText(typed('Make it twenty.'));
    for (let i = 0; i < 50 && s.anthropic.calls.filter((k) => k === 'tell').length < 2; i += 1) await flush();
    expect(kinds(s.events.slice(mark))).toEqual(['catch', 'heard', 'person', 'step']);
    await s.clock.advance(DRAFT_LENS_MS - BACK_MIN_MS + 1);
    s.anthropic.release();
    await flush();
    expect(s.events.slice(mark).slice(-2)).toEqual([{ t: 'dismiss', why: 'not_for_fidget' }, { t: 'lapsed', id: d.id, person: d.person, text: LATE }]);
    expect(drafts(s.events.slice(mark))).toEqual([]);
  });
});
