// The app's ping: the server answers every one with a pong, before its hello is handled too, so the app can tell a link that
// lives from one that died without a close. Fakes only. No network.
import { describe, expect, it } from 'vitest';
import { parseClientMessage } from '@fidget/shared';
import { fakeAnthropic, flush } from './fakes';
import { rig } from './session-rig';

describe('a ping from the app', () => {
  it('is a message the protocol knows', () => {
    expect(parseClientMessage('{"t":"ping"}')).toEqual({ t: 'ping' });
  });

  it('is answered with a pong, every time', async () => {
    const s = await rig({ anthropic: fakeAnthropic([{ words: [] }]) });
    const mark = s.events.length;
    await s.session.onText('{"t":"ping"}');
    await s.session.onText('{"t":"ping"}');
    await flush();
    expect(s.events.slice(mark)).toEqual([{ t: 'pong' }, { t: 'pong' }]);
  });

  it('is answered before the session has said hello', async () => {
    const s = await rig({ anthropic: fakeAnthropic([{ words: [] }]), hello: false });
    await s.session.onText('{"t":"ping"}');
    expect(s.events).toEqual([{ t: 'pong' }]);
  });
});
