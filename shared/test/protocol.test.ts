import { describe, expect, it } from 'vitest';
import { parseClientMessage } from '../src/protocol';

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
  it('takes a keep: the card that is up was kept', () => {
    expect(parseClientMessage('{"t":"keep"}')).toEqual({ t: 'keep' });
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
});
