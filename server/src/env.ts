// What the Worker and its Durable Objects are given: the bindings and vars of wrangler.jsonc, and the three secrets.

import type { Embedder } from './embedder-do';
import type { MemoryDO } from './memory/memory-do';
import type { MeterDO } from './meter-do';
import type { SessionDO } from './session-do';

export interface Env {
  SESSION: DurableObjectNamespace<SessionDO>;
  METER: DurableObjectNamespace<MeterDO>;
  MEMORY: DurableObjectNamespace<MemoryDO>;
  // Fidget's embedder, a container that gives a line's print; EMBED_URL, in local work only, names a plain local one instead
  EMBEDDER?: DurableObjectNamespace<Embedder>;
  EMBED_URL?: string;
  EMBEDDERS?: string;
  AI: Ai;
  ASSETS: Fetcher;   // the static files, for the one the Worker answers itself: the film, in parts
  SAMPLE_OFF: string;
  CALL_BUDGET: string;
  OPENS_PER_MINUTE: string;
  OPEN_SESSIONS_PER_ADDRESS: string;
  JEV_SAMPLE_TOKENS_PER_DAY: string;
  JEV_SAMPLE_TOKENS_PER_ADDRESS: string;
  CLAUDE_SAMPLE_TOKENS_PER_DAY: string;
  CLAUDE_SAMPLE_TOKENS_PER_ADDRESS: string;
  CLAUDE_STREAMS_PER_SESSION: string;
  TEXT_FRAMES_PER_MINUTE: string;
  AUDIO_BYTES_PER_SECOND: string;
  AUDIO_BURST_SECS: string;
  RENEW_GRACE_SECS: string;
  SAMPLE_AUDIO_SECS_PER_ADDRESS: string;
  SAMPLE_AUDIO_SECS_PER_DAY: string;
  STT_STRATEGY: string;
  STT_MODEL: string;
  STT_SILENCE_SECS: string;
  HEDGE_MS: string;
  EARLY_CATCH: string;
  TURN_BAR: string;
  SCORES: string;
  VOICE_SEND: string;
  SUGGEST_ON_ARRIVAL: string;
  VOICE_RESCUE: string;
  // Given at start only (wrangler dev --var), for a test server: USAGE "1" keeps what the models were used for and answers
  // GET /usage with it; WRITER_SPEED "standard" sends every writer request at standard speed.
  USAGE?: string;
  WRITER_SPEED?: string;
  VERSION?: string;   // the commit a deploy was made from; set by npm run deploy, absent in wrangler dev
  ANTHROPIC_API_KEY: string;
  TYPESAFE_API_KEY: string;
  ELEVENLABS_API_KEY: string;
}

/** A whole number from a var, or the fallback when it is missing or not a number. */
export function numberVar(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return value !== undefined && value.trim() !== '' && Number.isFinite(n) ? n : fallback;
}

/** Today's date in UTC, as 2026-11-24. */
export function utcDay(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}
