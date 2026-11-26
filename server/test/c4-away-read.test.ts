// A line is read against the draft on the lens, and the lens sends that draft (a tap's window ends) before the line takes over: the
// draft put away behind it is no draft the line was read against, so the line's change or scratch never drops it. It waits for
// what the line brings and comes back, as after any card. A line read with no draft on the lens still scratches the newest put away.
import { describe, expect, it } from 'vitest';
import { LIFE_MS, readMs } from '@fidget/shared';
import { flush } from './fakes';
import { CAT, PHARMACY, SCRAP, catOverAnna, drafts, heard, kinds, send, typed } from './c4-rig';

const TWENTY = 'Can you feed the cat tonight? Back in twenty.';
/** "Make it twenty." beside the draft to Mia, as the judge reads it: a change to screen, which confirm then reads as one. */
const CHANGE = { for_fidget: 0.75, verb: 'tell', person: 'none', edits: 0.38, sends: 0.1, drops: 0.1, new_message: 0.14 } as const;
const WRITES = { tell: [{ words: [`answers: none\n${PHARMACY}`] }, { words: [`answers: none\n${CAT}`] }, { words: [`answers: none\n${TWENTY}`] }] };

describe('a line read against the draft on the lens, which the lens sends before the line takes over', () => {
  it('a change: its changed draft comes, and once that is sent and its card has stood, the draft put away behind comes back', async () => {
    const s = await catOverAnna({ lines: WRITES });
    s.script.judge = CHANGE;
    s.script.confirm = 'Change.';
    s.script.holdLine = 'Make it twenty.';
    void s.session.onText(typed('Make it twenty.'));
    await flush();
    await s.session.onText(send(s.mia.id));            // the tap's window ends while the line is read
    expect(s.sends.map((x) => [x.chat, x.text])).toEqual([['s_mia', CAT]]);
    s.fetch.release();
    await flush();
    const changed = drafts(s.events).at(-1)!;
    expect(changed).toMatchObject({ person: { chat: 's_mia' }, text: TWENTY });
    await s.session.onText(send(changed.id));
    await s.clock.advance(LIFE_MS.sent - 1);
    expect(drafts(s.events).at(-1)).toBe(changed);
    await s.clock.advance(1);
    expect(drafts(s.events).at(-1)).toEqual({ ...s.anna, age: 4_000 + LIFE_MS.sent });
    await s.session.onText(send(s.anna.id));
    expect(s.sends.map((x) => x.chat)).toEqual(['s_mia', 's_mia', 's_anna']);
  });

  it('"Scrap that.": nothing more is dropped, and once its card has had its time the draft put away behind comes back', async () => {
    const s = await catOverAnna();
    s.script.judge = SCRAP;
    s.script.confirm = 'Drop.';
    s.script.holdLine = 'Scrap that.';
    void s.session.onText(heard('Scrap that.'));
    await flush();
    await s.session.onText(send(s.mia.id));
    s.fetch.release();
    await flush();
    expect(kinds(s.events.slice(s.mark))).toEqual(['sending', 'sent', 'dismiss']);
    await s.clock.advance(LIFE_MS.gone - 1);
    expect(drafts(s.events.slice(s.mark))).toEqual([]);
    await s.clock.advance(1);
    expect(drafts(s.events.slice(s.mark))).toEqual([{ ...s.anna, age: 4_000 + LIFE_MS.gone }]);
    expect(s.sends.map((x) => x.chat)).toEqual(['s_mia']);
  });
});

describe('the same lines with the draft they were read against still on the lens, as before', () => {
  it('a change takes the place of the draft on the lens; once the changed draft is sent, the one put away behind comes back', async () => {
    const s = await catOverAnna({ lines: WRITES });
    s.script.judge = CHANGE;
    s.script.confirm = 'Change.';
    await s.session.onText(typed('Make it twenty.'));
    await flush();
    const changed = drafts(s.events).at(-1)!;
    expect(changed).toMatchObject({ person: { chat: 's_mia' }, text: TWENTY });
    await s.session.onText(send(changed.id));
    await s.clock.advance(LIFE_MS.sent + 30_000);
    expect(drafts(s.events.slice(s.mark)).map((d) => d.id)).toEqual([changed.id, s.anna.id]);
    expect(s.sends.map((x) => [x.chat, x.text])).toEqual([['s_mia', TWENTY]]);
  });

  it('a scratch read over an answer\'s card, with no draft on the lens, lets the newest put away go; the one behind it comes back', async () => {
    const MEET = 'By the station clock, today at 17:40.';
    const s = await catOverAnna({ scan: { 'Meet by the station clock at 17:40': 0.95 }, lines: { ...WRITES, ask: [{ words: [`from: 1\n${MEET}`] }] } });
    s.script.judge = { for_fidget: 0.98, verb: 'ask', person: 's_jonas', sends: 0.05, drops: 0.05, edits: 0.05 };
    await s.session.onText(typed('What time did Jonas say to meet?'));
    await flush();
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: MEET });
    await s.clock.advance(2_000);
    s.script.judge = { for_fidget: 0.97, verb: 'scratch', person: 'none' };
    await s.session.onText(typed('Scratch that.'));
    await flush();
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'scratched' });
    await s.clock.advance(Math.max(LIFE_MS.gone, readMs([MEET]) + 1_000) + 30_000);
    expect(drafts(s.events.slice(s.mark))).toEqual([{ ...s.anna, age: 4_000 + 2_000 + LIFE_MS.gone }]);
  });
});
