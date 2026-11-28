// Whose voice a line is, by its print: cosine against each kept voice's print, a bar that rises with the sound a print stands for,
// the closest voice only, a line under a second nobody's, and an embedder that does not answer leaving it to the ear.
import { describe, expect, it } from 'vitest';
import { EMBED_MAX_SECS, EMBED_MS, LINE_MIN_SECS, NAME_BAR, NAME_GAP, PRINT_SECS_MAX, barFor, byPrint, cosine, joined, printOf, trimmed, type Embed } from '../src/engine/voiceprint';

const unit = (...xs: number[]) => { const v = Float32Array.from(xs); const n = Math.hypot(...xs); return v.map((x) => x / n); };
/** A print at this cosine to (1, 0, 0). */
const at = (c: number) => unit(c, Math.sqrt(1 - c * c), 0);
const LEO = unit(1, 0, 0);
const MIA = unit(0, 0, 1);
const voiced = (secs: number) => { const pcm = new Uint8Array(Math.round(secs * 32_000)); const v = new DataView(pcm.buffer); for (let i = 0; i < pcm.length / 2; i += 1) v.setInt16(i * 2, Math.round(6000 * Math.sin(i / 7)), true); return pcm; };
const timers = { set: (fn: () => void, ms: number) => setTimeout(fn, ms), clear: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>) };
const giving = (p: Float32Array | null): Embed => async () => p;

describe('the bar and the prints', () => {
  it('rises with the sound a print stands for: 0.55 under 6 s, 0.6 under 9 s, 0.62 from there', () => {
    expect([barFor(2), barFor(5.9), barFor(6), barFor(8.9), barFor(9), barFor(12)]).toEqual([NAME_BAR, NAME_BAR, 0.6, 0.6, 0.62, 0.62]);
  });

  it('joins two prints weighed by their seconds, length 1, standing for at most twelve seconds', () => {
    const j = joined(LEO, 3, MIA, 1);
    expect(cosine(j.print, LEO)).toBeCloseTo(3 / Math.hypot(3, 1), 5);
    expect(Math.hypot(...j.print)).toBeCloseTo(1, 5);
    expect(j.secs).toBe(4);
    expect(joined(LEO, 40, MIA, 4).secs).toBe(PRINT_SECS_MAX);
    // past the most, a new line still moves it: the old print weighs no more than twelve seconds
    expect(cosine(joined(LEO, 40, MIA, 4).print, MIA)).toBeCloseTo(4 / Math.hypot(12, 4), 5);
  });

  it('reads the embedder\'s answer as a print of length 1, and nothing else as one', () => {
    expect(Math.hypot(...printOf({ print: Array.from({ length: 192 }, (_, i) => i + 1) })!)).toBeCloseTo(1, 5);
    for (const bad of [null, {}, { print: [1, 2] }, { print: Array(192).fill('x') }, { print: Array(192).fill(0) }]) expect(printOf(bad)).toBeNull();
  });
});

describe('the silence around a line', () => {
  /** Silence, then a tone of 0.5 s, then silence: 16-bit samples. */
  function toneIn(before: number, after: number): Uint8Array {
    const pcm = new Uint8Array((before + 16_000 + after) * 2);
    const view = new DataView(pcm.buffer);
    for (let i = 0; i < 16_000; i += 1) view.setInt16((before + i) * 2, Math.round(8000 * Math.sin(i / 5)), true);
    return pcm;
  }
  it('goes before and after, all but a tenth of a second before and less than a fifth after; nothing voiced is cut', () => {
    const cut = trimmed(toneIn(32_000, 40_000));
    expect(cut.length).toBeGreaterThanOrEqual(32_000);
    expect(cut.length).toBeLessThanOrEqual(32_000 + 640 * 15);
    expect(trimmed(toneIn(0, 0)).length).toBe(32_000);
    expect(trimmed(new Uint8Array(32_000)).length).toBe(0);
  });
});

describe('whose voice a line is, by its print', () => {
  const kept = [{ id: 'leo', print: LEO, secs: 4 }, { id: 'mia', print: MIA, secs: 4 }];

  it('a line at the bar or closer is that voice, with its print and seconds; under it, a voice not kept', async () => {
    const yes = await byPrint(voiced(2), kept, giving(at(0.56)), timers.set, timers.clear);
    expect(yes).toMatchObject({ kind: 'voice', id: 'leo' });
    expect(yes.kind === 'voice' && yes.secs).toBeGreaterThan(1.9);
    expect(await byPrint(voiced(2), kept, giving(at(0.54)), timers.set, timers.clear)).toMatchObject({ kind: 'new' });
  });

  it('a voice whose print stands for more sound needs more', async () => {
    const long = [{ id: 'leo', print: LEO, secs: 10 }];
    expect(await byPrint(voiced(2), long, giving(at(0.61)), timers.set, timers.clear)).toMatchObject({ kind: 'new' });
    expect(await byPrint(voiced(2), long, giving(at(0.63)), timers.set, timers.clear)).toMatchObject({ kind: 'voice', id: 'leo' });
  });

  it('the closest voice, only when it stands clear of the next one; past two bars and not clear of either: unsure, someone', async () => {
    expect(NAME_GAP).toBe(0.1);
    const apart = [{ id: 'leo', print: LEO, secs: 4 }, { id: 'mia', print: MIA, secs: 4 }];
    expect(await byPrint(voiced(2), apart, giving(at(0.7)), timers.set, timers.clear)).toMatchObject({ kind: 'voice', id: 'leo' });
    const alike = [{ id: 'leo', print: LEO, secs: 4 }, { id: 'liam', print: at(0.95), secs: 4 }];
    expect(await byPrint(voiced(2), alike, giving(at(0.9)), timers.set, timers.clear)).toEqual({ kind: 'unsure' });
  });

  it('hears a line by its last ten seconds at most', async () => {
    let bytes = 0;
    await byPrint(voiced(14), [], async (pcm) => { bytes = pcm.length; return LEO; }, timers.set, timers.clear);
    expect(bytes).toBeLessThanOrEqual(EMBED_MAX_SECS * 32_000);
    expect(bytes).toBeGreaterThan((EMBED_MAX_SECS - 0.1) * 32_000);
  });

  it('a line with under a second of sound, once its silence is cut off, is too short to tell, and the embedder is not asked', async () => {
    let asked = 0;
    const line = new Uint8Array(96_000);
    line.set(voiced(LINE_MIN_SECS - 0.3), 32_000);
    expect(await byPrint(line, kept, async () => { asked += 1; return LEO; }, timers.set, timers.clear)).toEqual({ kind: 'short' });
    expect(asked).toBe(0);
  });

  it('an embedder that fails, gives nothing or answers late: none, for the ear to tell', async () => {
    expect(await byPrint(voiced(2), kept, async () => { throw new Error('down'); }, timers.set, timers.clear)).toEqual({ kind: 'none' });
    expect(await byPrint(voiced(2), kept, giving(null), timers.set, timers.clear)).toEqual({ kind: 'none' });
    let fire: (() => void) | null = null;
    const late = byPrint(voiced(2), kept, () => new Promise(() => {}), (fn, ms) => { expect(ms).toBe(EMBED_MS); fire = fn; return 1; }, () => {});
    await new Promise((r) => setTimeout(r, 0));
    (fire as unknown as () => void)();
    expect(await late).toEqual({ kind: 'none' });
  });

  it('with no voice kept, a line is a voice not kept', async () => {
    expect(await byPrint(voiced(2), [], giving(LEO), timers.set, timers.clear)).toMatchObject({ kind: 'new' });
  });
});
