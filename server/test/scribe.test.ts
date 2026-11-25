import { describe, expect, it } from 'vitest';
import { keyterms, openScribe, scribeUrl, type SocketLike, type SttOptions } from '../src/stt/scribe';

type Listener = (e: { data?: unknown }) => void;

function fakeSocket() {
  const listeners: Record<string, Listener[]> = {};
  const sock = {
    sent: [] as string[],
    closed: 0,
    send(data: string) { sock.sent.push(data); },
    close() { sock.closed += 1; },
    addEventListener(type: 'message' | 'close' | 'error', fn: Listener) { (listeners[type] ??= []).push(fn); },
    fire(type: 'message' | 'close' | 'error', data?: unknown) { for (const fn of listeners[type] ?? []) fn({ data }); },
    message(obj: unknown) { sock.fire('message', JSON.stringify(obj)); },
  };
  return sock satisfies SocketLike & Record<string, unknown>;
}

const OPTS: SttOptions = { key: 'ek', keyterms: ['Mia'], strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 };

const noop = { partial() {}, final() {}, error() {} };

function recorder() {
  const got: string[] = [];
  return {
    got,
    on: {
      partial: (t: string) => got.push(`partial:${t}`),
      final: (t: string) => got.push(`final:${t}`),
      error: (k: 'auth' | 'quota' | 'down') => got.push(`error:${k}`),
    },
  };
}

describe('scribe', () => {
  it('builds the address', () => {
    expect(scribeUrl({ keyterms: ['Mia', 'Mia Korhonen'], strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.5 }))
      .toBe('wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&audio_format=pcm_16000&commit_strategy=vad&vad_silence_threshold_secs=0.5&keyterms=Mia&keyterms=Mia+Korhonen');
    expect(scribeUrl({ keyterms: [], strategy: 'manual', model: 'scribe_v2_realtime', silenceSecs: 0.5 })).not.toContain('vad_silence');
  });

  it('makes speech hints from names', () => {
    expect(keyterms(['Mia Korhonen', 'mia korhonen', 'Aleksanteri Wolfeschlegelstein'])).toEqual(['Fidget', 'Mia', 'Mia Korhonen', 'Aleksanteri']);
    expect(keyterms([])).toEqual(['Fidget']);
  });

  it('keeps at most 50 speech hints', () => {
    const names = Array.from({ length: 40 }, (_, i) => `Name${i} Last${i}`);
    expect(keyterms(names)).toHaveLength(50);
  });

  it('sends audio as base64 chunks and a commit as an empty chunk', async () => {
    const sock = fakeSocket();
    const stt = await openScribe(OPTS, async (url, headers) => { expect(headers['xi-api-key']).toBe('ek'); expect(url).toContain('keyterms=Mia'); return sock; }, noop);
    stt.audio(new Uint8Array([1, 2, 3, 4]));
    stt.commit();
    expect(sock.sent.map((s) => JSON.parse(s))).toEqual([
      { message_type: 'input_audio_chunk', audio_base_64: 'AQIDBA==', commit: false, sample_rate: 16000 },
      { message_type: 'input_audio_chunk', audio_base_64: '', commit: true, sample_rate: 16000 },
    ]);
  });

  it('encodes a large frame the same way Node does', async () => {
    const sock = fakeSocket();
    const stt = await openScribe(OPTS, async () => sock, noop);
    const pcm = new Uint8Array(20_000).map((_, i) => (i * 7) % 256);
    stt.audio(pcm);
    expect(JSON.parse(sock.sent[0]!).audio_base_64).toBe(Buffer.from(pcm).toString('base64'));
  });

  it('hands over partial and committed text and skips an empty commit', async () => {
    const sock = fakeSocket();
    const r = recorder();
    await openScribe(OPTS, async () => sock, r.on);
    sock.message({ message_type: 'session_started', session_id: 'x' });
    sock.message({ message_type: 'partial_transcript', text: 'Tell Mia' });
    sock.message({ message_type: 'committed_transcript', text: '' });
    sock.message({ message_type: 'committed_transcript', text: 'Tell Mia hi.' });
    expect(r.got).toEqual(['partial:Tell Mia', 'final:Tell Mia hi.']);
  });

  it('hands over the model\'s reading of whether the speaker has finished, when a partial carries one in range', async () => {
    const sock = fakeSocket();
    const turns: (number | undefined)[] = [];
    await openScribe(OPTS, async () => sock, { partial: (_t, turn) => { turns.push(turn); }, final: () => {}, error: () => {} });
    sock.message({ message_type: 'partial_transcript', text: 'What did Anna ask me', turn_probability: 0 });
    sock.message({ message_type: 'partial_transcript', text: 'What did Anna ask me to bring?', turn_probability: 0.53 });
    sock.message({ message_type: 'partial_transcript', text: 'Tell Mia' });
    sock.message({ message_type: 'partial_transcript', text: 'Tell Mia hi', turn_probability: 1.4 });
    sock.message({ message_type: 'partial_transcript', text: 'Tell Mia hi', turn_probability: '0.9' });
    expect(turns).toEqual([0, 0.53, undefined, undefined, undefined]);
  });

  it('names the error', async () => {
    const cases: [unknown, string][] = [
      [{ message_type: 'auth_error', error: 'bad key' }, 'error:auth'],
      [{ message_type: 'unaccepted_terms', error: 'terms' }, 'error:auth'],
      [{ message_type: 'quota_exceeded', error: 'quota' }, 'error:quota'],
      [{ message_type: 'input_error', error: 'x' }, 'error:down'],
    ];
    for (const [msg, want] of cases) {
      const sock = fakeSocket();
      const r = recorder();
      await openScribe(OPTS, async () => sock, r.on);
      sock.message(msg);
      expect(r.got).toEqual([want]);
    }
    const sock = fakeSocket();
    const r = recorder();
    await openScribe(OPTS, async () => sock, r.on);
    sock.fire('close');
    expect(r.got).toEqual(['error:down']);
  });

  it('reports one error, and none after it was closed on purpose', async () => {
    const sock = fakeSocket();
    const r = recorder();
    const stt = await openScribe(OPTS, async () => sock, r.on);
    sock.message({ message_type: 'quota_exceeded', error: 'quota' });
    sock.fire('close');
    expect(r.got).toEqual(['error:quota']);

    const sock2 = fakeSocket();
    const r2 = recorder();
    const stt2 = await openScribe(OPTS, async () => sock2, r2.on);
    stt2.close();
    sock2.fire('close');
    stt2.audio(new Uint8Array([1]));
    expect(r2.got).toEqual([]);
    expect(sock2.closed).toBe(1);
    expect(sock2.sent).toEqual([]);
    void stt;
  });

  it('reads a send that throws as the socket going down, once', async () => {
    const sock = fakeSocket();
    sock.send = () => { throw new Error('closing'); };
    const r = recorder();
    const stt = await openScribe(OPTS, async () => sock, r.on);
    expect(() => stt.audio(new Uint8Array([1, 2]))).not.toThrow();
    expect(() => stt.commit()).not.toThrow();
    expect(r.got).toEqual(['error:down']);
  });
});
