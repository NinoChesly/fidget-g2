// One glasses session per object: a WebSocket to the plugin in, a Session behind it,
// and a second WebSocket out to speech to text when audio comes.

import { DurableObject } from 'cloudflare:workers';
import type { ServerEvent } from '@fidget/shared';
import { Session } from './engine/session';
import type { Memory } from './memory/memory';
import { printOf, type Embed } from './engine/voiceprint';
import { numberVar, type Env } from './env';
import { FrameGate, RenewGrace, SoundGate, guardedCap } from './meter';
import { PLACE_HEADER, readPlace } from './live/place';
import { keepsUsage, standardSpeed, type UsageSink } from './usage';
import type { Connect, SocketLike, SttOptions } from './stt/scribe';
import { anthropicClient } from './writer/claude';

const STRATEGIES: ReadonlyArray<SttOptions['strategy']> = ['vad', 'turn_prediction', 'manual'];
const MODELS: ReadonlyArray<SttOptions['model']> = ['scribe_v2_realtime', 'scribe_v3_live'];

/** Opens an outbound WebSocket the Workers way: a fetch with Upgrade on the https: form of the address. */
const connect: Connect = async (url, headers) => {
  const resp = await fetch(url.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:'), {
    headers: { ...headers, Upgrade: 'websocket' },
  });
  const ws = resp.webSocket;
  if (!ws) throw Object.assign(new Error(`speech to text refused the socket (${resp.status})`), { status: resp.status });
  ws.accept();
  const socket: SocketLike = {
    // A socket that is closing throws on send; the adapter reads that as the socket going down.
    send: (data) => ws.send(data),
    close: () => {
      try { ws.close(1000); } catch { /* already closed */ }
    },
    addEventListener: (type, fn) => {
      ws.addEventListener(type, (e: Event) => fn({ data: (e as MessageEvent).data }));
    },
  };
  return socket;
};

function sttFrom(env: Env): Omit<SttOptions, 'key' | 'keyterms'> {
  const strategy = STRATEGIES.find((s) => s === env.STT_STRATEGY) ?? 'vad';
  const model = MODELS.find((m) => m === env.STT_MODEL) ?? 'scribe_v2_realtime';
  return { strategy, model, silenceSecs: numberVar(env.STT_SILENCE_SECS, 0.3) };
}

function toBytes(data: unknown): Uint8Array | null {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return null;
}

export class SessionDO extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('websocket only', { status: 426 });
    const env = this.env;
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    // Binary frames come as Blob by default under this compatibility date; the audio path needs them in order and synchronously.
    server.binaryType = 'arraybuffer';

    const meter = env.METER.getByName('meter');
    const address = request.headers.get('CF-Connecting-IP') ?? 'local';
    // A while after the session asks to be renewed, the socket closes: the lens is on its new one by then.
    const grace = new RenewGrace(
      numberVar(env.RENEW_GRACE_SECS, 45) * 1000,
      { set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) },
      () => end(),
    );
    const emit = (e: ServerEvent): void => {
      try { server.send(JSON.stringify(e)); } catch { /* the socket is gone */ }
      grace.saw(e);
    };
    // A server that keeps its usage tells the meter of each of Jev's answers and each writer request; never waited for.
    const usage: UsageSink = {
      jev: (tokens) => { meter.usedJev(tokens).catch(() => { /* a total missed, never a line */ }); },
      writer: (speed, use) => { meter.usedWriter(speed, use).catch(() => { /* a total missed, never a line */ }); },
    };
    const session = new Session({
      anthropic: anthropicClient(env.ANTHROPIC_API_KEY),
      jevKey: env.TYPESAFE_API_KEY,
      // Called unbound: a Worker's global fetch fails when called as a method of another object.
      fetch: (input, init) => fetch(input, init),
      emit,
      now: () => new Date(),
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
      newId: () => crypto.randomUUID(),
      sampleOff: env.SAMPLE_OFF === '1' || env.SAMPLE_OFF === 'true',
      callBudget: numberVar(env.CALL_BUDGET, 9000),
      hedgeMs: numberVar(env.HEDGE_MS, 900),
      jevAllowed: guardedCap((tokens) => meter.jev(address, tokens)),
      audioAllowed: guardedCap((secs) => meter.audio(address, secs)),
      claudeAllowed: guardedCap((tokens) => meter.claude(address, tokens)),
      sampleSpent: () => meter.spent(address),
      streamsMax: numberVar(env.CLAUDE_STREAMS_PER_SESSION, 1000),
      connect,
      sttKey: env.ELEVENLABS_API_KEY,
      stt: sttFrom(env),
      earlyCatch: env.EARLY_CATCH !== '0',
      turnBar: numberVar(env.TURN_BAR, 0.4),
      scores: env.SCORES === '1',
      voiceSend: env.VOICE_SEND !== '0',
      suggestOnArrival: env.SUGGEST_ON_ARRIVAL !== '0',
      voiceRescue: env.VOICE_RESCUE !== '0',
      memory: (id) => env.MEMORY.getByName(id) as unknown as Memory,
      ...embedderOf(env),
      keepAlive: (work) => this.ctx.waitUntil(work),
      place: readPlace(request.headers.get(PLACE_HEADER)),   // live-answers: set by the Worker from request.cf
      ...(keepsUsage(env.USAGE) ? { usage } : {}),
      ...(standardSpeed(env.WRITER_SPEED) ? { standardSpeed: true } : {}),
    });

    // Never awaited one after another: a `send` or `drop` must not wait behind a running turn. Text frames and sound past the
    // socket's bounds are dropped.
    const frames = new FrameGate(numberVar(env.TEXT_FRAMES_PER_MINUTE, 120));
    const sound = new SoundGate(numberVar(env.AUDIO_BYTES_PER_SECOND, 64_000), numberVar(env.AUDIO_BURST_SECS, 4));
    server.addEventListener('message', (e: MessageEvent) => {
      if (typeof e.data === 'string') {
        if (!frames.allow(e.data, Date.now())) return;
        session.onText(e.data).catch(() => emit({ t: 'error', kind: 'engine' }));
        return;
      }
      const pcm = toBytes(e.data);
      if (!pcm || !sound.allow(pcm.byteLength, Date.now())) return;
      try { session.onAudio(pcm); } catch { emit({ t: 'error', kind: 'speech' }); }
    });
    // Once, however the socket ends: the session closes, and the meter lets go of the place the Worker held for it.
    let ended = false;
    const end = (): void => {
      if (ended) return;
      ended = true;
      grace.end();
      session.close();
      try { server.close(1000); } catch { /* already closed */ }
      meter.closed(this.ctx.id.toString()).catch(() => { /* the meter lets an old place go by itself */ });
    };
    server.addEventListener('close', end);
    server.addEventListener('error', end);

    return new Response(null, { status: 101, webSocket: client });
  }
}

/**
 * A line's print, from Fidget's embedder: a plain local one at EMBED_URL in local work, else one of the EMBEDDERS (2 by default)
 * containers, picked at random. None (each line is then someone's) when neither is there, or when it does not answer.
 */
function embedderOf(env: Env): { embed?: Embed; wakeEmbedder?: () => void } {
  const url = env.EMBED_URL;
  const pool = env.EMBEDDER;
  if (!url && !pool) return {};
  const many = Math.max(1, Math.min(8, numberVar(env.EMBEDDERS, 2)));
  return {
    // Each embedder is woken in the background, so the first line of the session pays no cold start.
    ...(pool ? { wakeEmbedder: () => { for (let i = 0; i < many; i += 1) void pool.getByName(`embedder-${i}`).fetch('http://embedder/wake', { method: 'POST' }).catch(() => {}); } } : {}),
    embed: async (pcm) => {
      const body = pcm.slice().buffer as ArrayBuffer;
      const res = url
        ? await fetch(new URL('/embed', url), { method: 'POST', body })
        : await pool!.getByName(`embedder-${Math.floor(Math.random() * many)}`).fetch('http://embedder/embed', { method: 'POST', body });
      if (!res.ok) return null;
      return printOf(await res.json());
    },
  };
}
