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
});
