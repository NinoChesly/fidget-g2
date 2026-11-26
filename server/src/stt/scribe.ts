// Live speech-to-text through ElevenLabs Scribe realtime, over one WebSocket.
// The socket is handed in through `connect`, so this module runs in a Worker and in tests alike.

export interface SocketLike {
  send(data: string): void;
  close(): void;
  addEventListener(type: 'message' | 'close' | 'error', fn: (e: { data?: unknown }) => void): void;
}
export type Connect = (url: string, headers: Record<string, string>) => Promise<SocketLike>;
export interface SttOptions {
  key: string;
  keyterms: string[];
  strategy: 'vad' | 'turn_prediction' | 'manual';
  model: 'scribe_v2_realtime' | 'scribe_v3_live';
  silenceSecs: number;
}
export interface Stt { audio(pcm: Uint8Array): void; commit(): void; close(): void }

const ENDPOINT = 'wss://api.elevenlabs.io/v1/speech-to-text/realtime';
const SAMPLE_RATE = 16000;
const TERM_MAX_CHARS = 20;
const TERMS_MAX = 50;
const CHUNK = 8192;

export function scribeUrl(o: Omit<SttOptions, 'key'>): string {
  const p = new URLSearchParams();
  p.append('model_id', o.model);
  p.append('audio_format', `pcm_${SAMPLE_RATE}`);
  p.append('commit_strategy', o.strategy);
  if (o.strategy === 'vad') p.append('vad_silence_threshold_secs', String(o.silenceSecs));
  for (const term of o.keyterms) p.append('keyterms', term);
  return `${ENDPOINT}?${p.toString()}`;
}

/** Fidget's own name, then first names and full names, 20 characters at most, no duplicates (ignoring case), 50 at most. */
export function keyterms(names: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (term: string) => {
    const t = term.trim().replace(/\s+/g, ' ');
    if (!t || t.length > TERM_MAX_CHARS) return;
    const k = t.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    out.push(t);
  };
  add('Fidget');
  for (const name of names) {
    const full = name.trim().replace(/\s+/g, ' ');
    add(full.split(' ')[0] ?? '');
    add(full);
    if (out.length >= TERMS_MAX) break;
  }
  return out.slice(0, TERMS_MAX);
}

function base64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

function chunk(audio: string, commit: boolean): string {
  return JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: audio, commit, sample_rate: SAMPLE_RATE });
}

export async function openScribe(
  o: SttOptions,
  connect: Connect,
  // turn: the model's own reading of whether the speaker has finished, from 0 to 1, on each partial line of the models that
  // predict turns (scribe_v3_live); undefined for the others.
  on: { partial(text: string, turn?: number): void; final(text: string): void; error(kind: 'auth' | 'quota' | 'down'): void },
): Promise<Stt> {
  const { key, ...rest } = o;
  const sock = await connect(scribeUrl(rest), { 'xi-api-key': key });
  let open = true;

  const fail = (kind: 'auth' | 'quota' | 'down') => {
    if (!open) return;
    open = false;
    on.error(kind);
  };

  sock.addEventListener('message', (e) => {
    if (!open || typeof e.data !== 'string') return;
    let msg: unknown;
    try { msg = JSON.parse(e.data); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    const m = msg as { message_type?: unknown; text?: unknown; error?: unknown; turn_probability?: unknown };
    switch (m.message_type) {
      case 'partial_transcript': {
        const turn = typeof m.turn_probability === 'number' && m.turn_probability >= 0 && m.turn_probability <= 1 ? m.turn_probability : undefined;
        if (typeof m.text === 'string') on.partial(m.text, turn);
        return;
      }
      case 'committed_transcript':
        if (typeof m.text === 'string' && m.text.trim() !== '') on.final(m.text);
        return;
      case 'auth_error':
      case 'unaccepted_terms':
        fail('auth');
        return;
      case 'quota_exceeded':
        fail('quota');
        return;
      default:
        if (m.error !== undefined) fail('down');
    }
  });
  sock.addEventListener('close', () => fail('down'));
  sock.addEventListener('error', () => fail('down'));

  // A socket the far side is closing can throw on send before its close event arrives: that is the socket going down.
  const send = (data: string) => {
    try { sock.send(data); } catch { fail('down'); }
  };

  return {
    audio(pcm) {
      if (open && pcm.length > 0) send(chunk(base64(pcm), false));
    },
    commit() {
      if (open) send(chunk('', true));
    },
    close() {
      open = false;
      try { sock.close(); } catch { /* already closed */ }
    },
  };
}
