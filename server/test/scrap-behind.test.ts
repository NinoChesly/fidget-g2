// A line that takes back the draft that waits and asks for one more message ("Scrap that and text Leo that I found his scarf."),
// when confirm gives no answer: the new message is written, and the draft it was said over goes for good when the judge read the
// line as a drop at its bar. It never comes back behind the new draft, and nothing is ever sent by it.
import { describe, expect, it } from 'vitest';
import { LIFE_MS } from '@fidget/shared';
import { DROP_BAR } from '../src/engine/turn';
import { SCREEN } from '../src/jev/questions';
import { flush, type JevScript } from './fakes';
import { ANNA_TELL, CAT, CAT_LINE, ONE_MORE, PHARMACY, SCARF, drafts, heard, kinds, rig, send, typed, type Script } from './c4-rig';

const LINE = 'Scrap that and text Leo that I found his scarf.';
// That line beside Anna's draft, as the judge read it in four recorded calls: a drop at 0.64 to 0.77, a send at 0.16 to 0.20, a
// change at 0.36 to 0.42, and one more message at 0.72 to 0.81. Here with the lowest of each of the two readings the rule goes by.
const BOTH: JevScript['judge'] = { for_fidget: 0.99, verb: 'tell', person: 's_leo', sends: 0.2, drops: 0.64, edits: 0.39, new_message: 0.72 };
// "Send it, and ask Mia if she can feed the cat tonight.", as recorded: a send at 0.60 to 0.65, a drop at 0.01, one more message at 0.78 to 0.86.
const SEND_AND_CAT: JevScript['judge'] = { for_fidget: 0.97, verb: 'tell', person: 's_mia', sends: 0.64, drops: 0.01, edits: 0.38, new_message: 0.78 };
// More words than confirm may say: its writer reads the reply as failed, so confirm gives no answer.
const NO_ANSWER = 'It could be either one.';
const tells = (...texts: string[]): Script['lines'] => ({ tell: texts.map((text) => ({ words: [`answers: none\n${text}`] })) });

/** Anna's draft, heard; 4 s later a line said over it, as the judge and confirm are scripted to read it. */
async function over(judge: JevScript['judge'], confirm: string, say: (text: string) => string = heard, line = LINE, lines: Script['lines'] = tells(PHARMACY, SCARF)) {
  const s = await rig({ judge: ANNA_TELL, lines });
  await s.session.onText(heard("Tell Anna I'm at the pharmacy."));
  await flush();
  const anna = drafts(s.events)[0];
  expect(anna).toMatchObject({ person: { chat: 's_anna' }, text: PHARMACY });
  await s.clock.advance(4_000);
  s.script.judge = judge;
  s.script.confirm = confirm;
  const mark = s.events.length;
  await s.session.onText(say(line));
  await flush();
  return { ...s, anna, mark };
}

describe('"Scrap that and text Leo ...", when confirm gives no answer', () => {
  it('heard: Leo\'s draft takes the lens, and once it is sent Anna\'s draft does not come back, is not said unsent, and cannot be sent', async () => {
    const s = await over(BOTH, NO_ANSWER);
    const leo = drafts(s.events).at(-1)!;
    expect(leo).toMatchObject({ person: { chat: 's_leo' }, text: SCARF });
    expect(kinds(s.events.slice(s.mark))).not.toContain('unsure');
    await s.session.onText(send(leo.id));
    const sent = s.events.length;
    await s.clock.advance(LIFE_MS.sent + 70_000);
    expect(drafts(s.events.slice(sent))).toEqual([]);
    expect(kinds(s.events.slice(sent))).not.toContain('lapsed');
    await s.session.onText(send(s.anna.id));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    expect(s.sends.map((x) => [x.chat, x.text])).toEqual([['s_leo', SCARF]]);
  });

  it('typed: the judge, asked on its own, reads one more message, and the draft behind goes the same way', async () => {
    const s = await over(BOTH, NO_ANSWER, typed);
    const leo = drafts(s.events).at(-1)!;
    expect(leo).toMatchObject({ person: { chat: 's_leo' }, text: SCARF });
    await s.session.onText(send(leo.id));
    const sent = s.events.length;
    await s.clock.advance(LIFE_MS.sent + 70_000);
    expect(drafts(s.events.slice(sent))).toEqual([]);
    expect(s.sends.map((x) => x.chat)).toEqual(['s_leo']);
  });

  it('Leo\'s draft swiped away instead: Anna\'s does not come back either', async () => {
    const s = await over(BOTH, NO_ANSWER);
    await s.session.onText('{"t":"drop"}');
    const dropped = s.events.length;
    await s.clock.advance(LIFE_MS.gone + 70_000);
    expect(drafts(s.events.slice(dropped))).toEqual([]);
    expect(s.sends).toEqual([]);
  });

  it(`the bar is the judge's own, ${DROP_BAR}, over the screen that only sends a line to confirm: read just under it, Anna's draft comes back`, async () => {
    expect(DROP_BAR).toBeGreaterThan(SCREEN.drops);
    const s = await over({ ...BOTH, drops: DROP_BAR - 0.01 }, NO_ANSWER);
    const leo = drafts(s.events).at(-1)!;
    expect(leo).toMatchObject({ person: { chat: 's_leo' } });
    await s.session.onText(send(leo.id));
    const sent = s.events.length;
    await s.clock.advance(LIFE_MS.sent);
    expect(drafts(s.events.slice(sent))).toEqual([{ ...s.anna, age: 4_000 + LIFE_MS.sent }]);
  });
});

describe('what leaves the draft behind to come back', () => {
  it('a line that is only one more message: "Ask Mia if she can feed the cat tonight." with no answer from confirm', async () => {
    const s = await over(ONE_MORE('s_mia'), NO_ANSWER, heard, CAT_LINE, tells(PHARMACY, CAT));
    const mia = drafts(s.events).at(-1)!;
    expect(mia).toMatchObject({ person: { chat: 's_mia' }, text: CAT });
    await s.session.onText(send(mia.id));
    const sent = s.events.length;
    await s.clock.advance(LIFE_MS.sent);
    expect(drafts(s.events.slice(sent))).toEqual([{ ...s.anna, age: 4_000 + LIFE_MS.sent }]);
  });

  it('a line that sends and asks for one more message, "Send it, and ask Mia ...", with no answer from confirm: Mia\'s draft, then Anna\'s back for a tap', async () => {
    const s = await over(SEND_AND_CAT, NO_ANSWER, heard, `Send it, and ${CAT_LINE.toLowerCase()}`, tells(PHARMACY, CAT));
    const mia = drafts(s.events).at(-1)!;
    expect(mia).toMatchObject({ person: { chat: 's_mia' }, text: CAT });
    expect(kinds(s.events.slice(s.mark))).not.toContain('sendit');
    await s.session.onText(send(mia.id));
    const sent = s.events.length;
    await s.clock.advance(LIFE_MS.sent);
    expect(drafts(s.events.slice(sent))).toEqual([{ ...s.anna, age: 4_000 + LIFE_MS.sent }]);
    expect(s.sends.map((x) => x.chat)).toEqual(['s_mia']);
  });

  it('confirm\'s own answer: when it says Leave., the judge\'s reading of a drop takes nothing back', async () => {
    const s = await over({ ...BOTH, drops: 0.95 }, 'Leave.');
    const leo = drafts(s.events).at(-1)!;
    expect(leo).toMatchObject({ person: { chat: 's_leo' } });
    await s.session.onText(send(leo.id));
    const sent = s.events.length;
    await s.clock.advance(LIFE_MS.sent);
    expect(drafts(s.events.slice(sent))).toEqual([{ ...s.anna, age: 4_000 + LIFE_MS.sent }]);
  });

  it('a new message that comes to nothing with nothing shown: Anna\'s draft never left the lens, the lens asks, and a tap still sends it', async () => {
    // Overheard and under the bar at which he asks for the words, its writer finds nothing to send.
    const s = await over({ ...BOTH, for_fidget: 0.7 }, NO_ANSWER, heard, LINE, { tell: [{ words: [`answers: none\n${PHARMACY}`] }, { words: ['Nothing to send.'] }] });
    expect(s.events.slice(s.mark)).toEqual([{ t: 'unsure', id: s.anna.id }]);
    await s.session.onText(send(s.anna.id));
    expect(s.sends.map((x) => [x.chat, x.text])).toEqual([['s_anna', PHARMACY]]);
  });
});
