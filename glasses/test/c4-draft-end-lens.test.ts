// A draft's last seconds on the lens: it lets the draft go at DRAFT_LENS_MS, the time the server reads too, and her message the
// server held back from then comes as a card of its own, which today's trail keeps once.
import { describe, expect, it } from 'vitest';
import { DRAFT_LENS_MS, LIFE_MS, type ClientMessage, type Person, type ServerEvent } from '@fidget/shared';
import { createController } from '../src/controller';
import type { PhoneState } from '../src/phone';
import { fakeClock } from './fake-clock';

const mia: Person = { name: 'Mia Korhonen', network: 'telegram', chat: 'c-mia', others: 0 };
const TWENTY = "I'm about twenty minutes away.";
const CLOSE = { from: 'Mia Korhonen', mine: false, at: '2026-11-24T16:00:57Z', text: 'Actually they close at 7, can you make it by 6:30?' };
const DRAFT: Extract<ServerEvent, { t: 'draft' }> = { t: 'draft', id: 'd1', person: mia, text: TWENTY };

async function lens() {
  const clock = fakeClock(0);
  const written: ClientMessage[] = [];
  const phones: PhoneState[] = [];
  const c = createController({
    set: () => {}, settled: () => true, redraw: () => {}, restyle: () => {}, hold: () => {},
    session: { send: (m) => { written.push(m); return true; }, reconnect: () => {} },
    hear: () => {},
    store: { get: async () => '', set: async () => {} },
    clock, today: () => '2026-11-24', zone: 'Europe/Helsinki', exit: () => {}, phone: (s) => phones.push(s), scripted: false,
  });
  await c.start();
  c.link(true);
  c.event({ t: 'ready', v: 1, mode: 'sample', listen: 'always', voices: 'all' });
  clock.advance(1500);
  return { c, clock, written, trail: () => phones.at(-1)?.trail ?? [] };
}

describe('her message once the lens has let her draft go', () => {
  it('the draft\'s last card, then her message as a card of its own when the server lets the draft go, kept once in today\'s trail', async () => {
    const l = await lens();
    l.c.event({ t: 'catch', kind: 'tell' });
    l.c.event({ t: 'heard', text: "Tell Mia I'm about twenty minutes away.", final: true });
    l.c.event({ t: 'person', person: mia });
    l.c.event(DRAFT);
    l.clock.advance(DRAFT_LENS_MS - 1);
    expect(l.c.card()).toMatchObject({ k: 'draft', state: 'waiting' });
    l.clock.advance(1);
    expect(l.c.card()).toMatchObject({ k: 'gone', why: 'expired', text: TWENTY });
    l.clock.advance(LIFE_MS.gone);
    expect(l.c.card()).toEqual({ k: 'dark' });
    l.clock.advance(60_000 - DRAFT_LENS_MS - LIFE_MS.gone);
    l.c.event({ t: 'incoming', person: mia, message: CLOSE, gist: null });
    expect(l.c.card()).toMatchObject({ k: 'incoming', person: mia, message: CLOSE });
    expect(l.trail().filter((e) => e.kind === 'incoming')).toEqual([expect.objectContaining({ text: `Mia: ${CLOSE.text}` })]);
    expect(l.written).toEqual([]);
  });
});
