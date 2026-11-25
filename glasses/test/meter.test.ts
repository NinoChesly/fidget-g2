import { describe, expect, it } from 'vitest';
import { createMeter, levelOf } from '../src/meter';

/** 100 ms of 16 kHz 16-bit mono audio: a square wave whose RMS is `db` dBFS, or silence. */
function tenth(db: number | null): Uint8Array {
  const out = new Uint8Array(3200);
  if (db === null) return out;
  const amp = Math.round(32768 * 10 ** (db / 20));
  const view = new DataView(out.buffer);
  for (let i = 0; i < 1600; i++) view.setInt16(i * 2, i % 2 === 0 ? amp : -amp, true);
  return out;
}

describe('levelOf', () => {
  it('is 1 below -38 dBFS, 2 from -38, 3 from -27, 4 from -20 and 5 from -15', () => {
    expect(levelOf(tenth(null))).toBe(1);
    expect(levelOf(tenth(-39))).toBe(1);
    expect(levelOf(tenth(-37))).toBe(2);
    expect(levelOf(tenth(-26))).toBe(3);
    expect(levelOf(tenth(-19))).toBe(4);
    expect(levelOf(tenth(-14))).toBe(5);
    expect(levelOf(new Uint8Array(0))).toBe(1);
  });
});

describe('the meter', () => {
  function rig() {
    const frames: (string | null)[] = [];
    const meter = createMeter((frame) => frames.push(frame));
    return { frames, meter };
  }

  it('shows five dots at the hold, and nothing at the release but the end of the hold', () => {
    const { frames, meter } = rig();
    meter.hold(true);
    expect(frames).toEqual(['111']);
    meter.hold(false);
    expect(frames).toEqual(['111', null]);
  });

  it('puts the newest tenth in the middle and moves the older ones outward', () => {
    const { frames, meter } = rig();
    meter.hold(true);
    meter.audio(tenth(-30));   // 2
    meter.audio(tenth(-24));   // 3
    meter.audio(tenth(-12));   // 5
    expect(frames).toEqual(['111', '112', '123', '235']);
  });

  it('cuts audio into tenths of a second, whatever the size of the chunks', () => {
    const { frames, meter } = rig();
    meter.hold(true);
    const two = new Uint8Array(6400);
    two.set(tenth(-12), 0);
    two.set(tenth(-24), 3200);
    meter.audio(two.slice(0, 1000));
    expect(frames).toEqual(['111']);
    meter.audio(two.slice(1000));
    expect(frames).toEqual(['111', '115', '153']);
  });

  it('comes back to five dots once the voice has been quiet for half a second, and says nothing new while it stays quiet', () => {
    const { frames, meter } = rig();
    meter.hold(true);
    meter.audio(tenth(-12));
    for (let i = 0; i < 4; i++) meter.audio(tenth(null));
    expect(frames).toEqual(['111', '115', '151', '511']);
    meter.audio(tenth(null));
    expect(frames).toEqual(['111', '115', '151', '511', '111']);
    for (let i = 0; i < 4; i++) meter.audio(tenth(null));
    expect(frames).toHaveLength(5);
  });

  it('does not rest in a pause shorter than half a second', () => {
    const { frames, meter } = rig();
    meter.hold(true);
    meter.audio(tenth(-12));
    for (let i = 0; i < 4; i++) meter.audio(tenth(null));
    meter.audio(tenth(-24));
    expect(frames).toEqual(['111', '115', '151', '511', '113']);
  });

  it('hears nothing while the finger is up, and starts from five dots at the next hold', () => {
    const { frames, meter } = rig();
    meter.audio(tenth(-12));
    expect(frames).toEqual([]);
    meter.hold(true);
    meter.audio(tenth(-12));
    meter.hold(false);
    meter.audio(tenth(-12));
    meter.hold(true);
    expect(frames).toEqual(['111', '115', null, '111']);
  });
});
