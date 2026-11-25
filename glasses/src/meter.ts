// The meter while the wearer holds: five small bars at the right end of the title line. The middle bar is the newest
// tenth of a second of the wearer's voice and the level moves outward, so a frame is fixed by the last three levels,
// written `${l2}${l1}${l0}`. Five dots ('111') is the meter at rest.

const TENTH = 3200;   // 100 ms of 16 kHz 16-bit mono, the ears' chunk
const REST_AFTER = 5;  // quiet tenths in a row before the meter rests: half a second

// From the RMS of a tenth, in dBFS. Tuned on the bench's spoken sentences: they peak at 4 and 5, and their pauses fall to 1.
const FROM = [-38, -27, -20, -15];   // levels 2, 3, 4 and 5 start here

export type MeterLevel = 1 | 2 | 3 | 4 | 5;

/** The loudness of 16-bit little-endian audio: its RMS in dBFS, -Infinity for silence or nothing. */
export function dbfs(pcm: Uint8Array): number {
  const samples = Math.floor(pcm.length / 2);
  if (samples === 0) return -Infinity;
  const view = new DataView(pcm.buffer, pcm.byteOffset, samples * 2);
  let sum = 0;
  for (let i = 0; i < samples; i++) {
    const s = view.getInt16(i * 2, true);
    sum += s * s;
  }
  const rms = Math.sqrt(sum / samples);
  return rms === 0 ? -Infinity : 20 * Math.log10(rms / 32768);
}

/** The level of a tenth of a second of 16-bit little-endian audio: 1 (quiet) to 5. */
export function levelOf(pcm: Uint8Array): MeterLevel {
  const db = dbfs(pcm);
  return (1 + FROM.filter((at) => db >= at).length) as MeterLevel;
}

/**
 * Tells `show` each new frame while a hold is on (five dots at the hold), and null at the release.
 * A frame equal to the last is not told. In a pause the level moves outward for three tenths and then stands; after half
 * a second of quiet the meter rests on five dots and says nothing more.
 */
export function createMeter(show: (frame: string | null) => void): { hold(on: boolean): void; audio(pcm: Uint8Array): void } {
  let held = false;
  let levels: MeterLevel[] = [1, 1, 1];   // l2, l1, l0
  let frame = '';
  let rest = new Uint8Array(0);
  let quiet = 0;   // quiet tenths in a row

  function tell(): void {
    const next = levels.join('');
    if (next === frame || (next === '111' && quiet < REST_AFTER)) return;
    frame = next;
    show(frame);
  }

  return {
    hold(on) {
      if (on === held) return;
      held = on;
      levels = [1, 1, 1];
      rest = new Uint8Array(0);
      frame = '';
      quiet = REST_AFTER;
      if (on) tell();
      else show(null);
    },
    audio(pcm) {
      if (!held) return;
      const all = new Uint8Array(rest.length + pcm.length);
      all.set(rest, 0);
      all.set(pcm, rest.length);
      let at = 0;
      for (; at + TENTH <= all.length; at += TENTH) {
        levels = [levels[1], levels[2], levelOf(all.subarray(at, at + TENTH))];
        quiet = levels[2] === 1 ? quiet + 1 : 0;
        tell();
      }
      rest = all.slice(at);
    },
  };
}
