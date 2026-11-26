// A draft's last seconds: the lens lets a waiting draft go at DRAFT_LENS_MS, the server at DRAFT_LIFE_MS. A message of hers, or
// who wrote, goes on the draft only while the lens still shows it; after that it waits, and her message comes as a card of its own
// when the draft goes, so she is seen on the lens, not only in today's trail.
import { describe, expect, it } from 'vitest';
import { DRAFT_LENS_MS, readMs, type ServerEvent } from '@fidget/shared';
import { DRAFT_LIFE_MS } from '../src/engine/session';
import { flush } from './fakes';
import { drafts, rig, send, typed } from './c4-rig';

const TWENTY = "I'm about twenty minutes away.";
const CLOSE = 'Actually they close at 7, can you make it by 6:30?';
const SQUASH = 'Are you still up for squash at five?';
const incoming = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'incoming' ? [e.message.text] : []));

/** The wearer's draft to Mia, typed as the session opens; one more message, from `chat`, `afterMs` after ready. */
async function draftThen(chat: string, text: string, afterMs: number) {
  const s = await rig({
    judge: { for_fidget: 0.97, verb: 'tell', person: 's_mia' }, lines: { tell: [{ words: [`answers: 10\n${TWENTY}`] }] },
    hello: { picked: 'all', arrived: true, arrive: { chat, text, afterMs } },
  });
  await s.session.onText(typed("Tell Mia I'm about twenty minutes away."));
  await flush();
  const d = drafts(s.events)[0];
  expect(d).toMatchObject({ person: { chat: 's_mia' }, text: TWENTY });
  return { ...s, d };
}

describe('her message once the lens has let her draft go', () => {
  it('does not go on the draft the lens no longer shows: once the draft goes, it comes as a card of its own', async () => {
    const s = await draftThen('s_mia', CLOSE, DRAFT_LENS_MS + 2_000);
    await s.clock.advance(DRAFT_LIFE_MS - 1);
    expect(drafts(s.events)).toEqual([s.d]);
    expect(incoming(s.events)).toEqual([]);
    await s.clock.advance(1);
    expect(incoming(s.events)).toEqual([CLOSE]);
    expect(drafts(s.events)).toEqual([s.d]);
  });

  it('one that comes with the draft still on the lens goes on it at once, as before, and is no card of its own', async () => {
    const s = await draftThen('s_mia', CLOSE, DRAFT_LENS_MS - 2_000);
    await s.clock.advance(DRAFT_LENS_MS - 2_000);
    expect(drafts(s.events)).toEqual([s.d, { ...s.d, newer: [expect.objectContaining({ text: CLOSE, mine: false })] }]);
    await s.clock.advance(30_000);
    expect(incoming(s.events)).toEqual([]);
  });

  it('the line is drawn a second before the lens lets the draft go, so the draft shown again lands while it is still there', async () => {
    const on = await draftThen('s_mia', CLOSE, DRAFT_LENS_MS - 1_001);
    await on.clock.advance(DRAFT_LIFE_MS);
    expect(drafts(on.events).at(-1)).toHaveProperty('newer');
    expect(incoming(on.events)).toEqual([]);

    const off = await draftThen('s_mia', CLOSE, DRAFT_LENS_MS - 1_000);
    await off.clock.advance(DRAFT_LIFE_MS);
    expect(drafts(off.events)).toEqual([off.d]);
    expect(incoming(off.events)).toEqual([CLOSE]);
  });

  it('a send begun in the draft\'s last seconds still goes, and her message waiting behind it comes after its card', async () => {
    const s = await draftThen('s_mia', CLOSE, DRAFT_LENS_MS + 1_000);
    await s.clock.advance(DRAFT_LENS_MS + 2_000);
    await s.session.onText(send(s.d.id));
    expect(s.sends).toEqual([{ chat: 's_mia', text: TWENTY, key: s.d.id }]);
    await s.clock.advance(3_000);
    expect(incoming(s.events)).toEqual([CLOSE]);
  });
});

describe('who wrote, once the lens has let the draft go', () => {
  it('is not named on it: the message comes as its own card once the draft goes', async () => {
    const s = await draftThen('s_leo', SQUASH, DRAFT_LENS_MS + 2_000);
    await s.clock.advance(DRAFT_LIFE_MS);
    expect(drafts(s.events)).toEqual([s.d]);
    expect(incoming(s.events)).toEqual([SQUASH]);
  });

  it('while the lens still shows it, he is named on it after its time to read, as before', async () => {
    const s = await draftThen('s_leo', SQUASH, 5_000);
    await s.clock.advance(readMs([TWENTY]) + 1_000);
    expect(drafts(s.events).at(-1)).toMatchObject({ id: s.d.id, wrote: [{ chat: 's_leo' }] });
  });
});
