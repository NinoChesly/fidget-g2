// Drafts put away. A new message's draft that takes the place of the one that waited puts that one behind it: it comes back, as
// it was first shown, for the rest of its minute, once the new one is sent or dropped. Several put away come back in turn.
import { describe, expect, it } from 'vitest';
import { LIFE_MS, readMs } from '@fidget/shared';
import { flush } from './fakes';
import { ANNA_TELL, CAT, CAT_LINE, ONE_MORE, PHARMACY, SCARF, SCRAP, TELLS, catOverAnna, drafts, heard, kinds, rig, send, typed, type Line } from './c4-rig';

describe('a new message\'s draft in place of the one that waited: that one comes back once the new one is sent or dropped', () => {
  it('sent: once its card has had its time, the draft it took the place of, as first shown, for the rest of its minute, and a tap sends it', async () => {
    const s = await catOverAnna();
    await s.clock.advance(5_000);
    expect(drafts(s.events.slice(s.mark))).toEqual([]);
    await s.session.onText(send(s.mia.id));
    expect(kinds(s.events.slice(s.mark))).toEqual(['sending', 'sent']);
    const sent = s.events.length;
    await s.clock.advance(LIFE_MS.sent - 1);
    expect(drafts(s.events.slice(sent))).toEqual([]);
    await s.clock.advance(1);
    expect(drafts(s.events.slice(sent))).toEqual([{ ...s.anna, age: 4_000 + 5_000 + LIFE_MS.sent }]);
    await s.session.onText(send(s.anna.id));
    expect(s.sends.map((x) => [x.chat, x.text])).toEqual([['s_mia', CAT], ['s_anna', PHARMACY]]);
  });

  it('dropped with a swipe: once the dropped card has had its time, the same', async () => {
    const s = await catOverAnna();
    await s.session.onText('{"t":"drop"}');
    expect(s.events.slice(s.mark)).toEqual([{ t: 'dismiss', why: 'dropped' }]);
    await s.clock.advance(LIFE_MS.gone - 1);
    expect(drafts(s.events.slice(s.mark))).toEqual([]);
    await s.clock.advance(1);
    expect(drafts(s.events.slice(s.mark))).toEqual([{ ...s.anna, age: 4_000 + LIFE_MS.gone }]);
    await s.session.onText(send(s.anna.id));
    expect(s.sends.map((x) => x.chat)).toEqual(['s_anna']);
  });

  it('scratched by voice: the same, and each scratch takes its own draft\'s line back out of the talk', async () => {
    const s = await catOverAnna();
    expect(s.session.talk.all().map((l) => l.text)).toEqual(["Tell Anna I'm at the pharmacy.", CAT_LINE]);
    s.script.judge = SCRAP;
    s.script.confirm = 'Drop.';
    await s.session.onText(heard('Scrap that.'));
    await flush();
    expect(s.events.slice(s.mark)).toEqual([{ t: 'dismiss', why: 'scratched' }]);
    expect(s.session.talk.all().map((l) => l.text)).toEqual(["Tell Anna I'm at the pharmacy."]);
    await s.clock.advance(LIFE_MS.gone);
    expect(drafts(s.events.slice(s.mark))).toEqual([{ ...s.anna, age: 4_000 + LIFE_MS.gone }]);
    await s.session.onText(heard('Scrap that.'));
    await flush();
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'scratched' });
    expect(s.session.talk.all()).toEqual([]);
    await s.clock.advance(LIFE_MS.gone + 5_000);
    expect(drafts(s.events.slice(s.mark))).toHaveLength(1);
    expect(s.sends).toEqual([]);
  });

  it('while the new one waits, nothing of the one behind it shows, and a send of it is refused', async () => {
    const s = await catOverAnna();
    await s.clock.advance(30_000);
    expect(drafts(s.events.slice(s.mark))).toEqual([]);
    await s.session.onText(send(s.anna.id));
    expect(s.events.at(-1)).toEqual({ t: 'dismiss', why: 'dropped' });
    expect(s.sends).toEqual([]);
  });

  it('two put away in turn: each comes back once the one in front of it has gone, the newest first', async () => {
    const s = await catOverAnna();
    await s.clock.advance(3_000);
    s.script.judge = ONE_MORE('s_leo');
    await s.session.onText(heard('Tell Leo I found his scarf.'));
    await flush();
    const leo = drafts(s.events).at(-1)!;
    expect(leo).toMatchObject({ person: { chat: 's_leo' }, text: SCARF });
    await s.session.onText(send(leo.id));
    await s.clock.advance(LIFE_MS.sent);
    expect(drafts(s.events).at(-1)).toEqual({ ...s.mia, age: 3_000 + LIFE_MS.sent });
    await s.session.onText(send(s.mia.id));
    await s.clock.advance(LIFE_MS.sent);
    expect(drafts(s.events).at(-1)).toEqual({ ...s.anna, age: 4_000 + 3_000 + 2 * LIFE_MS.sent });
    await s.session.onText(send(s.anna.id));
    await s.clock.advance(LIFE_MS.sent + 10_000);
    expect(s.sends.map((x) => x.chat)).toEqual(['s_leo', 's_mia', 's_anna']);
    expect(drafts(s.events.slice(s.mark)).map((d) => d.id)).toEqual([leo.id, s.mia.id, s.anna.id]);
  });

  it('a question over the new one puts it away in front: after the answer, the new one; after its send, the one behind', async () => {
    const MEET = 'By the station clock, today at 17:40.';
    const s = await catOverAnna({ scan: { 'Meet by the station clock at 17:40': 0.95 }, lines: { ...TELLS, ask: [{ words: [`from: 1\n${MEET}`] }] } });
    await s.clock.advance(2_000);
    s.script.judge = { for_fidget: 0.98, verb: 'ask', person: 's_jonas', sends: 0.05, drops: 0.05, edits: 0.05 };
    await s.session.onText(typed('What time did Jonas say to meet?'));
    await flush();
    expect(s.events.at(-1)).toMatchObject({ t: 'answer', text: MEET });
    const answered = readMs([MEET]) + 1_000;
    await s.clock.advance(answered);
    expect(drafts(s.events.slice(s.mark))).toEqual([{ ...s.mia, age: 2_000 + answered }]);
    await s.session.onText(send(s.mia.id));
    await s.clock.advance(LIFE_MS.sent);
    expect(drafts(s.events.slice(s.mark))).toEqual([{ ...s.mia, age: 2_000 + answered }, { ...s.anna, age: 4_000 + 2_000 + answered + LIFE_MS.sent }]);
  });

  it('a new message that waits comes once every draft put away has gone, never over one', async () => {
    const SQUASH = 'Are you still up for squash at five?';
    const s = await catOverAnna({ hello: { picked: 'all', arrived: true, arrive: { chat: 's_leo', text: SQUASH, afterMs: 6_000 } } });
    await s.clock.advance(10_000);
    expect(kinds(s.events.slice(s.mark))).not.toContain('incoming');
    await s.session.onText(send(s.mia.id));
    await s.clock.advance(LIFE_MS.sent);
    // Back, with who wrote meanwhile named on it once its time to read is over, which it already is.
    expect(drafts(s.events.slice(s.mark)).filter((d) => d.age !== undefined)).toEqual([{ ...s.anna, age: 4_000 + 10_000 + LIFE_MS.sent }]);
    expect(drafts(s.events).at(-1)).toMatchObject({ id: s.anna.id, wrote: [{ chat: 's_leo' }] });
    await s.clock.advance(5_000);
    expect(kinds(s.events.slice(s.mark))).not.toContain('incoming');
    await s.session.onText(send(s.anna.id));
    await s.clock.advance(LIFE_MS.sent + 1);
    const incoming = s.events.slice(s.mark).flatMap((e) => (e.t === 'incoming' ? [e.message.text] : []));
    expect(incoming[0]).toBe(SQUASH);
  });

  it('going off the record from the menu lets every draft put away go', async () => {
    const s = await catOverAnna();
    await s.session.onText('{"t":"record","off":true}');
    await s.session.onText('{"t":"record","off":false}');
    await s.session.onText(send(s.mia.id));
    await s.clock.advance(LIFE_MS.sent + 10_000);
    expect(drafts(s.events.slice(s.mark))).toEqual([]);
  });
});

describe('a draft written again, or written to someone else instead, takes the place of the one that waited for good', () => {
  const LATE = "I'm ten minutes late.";
  const TWENTY = "I'm twenty minutes late.";
  async function miaWaits(lines: Line[], confirm: string) {
    const s = await rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, lines: { tell: lines }, confirm });
    await s.session.onText(typed("Tell Mia I'm ten minutes late."));
    const d = drafts(s.events)[0];
    expect(d).toMatchObject({ text: LATE });
    return { ...s, d };
  }

  it('a change: once the changed draft is sent, the old one never comes back', async () => {
    const s = await miaWaits([{ words: [`answers: 10\n${LATE}`] }, { words: [`answers: 10\n${TWENTY}`] }], 'Change.');
    s.script.judge = { for_fidget: 0.75, verb: 'tell', person: 'none', edits: 0.38, sends: 0.1, drops: 0.1, new_message: 0.14 };
    await s.session.onText(heard('Make it twenty.'));
    await flush();
    const changed = drafts(s.events).at(-1)!;
    expect(changed).toMatchObject({ text: TWENTY });
    expect(changed.id).not.toBe(s.d.id);
    await s.session.onText(send(changed.id));
    await s.clock.advance(LIFE_MS.sent + 10_000);
    expect(drafts(s.events).map((d) => d.id)).toEqual([s.d.id, changed.id]);
  });

  it('the same words to someone else: once that draft is sent, the old one never comes back', async () => {
    const s = await miaWaits([{ words: [`answers: 10\n${LATE}`] }, { words: [`answers: none\n${LATE}`] }], 'Redirect.');
    s.script.judge = { for_fidget: 0.98, verb: 'tell', person: 's_anna', edits: 0.75, sends: 0.04, drops: 0.2, new_message: 0.2 };
    await s.session.onText(heard('Send it to Anna instead.'));
    await flush();
    const anna = drafts(s.events).at(-1)!;
    expect(anna).toMatchObject({ person: { chat: 's_anna' }, text: LATE });
    await s.session.onText(send(anna.id));
    await s.clock.advance(LIFE_MS.sent + 10_000);
    expect(drafts(s.events).map((d) => d.id)).toEqual([s.d.id, anna.id]);
    expect(s.sends.map((x) => x.chat)).toEqual(['s_anna']);
  });
});
