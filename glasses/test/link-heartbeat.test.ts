// A link that dies without a close (the phone changed network, and no close ever comes): the app pings the server every four
// seconds, any frame from the server counts as an answer, and after two pings with nothing back it lets the socket go and opens
// another, as after a drop: a dead link is found in twelve seconds. Fakes only: sockets driven by hand. No network.
import { describe, expect, it } from 'vitest';
import { READY, app } from './app-link-rig';

const pings = (a: Awaited<ReturnType<typeof app>>, i = 0) => a.sockets[i].messages().filter((m) => m.t === 'ping').length;

describe('a link whose server falls silent', () => {
  it('is found dead in twelve seconds: the phone page stops saying it listens, and a new socket is opened half a second later', async () => {
    const a = await app((s) => { s.answers = false; });
    a.last().open();
    a.last().event(READY);
    expect(a.status()).toBe('listening');
    expect(a.c.say('Tell Mia I am ten minutes late.')).toBe(true);
    a.clock.advance(11_999);                        // two pings with nothing back, and the third is not due yet
    expect(a.sockets[0].closed).toBe(false);
    expect(a.status()).toBe('listening');
    a.clock.advance(1);
    expect(a.sockets[0].closed).toBe(true);
    expect(a.status()).not.toBe('listening');
    expect(a.sockets.length).toBe(1);
    a.clock.advance(500);                           // the wait before a new socket
    expect(a.sockets.length).toBe(2);
  });

  it('pings every four seconds while the socket is open', async () => {
    const a = await app((s) => { s.answers = false; });
    a.last().open();
    a.last().event(READY);
    a.clock.advance(3_999);
    expect(pings(a)).toBe(0);
    a.clock.advance(1);
    expect(pings(a)).toBe(1);
    a.last().event({ t: 'pong' });
    a.clock.advance(4_000);
    expect(pings(a)).toBe(2);
  });
});

describe('a link whose server answers', () => {
  it('is kept for as long as answers come, a pong or any other frame', async () => {
    const a = await app((s) => { s.answers = false; });
    const s = a.last();
    s.open();
    s.event(READY);
    for (let t = 0; t < 5 * 60_000; t += 4_000) {
      a.clock.advance(4_000);
      if ((t / 4_000) % 2 === 0) s.event({ t: 'pong' });
      else s.event({ t: 'heard', text: 'and then', final: false });
    }
    expect(a.sockets.length).toBe(1);
    expect(s.closed).toBe(false);
    expect(a.status()).toBe('listening');
  });

  it('passes no pong on to the lens', async () => {
    const a = await app();
    a.last().open();
    a.last().event(READY);
    const before = a.cards.length;
    a.last().event({ t: 'pong' });
    expect(a.cards.length).toBe(before);
  });
});
