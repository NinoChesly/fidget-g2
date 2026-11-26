// A message meant for two people, written while another draft waited, puts that draft behind it. After its send, the same words for
// the second person come first, once the sent card has stood: they carry on the line just sent. The draft put away comes back once
// they are sent or dropped, or, its time over by then, is said not sent once.
import { describe, expect, it } from 'vitest';
import { LIFE_MS, type ServerEvent } from '@fidget/shared';
import { DRAFT_LIFE_MS } from '../src/engine/session';
import { flush } from './fakes';
import { ANNA_TELL, ONE_MORE, PHARMACY, drafts, heard, rig, send } from './c4-rig';

const LATE = "I'm running late.";
const lapses = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'lapsed' ? [e] : []));

/** Anna's draft, heard; 4 s later "Tell Jonas and Leo I'm running late.", heard: Jonas's draft takes the lens, Anna's waits behind it. */
async function jonasOverAnna() {
  const s = await rig({ judge: ANNA_TELL, lines: { tell: [{ words: [`answers: none\n${PHARMACY}`] }, { words: [`answers: none\n${LATE}`] }] } });
  await s.session.onText(heard("Tell Anna I'm at the pharmacy."));
  await flush();
  const anna = drafts(s.events)[0];
  await s.clock.advance(4_000);
  s.script.judge = ONE_MORE('s_jonas');
  s.script.also = 's_leo';
  await s.session.onText(heard("Tell Jonas and Leo I'm running late."));
  await flush();
  const jonas = drafts(s.events).at(-1)!;
  expect(jonas).toMatchObject({ person: { chat: 's_jonas' }, text: LATE });
  await s.session.onText(send(jonas.id));
  return { ...s, anna, jonas, mark: s.events.length };
}

describe('the same words for the second person, after the send, with a draft put away behind the one sent', () => {
  it('they come once the sent card has stood, before the draft put away; once they are sent, that draft comes back', async () => {
    const s = await jonasOverAnna();
    await s.clock.advance(LIFE_MS.sent - 1);
    expect(drafts(s.events.slice(s.mark))).toEqual([]);
    await s.clock.advance(1);
    const [leo, ...rest] = drafts(s.events.slice(s.mark));
    expect(leo).toEqual({ t: 'draft', id: expect.any(String), person: expect.objectContaining({ chat: 's_leo' }), text: LATE });
    expect(rest).toEqual([]);
    await s.clock.advance(10_000);
    expect(drafts(s.events.slice(s.mark))).toEqual([leo]);
    await s.session.onText(send(leo.id));
    await s.clock.advance(LIFE_MS.sent);
    expect(drafts(s.events).at(-1)).toEqual({ ...s.anna, age: 4_000 + LIFE_MS.sent + 10_000 + LIFE_MS.sent });
    await s.session.onText(send(s.anna.id));
    expect(s.sends.map((x) => [x.chat, x.text])).toEqual([['s_jonas', LATE], ['s_leo', LATE], ['s_anna', PHARMACY]]);
  });

  it('dropped with a swipe: once the dropped card has stood, the draft put away comes back', async () => {
    const s = await jonasOverAnna();
    await s.clock.advance(LIFE_MS.sent);
    expect(drafts(s.events.slice(s.mark)).map((d) => d.person.chat)).toEqual(['s_leo']);
    await s.session.onText('{"t":"drop"}');
    await s.clock.advance(LIFE_MS.gone);
    expect(drafts(s.events).at(-1)).toEqual({ ...s.anna, age: 4_000 + LIFE_MS.sent + LIFE_MS.gone });
    expect(s.sends.map((x) => x.chat)).toEqual(['s_jonas']);
  });

  it('left alone, they wait their minute; the draft put away, whose time ran out behind them, is said not sent once', async () => {
    const s = await jonasOverAnna();
    await s.clock.advance(LIFE_MS.sent);
    expect(drafts(s.events.slice(s.mark)).map((d) => d.person.chat)).toEqual(['s_leo']);
    await s.clock.advance(DRAFT_LIFE_MS - 1);
    expect(lapses(s.events)).toEqual([]);
    await s.clock.advance(1);
    expect(lapses(s.events)).toEqual([{ t: 'lapsed', id: s.anna.id, person: s.anna.person, text: PHARMACY }]);
    await s.clock.advance(30_000);
    expect(lapses(s.events)).toHaveLength(1);
    expect(drafts(s.events.slice(s.mark)).map((d) => d.person.chat)).toEqual(['s_leo']);
    expect(s.sends.map((x) => x.chat)).toEqual(['s_jonas']);
  });
});
