// Whose voice a line in another voice is: each kept voice heard twice, its clip in two orders among the stock voices, and a name only
// when both say yes and no other kept voice does. In any doubt, nobody.
import { describe, expect, it } from 'vitest';
import { CANDIDATES_MAX, LINE_MIN_BYTES, MATCH_MS, isThem, layout, trimmed, whoseVoice, type PrintDeps } from '../src/engine/prints';
import { COHORT } from '../src/engine/cohort';

const SPEECH = 'https://api.elevenlabs.io/v1/speech-to-text';
const pcm = (bytes: number, v: number) => new Uint8Array(bytes).fill(v);
const LINE = pcm(48_000, 9);

type Span = { role: 'them' | 'other'; from: number; to: number };
/** The speech service's words for a file: two words per clip, each clip its own speaker, and the line's words on `line`'s speaker. */
function answer(spans: Span[], lineFrom: number, line: 'them' | 'other' | number | null) {
  const words = spans.flatMap((s, i) => [s.from + 0.2, s.to - 0.2].map((t) => ({ type: 'word', start: t - 0.1, end: t + 0.1, speaker_id: `speaker_${i}` })));
  const id = line === null ? null : typeof line === 'number' ? `speaker_${line}` : `speaker_${spans.findIndex((s) => s.role === line)}`;
  for (let k = 0; k < 3; k += 1) words.push({ type: 'word', start: lineFrom + 0.2 + k * 0.3, end: lineFrom + 0.4 + k * 0.3, speaker_id: id as string });
  return { words };
}

/** Where the first run of this byte value lies in a file, in seconds; null when it is not there. */
function runOf(file: Uint8Array, v: number): { from: number; to: number } | null {
  for (let i = 0; i < file.length; i += 1) {
    if (file[i] !== v || file[i + 1] !== v || file[i + 2] !== v || file[i + 3] !== v) continue;
    let j = i;
    while (j < file.length && file[j] === v) j += 1;
    if (j - i >= 3200) return { from: i / 32_000, to: j / 32_000 };
    i = j;
  }
  return null;
}

/**
 * A fake speech service. The kept voice heard is a clip of 5s, the line a run of 9s: it puts two words on the kept voice's clip
 * (speaker_0) and the line's three words on speaker_0 ('them'), on speaker_1 ('other'), or on none ('none'); or it fails.
 */
function service(says: (call: number) => 'them' | 'other' | 'fails' | 'none') {
  const calls: { bytes: number; themAt: number }[] = [];
  const fetch: typeof globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) !== SPEECH) throw new Error('unexpected');
    const form = init?.body as FormData;
    expect(form.get('model_id')).toBe('scribe_v3');
    expect(form.get('diarize')).toBe('true');
    const file = new Uint8Array(await (form.get('file') as Blob).arrayBuffer());
    const them = runOf(file, 5)!;
    const line = runOf(file, 9)!;
    calls.push({ bytes: file.length, themAt: them.from });
    const how = says(calls.length);
    if (how === 'fails') return new Response(null, { status: 500 });
    const words = [them.from + 0.2, them.to - 0.2].map((t) => ({ type: 'word', start: t - 0.1, end: t + 0.1, speaker_id: 'speaker_0' }));
    for (let k = 0; k < 3; k += 1) words.push({ type: 'word', start: line.from + 0.2 + k * 0.3, end: line.from + 0.4 + k * 0.3, speaker_id: how === 'them' ? 'speaker_0' : how === 'other' ? 'speaker_1' : (null as unknown as string) });
    return new Response(JSON.stringify({ words }), { status: 200 });
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

function deps(fetch: typeof globalThis.fetch, heard?: (b: number) => void): PrintDeps {
  return { fetch, key: 'ek', set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as never), ...(heard ? { heard } : {}) };
}

describe('reading one answer', () => {
  const { spans, lineFrom } = layout([{ role: 'them', pcm: pcm(32_000, 5) }, { role: 'other', pcm: pcm(32_000, 6) }], LINE);
  it('the line is them when every one of its words is on their clip\'s speaker and that speaker is no other clip\'s', () => {
    expect(isThem(answer(spans, lineFrom, 0).words, spans, lineFrom)).toBe(true);
    const one = answer(spans, lineFrom, 0).words.map((w, i, all) => (i === all.length - 1 ? { ...w, speaker_id: 'speaker_1' } : w));
    expect(isThem(one, spans, lineFrom)).toBe(false);
    expect(isThem(answer(spans, lineFrom, 1).words, spans, lineFrom)).toBe(false);
    expect(isThem(answer(spans, lineFrom, 7).words, spans, lineFrom)).toBe(false);
  });
  it('a speaker two clips share is nobody', () => {
    const words = answer(spans, lineFrom, 0).words.map((w) => ({ ...w, speaker_id: w.start < lineFrom ? 'speaker_0' : w.speaker_id }));
    expect(isThem(words, spans, lineFrom)).toBe(false);
  });
  it('nothing to read is no answer', () => {
    expect(isThem(null, spans, lineFrom)).toBeNull();
    expect(isThem(answer(spans, lineFrom, null).words, spans, lineFrom)).toBeNull();
    expect(isThem(answer(spans, lineFrom, 0).words.filter((w) => w.start < lineFrom), spans, lineFrom)).toBeNull();
  });
  it('lays out each clip, half a second of silence, then the line', () => {
    expect(spans).toEqual([{ role: 'them', from: 0, to: 1 }, { role: 'other', from: 1.5, to: 2.5 }]);
    expect(lineFrom).toBe(3);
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

describe('whose voice a line is', () => {
  it('both orders say yes: that voice; each order is one request with the stock voices beside it', async () => {
    const s = service(() => 'them');
    let sent = 0;
    expect(await whoseVoice(LINE, [{ id: 'leo', clip: pcm(96_000, 5) }], null, deps(s.fetch, (b) => { sent += b; }))).toBe('leo');
    expect(s.calls).toHaveLength(2);
    expect(COHORT).toHaveLength(6);
    expect(sent).toBe(s.calls.reduce((n, c) => n + c.bytes, 0));
    // First in one order, among the stock voices in the other.
    expect(s.calls.map((c) => c.themAt > 0)).toEqual([false, true]);
  });

  it('one order says no: nobody, and a voice not kept (null)', async () => {
    const s = service((call) => (call === 1 ? 'them' : 'other'));
    expect(await whoseVoice(LINE, [{ id: 'leo', clip: pcm(96_000, 5) }], null, deps(s.fetch))).toBeNull();
  });

  it('no answer from the speech service: nothing can be said', async () => {
    for (const how of ['fails', 'none'] as const) {
      const s = service(() => how);
      expect(await whoseVoice(LINE, [{ id: 'leo', clip: pcm(96_000, 5) }], null, deps(s.fetch))).toBeUndefined();
    }
  });

  it('a line that is all silence cannot be told', async () => {
    const s = service(() => 'them');
    expect(await whoseVoice(new Uint8Array(96_000), [{ id: 'leo', clip: pcm(96_000, 5) }], null, deps(s.fetch))).toBeUndefined();
    expect(s.calls).toEqual([]);
  });

  it('with no voices kept, a line long enough is a voice not kept; a short one cannot be told', async () => {
    const s = service(() => 'them');
    expect(await whoseVoice(LINE, [], null, deps(s.fetch))).toBeNull();
    expect(await whoseVoice(pcm(LINE_MIN_BYTES - 2, 9), [{ id: 'leo', clip: pcm(96_000, 5) }], null, deps(s.fetch))).toBeUndefined();
    expect(s.calls).toEqual([]);
  });

  it('two kept voices both say yes: nothing can be said', async () => {
    const s = service(() => 'them');
    // Every kept voice is a clip of 5s here, so each reads as itself.
    expect(await whoseVoice(LINE, [{ id: 'a', clip: pcm(64_000, 5) }, { id: 'b', clip: pcm(64_000, 5) }], null, deps(s.fetch))).toBeUndefined();
  });

  it('hears at most so many kept voices, the latest first', async () => {
    const s = service(() => 'other');
    const kept = Array.from({ length: CANDIDATES_MAX + 2 }, (_, i) => ({ id: `v${i}`, clip: pcm(32_000, 5) }));
    expect(await whoseVoice(LINE, kept, null, deps(s.fetch))).toBeNull();
    expect(s.calls).toHaveLength(2 * CANDIDATES_MAX);
  });

  it('an answer later than its limit is none', async () => {
    const hang = (async (_: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_r, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))))) as typeof fetch;
    const fires: (() => void)[] = [];
    const d: PrintDeps = { fetch: hang, key: 'ek', set: (fn, ms) => { expect(ms).toBe(MATCH_MS); fires.push(fn); return 1; }, clear: () => {} };
    const p = whoseVoice(LINE, [{ id: 'leo', clip: pcm(32_000, 5) }], null, d);
    while (fires.length < 2) await new Promise((r) => setTimeout(r, 0));
    for (const fn of fires) fn();
    expect(await p).toBeUndefined();
  });
});
