// The check of whose voice a line is in: how the speech service's answer is read, the sound a line is cut from, and the request.
import { describe, expect, it } from 'vitest';
import { CHECK_MS, LINE_MAX_BYTES, SHARE_BAR, VoiceCheck, soundsLike } from '../src/engine/voice';
import { NOW, fakeClock, flush } from './fakes';

const word = (text: string, start: number, end: number, speaker: string | null) => ({ text, start, end, type: 'word', speaker_id: speaker });
const space = (start: number) => ({ text: ' ', start, end: start, type: 'spacing', speaker_id: 'speaker_0' });
/** An 8 s clip read by speaker_0, then the line's words from 8.6 s on, each on the speaker given. */
function answer(line: (string | null)[]) {
  const clip = [word('The', 0.4, 0.6, 'speaker_0'), space(0.6), word('north', 0.7, 1.1, 'speaker_0'), word('wind', 3.0, 3.4, 'speaker_0'), word('sun', 7.2, 7.6, 'speaker_1')];
  return [...clip, ...line.map((s, i) => word(`w${i}`, 8.6 + i * 0.3, 8.8 + i * 0.3, s))];
}

describe('soundsLike: the share of the line\'s words on the clip\'s speaker', () => {
  it(`${SHARE_BAR} or more of the line on the speaker most of the clip is on sounds like him; under it does not`, () => {
    expect(soundsLike(answer(['speaker_0', 'speaker_0', 'speaker_0']), 8)).toBe('like');
    expect(soundsLike(answer(['speaker_0', 'speaker_0', 'speaker_2']), 8)).toBe('like');           // 0.67
    expect(soundsLike(answer(['speaker_0', 'speaker_2', 'speaker_2', 'speaker_0', 'speaker_0']), 8)).toBe('like');   // 0.6
    expect(soundsLike(answer(['speaker_0', 'speaker_2']), 8)).toBe('unlike');                       // 0.5
    expect(soundsLike(answer(['speaker_1', 'speaker_1']), 8)).toBe('unlike');                       // the clip's lesser speaker is not his
  });

  it('no answer when nothing can be read: no line words, no clip words, all ids missing, or no words at all', () => {
    expect(soundsLike(answer([]), 8)).toBeNull();
    expect(soundsLike(answer([null, null]), 8)).toBeNull();
    expect(soundsLike([word('Send', 8.6, 8.9, 'speaker_0')], 8)).toBeNull();
    expect(soundsLike(undefined, 8)).toBeNull();
    expect(soundsLike('words', 8)).toBeNull();
  });

  it('a word belongs to the clip or the line by its middle, split in the half second of silence between them', () => {
    // A word that runs over the clip's end is the clip's; one whose middle is past the silence's middle is the line's.
    const words = [word('end', 7.8, 8.2, 'speaker_0'), word('send', 8.2, 8.4, 'speaker_3')];
    expect(soundsLike(words, 8)).toBe('unlike');
  });
});

const CLIP = new Uint8Array(256_000).fill(1);
const chunk = (bytes: number, fill = 2) => new Uint8Array(bytes).fill(fill);

/** A fetch that records the speech service's requests and answers each with these words, or as told. */
function speech(answers: ({ words: unknown } | { status: number } | 'hangs' | 'throws')[]) {
  const calls: { url: string; headers: Record<string, string>; form: FormData; signal: AbortSignal | undefined }[] = [];
  const f = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => { headers[k] = v; });
    calls.push({ url: String(input), headers, form: init?.body as FormData, signal: init?.signal ?? undefined });
    const a = answers.shift();
    if (a === undefined || a === 'throws') throw new TypeError('fetch failed');
    if (a === 'hangs') return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    if ('status' in a) return new Response(null, { status: a.status });
    return new Response(JSON.stringify(a), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { fetch: f as typeof fetch, calls };
}

function rig(answers: Parameters<typeof speech>[0] = []) {
  const clock = fakeClock(NOW);
  const s = speech(answers);
  const v = new VoiceCheck({ fetch: s.fetch, key: 'ek_test', now: () => clock.now().getTime(), set: clock.set, clear: clock.clear });
  return { v, clock, ...s };
}

/** A check on a bare clock the test moves by hand, for sound alone. */
function bare() {
  let t = 0;
  const v = new VoiceCheck({ fetch: speech([]).fetch, key: 'ek_test', now: () => t, set: () => 0, clear: () => {} });
  return { v, later: (ms: number) => { t += ms; } };
}

describe('VoiceCheck: the sound of a line', () => {
  it('keeps nothing while no voice is taught', async () => {
    const { v, clock } = rig();
    v.heard('self', chunk(3200));
    await clock.advance(100);
    expect(v.cut('self')).toBeNull();
    expect(v.taught).toBe(false);
  });

  it('cuts a line from the sound of its voice since the line before it ended, a quarter of a second earlier, and no other voice\'s', () => {
    const { v, later } = bare();
    v.teach(CLIP);
    for (let i = 0; i < 10; i += 1) { later(100); v.heard('self', chunk(3200, 1)); }   // 100 to 1000 ms
    expect(v.cut('self')?.length).toBe(32_000);                    // the first line: all it has
    later(100);
    v.heard('self', chunk(3200, 5));
    later(300);
    v.heard('other', chunk(3200, 9));
    for (let i = 0; i < 5; i += 1) { later(100); v.heard('self', chunk(3200, 6)); }
    const line = v.cut('self')!;
    // The chunks of the line before that came in its last quarter second (800 to 1000 ms), then six of this one.
    expect(line.length).toBe(9 * 3200);
    expect([...line.subarray(0, 3 * 3200)].every((b) => b === 1)).toBe(true);
    expect(line.includes(9)).toBe(false);
    expect(v.cut('other')?.length).toBe(3200);
  });

  it(`a line is at most its last ${LINE_MAX_BYTES / 32_000} seconds, and the ring holds ten`, () => {
    const { v, later } = bare();
    v.teach(CLIP);
    for (let i = 0; i < 150; i += 1) { later(100); v.heard('self', chunk(3200, i % 200)); }
    const line = v.cut('self')!;
    expect(line.length).toBe(LINE_MAX_BYTES);
    expect(line.at(-1)).toBe(149);
    expect(v.held('self')).toBe(101 * 3200);
  });

  it('forgetting the voice lets the clip and every ring go', async () => {
    const { v, clock } = rig();
    v.teach(CLIP);
    v.heard('self', chunk(3200));
    await clock.advance(100);
    v.teach(null);
    expect(v.taught).toBe(false);
    expect(v.held('self')).toBe(0);
    v.teach(CLIP);
    expect(v.cut('self')).toBeNull();
  });
});

describe('VoiceCheck: the request', () => {
  it('sends the clip, half a second of silence, the line and a fifth of silence, with speakers told apart and nothing else', async () => {
    const { v, calls } = rig([{ words: answer(['speaker_0']) }]);
    v.teach(CLIP);
    const line = chunk(64_000, 4);
    expect(await v.check(line)).toBe('like');
    expect(calls).toHaveLength(1);
    const { url, headers, form } = calls[0];
    expect(url).toBe('https://api.elevenlabs.io/v1/speech-to-text');
    expect(headers['xi-api-key']).toBe('ek_test');
    expect(form.get('model_id')).toBe('scribe_v3');
    expect(form.get('diarize')).toBe('true');
    expect(form.get('timestamps_granularity')).toBe('word');
    expect(form.get('file_format')).toBe('pcm_s16le_16');
    expect(form.get('tag_audio_events')).toBe('false');
    for (const not of ['num_speakers', 'diarization_threshold', 'use_speaker_library', 'keyterms']) expect(form.get(not)).toBeNull();
    const file = new Uint8Array(await (form.get('file') as Blob).arrayBuffer());
    expect(file.length).toBe(256_000 + 16_000 + 64_000 + 6_400);
    expect(file.subarray(0, 256_000).every((b) => b === 1)).toBe(true);
    expect(file.subarray(256_000, 272_000).every((b) => b === 0)).toBe(true);
    expect(file.subarray(272_000, 336_000).every((b) => b === 4)).toBe(true);
    expect(file.subarray(336_000).every((b) => b === 0)).toBe(true);
  });

  it('reads the answer against the clip\'s own length', async () => {
    const { v } = rig([{ words: [word('a', 1, 1.2, 'speaker_0'), word('b', 3.4, 3.6, 'speaker_1')] }]);
    v.teach(new Uint8Array(96_000));
    expect(await v.check(chunk(32_000))).toBe('unlike');
  });

  it(`gives no answer on an error, a refusal, nothing taught, or no answer within ${CHECK_MS} ms`, async () => {
    for (const a of [{ status: 500 }, { status: 401 }, 'throws', { words: 'nope' }] as const) {
      const { v } = rig([a]);
      v.teach(CLIP);
      expect(await v.check(chunk(32_000)), JSON.stringify(a)).toBeNull();
    }
    const untaught = rig([{ words: answer(['speaker_0']) }]);
    expect(await untaught.v.check(chunk(32_000))).toBeNull();
    expect(untaught.calls).toHaveLength(0);
    const { v, clock, calls } = rig(['hangs']);
    v.teach(CLIP);
    let got: unknown = 'waiting';
    void v.check(chunk(32_000)).then((r) => { got = r; });
    await clock.advance(CHECK_MS - 1);
    await flush();
    expect(got).toBe('waiting');
    await clock.advance(1);
    await flush();
    expect(got).toBeNull();
    expect(calls[0].signal?.aborted).toBe(true);
  });

  it('a refused key or balance is told, as the session rests on it', async () => {
    const refused: number[] = [];
    const clock = fakeClock(NOW);
    const s = speech([{ status: 401 }, { status: 402 }, { status: 500 }]);
    const v = new VoiceCheck({ fetch: s.fetch, key: 'ek_test', now: () => clock.now().getTime(), set: clock.set, clear: clock.clear, refused: (status) => refused.push(status) });
    v.teach(CLIP);
    for (let i = 0; i < 3; i += 1) await v.check(chunk(32_000));
    expect(refused).toEqual([401, 402]);
  });
});
