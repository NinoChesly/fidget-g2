import { describe, expect, it } from 'vitest';
import { CARRY_MAX, carryOf, parseClientMessage } from '../src/protocol';

describe('parseClientMessage', () => {
  it('accepts a sample hello', () => {
    expect(parseClientMessage('{"t":"hello","v":1,"mode":"sample","listen":"always","zone":"Europe/Helsinki"}'))
      .toEqual({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki' });
  });
  it('needs a Chesly key in account mode', () => {
    expect(parseClientMessage('{"t":"hello","v":1,"mode":"account","listen":"hold","zone":"UTC"}')).toBeNull();
    expect(parseClientMessage('{"t":"hello","v":1,"mode":"account","cheslyKey":"ck_live_0123456789abcdef0123","listen":"hold","zone":"UTC"}')).not.toBeNull();
  });
  it('refuses another version, unknown types, non-objects and bad JSON', () => {
    for (const raw of ['{"t":"hello","v":2,"mode":"sample","listen":"always","zone":"UTC"}', '{"t":"nope"}', '[]', '"x"', '{'])
      expect(parseClientMessage(raw)).toBeNull();
  });
  it('trims a typed line, refuses an empty one and one over 300 characters', () => {
    expect(parseClientMessage('{"t":"say","text":"  Tell Mia hi  "}')).toEqual({ t: 'say', text: 'Tell Mia hi' });
    expect(parseClientMessage('{"t":"say","text":"   "}')).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'say', text: 'a'.repeat(301) }))).toBeNull();
  });
  it('drops fields it does not know', () => {
    expect(parseClientMessage('{"t":"send","draft":"d1","extra":1}')).toEqual({ t: 'send', draft: 'd1' });
  });
  it('takes whose new messages may come to the lens: chat ids, or all', () => {
    expect(parseClientMessage('{"t":"people","picked":["s_mia","s_anna"]}')).toEqual({ t: 'people', picked: ['s_mia', 's_anna'] });
    expect(parseClientMessage('{"t":"people","picked":"all"}')).toEqual({ t: 'people', picked: 'all' });
    expect(parseClientMessage('{"t":"people","picked":[]}')).toEqual({ t: 'people', picked: [] });
    expect(parseClientMessage(JSON.stringify({ t: 'people', picked: Array.from({ length: 50 }, (_, i) => `c${i}`) }))).not.toBeNull();
    for (const picked of ['none', null, 3, [''], ['x'.repeat(201)], [1], Array.from({ length: 51 }, (_, i) => `c${i}`)])
      expect(parseClientMessage(JSON.stringify({ t: 'people', picked }))).toBeNull();
    expect(parseClientMessage('{"t":"people"}')).toBeNull();
  });
  it('takes on hello that the sample inbox\'s first new message has already come, and only as true', () => {
    const hello = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC' };
    expect(parseClientMessage(JSON.stringify({ ...hello, arrived: true }))).toEqual({ ...hello, arrived: true });
    for (const arrived of [false, 'yes', 1]) expect(parseClientMessage(JSON.stringify({ ...hello, arrived }))).toEqual(hello);
  });
  it('takes on hello what the session before carried over, as an opaque string of at most 16 KB, and a bad one is no carry', () => {
    const hello = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC' };
    expect(CARRY_MAX).toBe(16_384);
    expect(parseClientMessage(JSON.stringify({ ...hello, carry: '{"v":1}' }))).toEqual({ ...hello, carry: '{"v":1}' });
    expect(parseClientMessage(JSON.stringify({ ...hello, carry: 'x'.repeat(CARRY_MAX) }))).toEqual({ ...hello, carry: 'x'.repeat(CARRY_MAX) });
    // Counted in bytes: 8,193 two-byte letters are over the limit though they are fewer characters.
    for (const carry of ['', 'x'.repeat(CARRY_MAX + 1), 'é'.repeat(8_193), 3, null, ['a'], { v: 1 }, true])
      expect(parseClientMessage(JSON.stringify({ ...hello, carry }))).toEqual(hello);
    const account = { t: 'hello', v: 1, mode: 'account', cheslyKey: 'ck_live_0123456789abcdef', listen: 'hold', zone: 'UTC' };
    expect(parseClientMessage(JSON.stringify({ ...account, carry: 'c' }))).toEqual({ ...account, carry: 'c' });
  });
  it('takes on hello one more new message for the sample inbox, whole or not at all, and never on an account', () => {
    const hello = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC' };
    const arrive = { chat: 's_leo', text: 'Where are you meeting Jonas before the match?', afterMs: 25_000 };
    expect(parseClientMessage(JSON.stringify({ ...hello, arrive }))).toEqual({ ...hello, arrive });
    expect(parseClientMessage(JSON.stringify({ ...hello, arrive: { ...arrive, afterMs: 0 } }))).toEqual({ ...hello, arrive: { ...arrive, afterMs: 0 } });
    expect(parseClientMessage(JSON.stringify({ ...hello, arrive: { ...arrive, afterMs: 600_000, extra: 1 } }))).toEqual({ ...hello, arrive: { ...arrive, afterMs: 600_000 } });
    expect(parseClientMessage(JSON.stringify({ ...hello, arrive: { ...arrive, text: 'a'.repeat(300) } }))).toEqual({ ...hello, arrive: { ...arrive, text: 'a'.repeat(300) } });
    // A bad one is no arrival: the hello is still good.
    for (const bad of [
      { ...arrive, afterMs: -1 }, { ...arrive, afterMs: 600_001 }, { ...arrive, afterMs: 1.5 }, { ...arrive, afterMs: '100' },
      { ...arrive, text: '' }, { ...arrive, text: '   ' }, { ...arrive, text: 'a'.repeat(301) }, { ...arrive, chat: '' }, { ...arrive, chat: 'x'.repeat(201) },
      { text: arrive.text, afterMs: 0 }, 'arrive', null, [arrive],
    ]) expect(parseClientMessage(JSON.stringify({ ...hello, arrive: bad }))).toEqual(hello);
    const account = { t: 'hello', v: 1, mode: 'account', cheslyKey: 'ck_live_0123456789abcdef', listen: 'hold', zone: 'UTC' };
    expect(parseClientMessage(JSON.stringify({ ...account, arrive }))).toEqual(account);
  });
  it('takes on hello that the session wants no reply suggested for a new message, and only as false', () => {
    const hello = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC' };
    expect(parseClientMessage(JSON.stringify({ ...hello, suggest: false }))).toEqual({ ...hello, suggest: false });
    for (const suggest of [true, 'no', 0, null]) expect(parseClientMessage(JSON.stringify({ ...hello, suggest }))).toEqual(hello);
    const account = { t: 'hello', v: 1, mode: 'account', cheslyKey: 'ck_live_0123456789abcdef', listen: 'hold', zone: 'UTC' };
    expect(parseClientMessage(JSON.stringify({ ...account, suggest: false }))).toEqual({ ...account, suggest: false });
  });
  it('reads a carry the same way wherever it comes from', () => {
    expect(carryOf('abc')).toBe('abc');
    for (const x of [undefined, '', 'x'.repeat(CARRY_MAX + 1), 1, {}]) expect(carryOf(x)).toBeNull();
  });
  it('takes a keep: the card that is up was kept', () => {
    expect(parseClientMessage('{"t":"keep"}')).toEqual({ t: 'keep' });
  });
  it('takes a closed: the new message on the lens was swiped away', () => {
    expect(parseClientMessage('{"t":"closed"}')).toEqual({ t: 'closed' });
  });
  it('takes the same picked on hello, and leaves it out when it is not given', () => {
    const hello = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC' };
    expect(parseClientMessage(JSON.stringify({ ...hello, picked: ['s_leo'] }))).toEqual({ ...hello, picked: ['s_leo'] });
    expect(parseClientMessage(JSON.stringify({ ...hello, picked: 'all' }))).toEqual({ ...hello, picked: 'all' });
    expect(parseClientMessage(JSON.stringify(hello))).toEqual(hello);
    expect(parseClientMessage(JSON.stringify({ ...hello, picked: 'everyone' }))).toBeNull();
    const account = { t: 'hello', v: 1, mode: 'account', cheslyKey: 'ck_live_0123456789abcdef0123', listen: 'hold', zone: 'UTC', picked: ['chat_a'] };
    expect(parseClientMessage(JSON.stringify(account))).toEqual(account);
  });
  it('takes a tap on a dark lens', () => {
    expect(parseClientMessage('{"t":"now","x":1}')).toEqual({ t: 'now' });
  });
  it('takes whose voices Fidget may hear on hello, and leaves it out when it is not given', () => {
    const hello = { t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'UTC' };
    expect(parseClientMessage(JSON.stringify({ ...hello, voices: 'mine' }))).toEqual({ ...hello, voices: 'mine' });
    expect(parseClientMessage(JSON.stringify({ ...hello, voices: 'all' }))).toEqual({ ...hello, voices: 'all' });
    expect(parseClientMessage(JSON.stringify(hello))).toEqual(hello);
    for (const voices of ['everyone', null, 1]) expect(parseClientMessage(JSON.stringify({ ...hello, voices }))).toBeNull();
  });
  it('keeps whose voice a heard line is in, only for a heard line', () => {
    expect(parseClientMessage('{"t":"say","text":"How far is the moon?","heard":true,"who":"other"}')).toEqual({ t: 'say', text: 'How far is the moon?', heard: true, who: 'other' });
    expect(parseClientMessage('{"t":"say","text":"Hi","heard":true,"who":"self"}')).toEqual({ t: 'say', text: 'Hi', heard: true, who: 'self' });
    expect(parseClientMessage('{"t":"say","text":"Hi","heard":false,"who":"other"}')).toEqual({ t: 'say', text: 'Hi', heard: false });
    expect(parseClientMessage('{"t":"say","text":"Hi","who":"other"}')).toEqual({ t: 'say', text: 'Hi' });
    expect(parseClientMessage('{"t":"say","text":"Hi","heard":true,"who":"tv"}')).toBeNull();
  });
  it('takes the voice the next audio frames are in', () => {
    expect(parseClientMessage('{"t":"voice","who":"other"}')).toEqual({ t: 'voice', who: 'other' });
    expect(parseClientMessage('{"t":"voice","who":"self","x":1}')).toEqual({ t: 'voice', who: 'self' });
    for (const raw of ['{"t":"voice"}', '{"t":"voice","who":"them"}']) expect(parseClientMessage(raw)).toBeNull();
  });
  it('takes whose voices Fidget may hear', () => {
    expect(parseClientMessage('{"t":"voices","mode":"mine"}')).toEqual({ t: 'voices', mode: 'mine' });
    expect(parseClientMessage('{"t":"voices","mode":"all"}')).toEqual({ t: 'voices', mode: 'all' });
    for (const raw of ['{"t":"voices"}', '{"t":"voices","mode":"some"}']) expect(parseClientMessage(raw)).toBeNull();
  });
  it('takes the open promises the phone keeps, whole or not at all', () => {
    const pledge = {
      id: 'p1', text: 'Send Leo the deck by Friday.', mine: true, name: 'Leo',
      person: { name: 'Leo Salminen', network: 'discord', chat: 's_leo', others: 0 },
      due: '2026-11-27T09:00:00+02:00', at: '2026-11-25T14:05:00+02:00', from: 'talk',
    };
    const bare = { id: 'p2', text: 'Call mum.', mine: true, name: null, person: null, due: null, at: '2026-11-25T14:06:00+02:00', from: 'sent' };
    expect(parseClientMessage(JSON.stringify({ t: 'pledges', open: [pledge, bare] }))).toEqual({ t: 'pledges', open: [pledge, bare] });
    expect(parseClientMessage(JSON.stringify({ t: 'pledges', open: [] }))).toEqual({ t: 'pledges', open: [] });
    // unknown fields are dropped
    expect(parseClientMessage(JSON.stringify({ t: 'pledges', open: [{ ...bare, extra: 1 }] }))).toEqual({ t: 'pledges', open: [bare] });
    // one bad promise refuses the list
    for (const bad of [
      { ...bare, text: '' }, { ...bare, text: 'x'.repeat(201) }, { ...bare, mine: 'yes' }, { ...bare, from: 'dream' },
      { ...bare, due: 5 }, { ...bare, name: '' }, { ...bare, person: { name: 'Leo' } }, { ...bare, id: undefined }, 'p3', null,
    ]) {
      expect(parseClientMessage(JSON.stringify({ t: 'pledges', open: [bare, bad] }))).toBeNull();
    }
    expect(parseClientMessage(JSON.stringify({ t: 'pledges', open: Array.from({ length: 51 }, (_, i) => ({ ...bare, id: `p${i}` })) }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'pledges', open: 'all' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'pledges' }))).toBeNull();
  });

  it('takes a nudge for one promise', () => {
    expect(parseClientMessage('{"t":"nudge","id":"p1"}')).toEqual({ t: 'nudge', id: 'p1' });
    expect(parseClientMessage('{"t":"nudge"}')).toBeNull();
    expect(parseClientMessage('{"t":"nudge","id":""}')).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'nudge', id: 'x'.repeat(65) }))).toBeNull();
  });

  it('takes a hush', () => {
    expect(parseClientMessage('{"t":"hush","for":5}')).toEqual({ t: 'hush' });
  });
});
