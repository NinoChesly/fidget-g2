import { describe, expect, it } from 'vitest';
import type { Writer } from '../src/lane';
import { dimmed, playSplash, SPLASH, splashFrames, splashPage } from '../src/splash';
import { tourArt } from '../src/tour-art';
import { decodePng } from '../src/yard';
import { fakeClock } from './fake-clock';

const MENU = [{ id: 1, name: 'Off the record' }, { id: 2, name: 'Hold to talk only' }];

describe('the splash', () => {
  it('steps a grey down the lens\'s ladder as the app\'s pictures dim', () => {
    expect([1, 2, 3, 4].map((n) => dimmed(255, n))).toEqual([85, 34, 17, 0]);
    expect([1, 2, 3].map((n) => dimmed(51, n))).toEqual([34, 17, 0]);
    expect(dimmed(0, 2)).toBe(0);
    expect(dimmed(17, 0)).toBe(17);
  });

  it('has his picture, his name and the line on one page, as the design places them', () => {
    expect(splashPage(MENU)).toEqual({
      texts: [{ id: 1, name: 'sline', x: 264, y: 164, w: 240, h: 30, text: '', level: 2, z: 2, capture: true }],
      pictures: [{ id: 24, name: 'sfidget', x: 104, y: 72, w: 160, h: 134, z: 0 }, { id: 25, name: 'sname', x: 264, y: 96, w: 212, h: 110, z: 1 }],
      menu: MENU,
    });
  });

  it('makes him rise from behind his twig, lands his name in three, and flicks only his tail', async () => {
    const f = await splashFrames();
    const whole = await decodePng(tourArt.splash('fidget'));
    const name = await decodePng(tourArt.splash('name'));
    const rise = await Promise.all(f.rise.map(decodePng));
    expect(rise[2].grey).toEqual(whole.grey);
    // the twig stays where it is while he rises
    for (const r of rise) expect(r.grey.slice(130 * 160)).toEqual(whole.grey.slice(130 * 160));
    expect(rise[0].grey.slice(0, 40 * 160).every((v) => v === 0)).toBe(true);
    const lands = await Promise.all(f.name.map(decodePng));
    const lit = (g: { grey: Uint8Array; w: number }, x: number) => Array.from({ length: 100 }, (_, y) => g.grey[y * g.w + x]).some((v) => v > 0);
    expect(lit(lands[0], 40)).toBe(true);
    expect(lit(lands[0], 60)).toBe(false);
    expect(lit(lands[1], 100)).toBe(true);
    expect(lit(lands[1], 140)).toBe(false);
    expect(lands[2].grey).toEqual(name.grey);
    const flick = await decodePng(f.flick);
    for (let y = 0; y < 134; y++) {
      for (let x = 70; x < 160; x++) expect(flick.grey[y * 160 + x]).toBe(whole.grey[y * 160 + x]);
    }
    expect(flick.grey).not.toEqual(whole.grey);
  });

  it('plays as one page, then pictures and the line, and fades, in about 2.3 s on its own clock', async () => {
    const clock = fakeClock(0);
    const calls: string[] = [];
    const w: Writer = {
      page: async () => void calls.push(`page @${clock.now()}`),
      text: async (_id, name, _text, level) => void calls.push(`${name} ${level} @${clock.now()}`),
      picture: async (_id, name) => void calls.push(`${name} @${clock.now()}`),
    };
    let done = false;
    const frames = await splashFrames();
    const playing = playSplash(w, clock, MENU, Promise.resolve(frames)).then(() => (done = true));
    for (let t = 0; t < 3000 && !done; t += 10) {
      await new Promise((r) => setTimeout(r, 0));
      clock.advance(10);
    }
    await playing;
    expect(calls.map((c) => c.split(' @')[0])).toEqual([
      'page', 'sfidget', 'sfidget', 'sfidget', 'sname', 'sname', 'sname', 'sfidget', 'sfidget', 'sline 2',
      'sline 1', 'sfidget', 'sname', 'sline 0', 'sfidget', 'sname',
    ]);
    expect(SPLASH.text).toBe("Say it. I'll handle it.");
    const began = Number(calls[0].split(' @')[1]);
    expect(clock.now() - began).toBeGreaterThanOrEqual(2260);
    expect(clock.now() - began).toBeLessThan(2400);
  });
});
