// The wire of the voices he knows: the switch, forgetting a voice or all, the wearer's name for one, and the scripts' clock.
import { describe, expect, it } from 'vitest';
import { parseClientMessage } from '../src/protocol';

const parse = (m: unknown) => parseClientMessage(JSON.stringify(m));

describe('the voices he knows, on the wire', () => {
  it('the switch', () => {
    expect(parse({ t: 'prints', on: true })).toEqual({ t: 'prints', on: true });
    expect(parse({ t: 'prints', on: false })).toEqual({ t: 'prints', on: false });
    expect(parse({ t: 'prints', on: 'yes' })).toBeNull();
  });
  it('forget one voice by its id, or every voice', () => {
    expect(parse({ t: 'unprint', id: 'v1' })).toEqual({ t: 'unprint', id: 'v1' });
    expect(parse({ t: 'unprint' })).toEqual({ t: 'unprint' });
    expect(parse({ t: 'unprint', id: '' })).toBeNull();
    expect(parse({ t: 'unprint', id: 'x'.repeat(65) })).toBeNull();
  });
  it('the wearer names a voice: an id and a name, never an empty one', () => {
    expect(parse({ t: 'whois', id: 'v1', name: '  Leo ' })).toEqual({ t: 'whois', id: 'v1', name: 'Leo' });
    expect(parse({ t: 'whois', id: 'v1', name: '' })).toBeNull();
    expect(parse({ t: 'whois', id: 'v1', name: 'x'.repeat(61) })).toBeNull();
    expect(parse({ t: 'whois', name: 'Leo' })).toBeNull();
  });
  it('the scripts\' clock moves on by whole ms, up to a month', () => {
    expect(parse({ t: 'clock', ms: 86_400_000 })).toEqual({ t: 'clock', ms: 86_400_000 });
    for (const ms of [0, -5, 1.5, 31 * 86_400_000, '9']) expect(parse({ t: 'clock', ms })).toBeNull();
  });
});
