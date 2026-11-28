// The server rests after a provider refused its key or its balance: what the lens and the phone page say, and when the phone page
// says it no more. Fakes only: the app's controller and link over sockets driven by hand. No network.
import { describe, expect, it } from 'vitest';
import { MIA, READY, app } from './app-link-rig';

async function up() {
  const a = await app();
  a.last().open();
  a.last().event(READY);
  return a;
}

describe('a server that rests', () => {
  it('says so on the lens in three lines, and on the phone page in one, never to say it again', async () => {
    const a = await up();
    a.last().event({ t: 'catch', kind: 'tell' });
    a.last().event({ t: 'error', kind: 'resting' });
    expect(a.lens()).toEqual(['Paused', 'Fidget is resting.', 'It tries again in a few minutes.']);
    expect(a.status()).toBe('resting');
  });

  it('keeps saying it on the phone page after the card has gone, until something is written again', async () => {
    const a = await up();
    a.last().event({ t: 'error', kind: 'resting' });
    a.clock.advance(60_000);
    expect(a.lens()).toEqual(['(dark)']);
    expect(a.status()).toBe('resting');
    a.last().event({ t: 'catch', kind: 'tell' });
    a.last().event({ t: 'person', person: MIA });
    a.last().event({ t: 'words', text: "I'm ten" });
    expect(a.status()).toBe('listening');
  });

  it('is forgotten by a new session', async () => {
    const a = await up();
    a.last().event({ t: 'error', kind: 'resting' });
    a.last().event(READY);
    expect(a.status()).toBe('listening');
  });
});
