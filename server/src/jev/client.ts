// A small client for TypeSafe's Jev: one POST carries a shared state and many typed questions.

export type JevQuestion =
  | { type: 'noul'; instructions: string; criteria?: { true: string; false: string } }
  | { type: 'choice'; instructions: string; criteria: Record<string, string> };

export interface Jev {
  ask(state: Record<string, unknown>, questions: Record<string, JevQuestion>, timeoutMs?: number): Promise<{ answers: Record<string, unknown>; tokens: number }>;
}

/** credit: the key was refused or the credit is spent (401, 402, 403). */
export class JevError extends Error {
  constructor(readonly kind: 'credit' | 'down' | 'timeout') { super(kind); }
}

const URL_SYSTEMONE = 'https://api.typesafe.ai/v1/systemone';
const MODEL = 'jev-latest';
const RETRY_AFTER_MS = 150;
const DEFAULT_TIMEOUT_MS = 2000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Waits, but wakes early when the signal aborts. */
function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    }
    signal.addEventListener('abort', done, { once: true });
  });
}

export function createJev(opts: { key: string; fetch: typeof fetch; onTokens?: (tokens: number) => void }): Jev {
  // Called unbound: a Worker's global fetch refuses to run with another object as `this`.
  const send = opts.fetch;
  const headers = { Authorization: `Bearer ${opts.key}`, 'Content-Type': 'application/json' };

  return {
    async ask(state, questions, timeoutMs = DEFAULT_TIMEOUT_MS) {
      const body = JSON.stringify({ model: MODEL, state, questions });
      const ctrl = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeoutMs);
      const fail = (kind: 'down' | 'credit'): JevError => new JevError(timedOut ? 'timeout' : kind);

      try {
        for (let attempt = 0; ; attempt++) {
          let res: Response;
          try {
            res = await send(URL_SYSTEMONE, { method: 'POST', headers, body, signal: ctrl.signal });
          } catch {
            if (timedOut || attempt > 0) throw fail('down');
            await pause(RETRY_AFTER_MS, ctrl.signal);
            if (timedOut) throw fail('down');
            continue;
          }

          if (res.status === 401 || res.status === 402 || res.status === 403) throw fail('credit');
          if (res.status === 429 || res.status >= 500) {
            if (attempt > 0) throw fail('down');
            await pause(RETRY_AFTER_MS, ctrl.signal);
            if (timedOut) throw fail('down');
            continue;
          }
          if (!res.ok) throw fail('down');

          let data: unknown;
          try {
            data = await res.json();
          } catch {
            throw fail('down');
          }
          if (!isRecord(data) || !isRecord(data.answers)) throw fail('down');
          const usage = isRecord(data.usage) ? data.usage : {};
          const tokens = typeof usage.input_tokens === 'number' && Number.isFinite(usage.input_tokens) ? usage.input_tokens : 0;
          opts.onTokens?.(tokens);
          return { answers: data.answers, tokens };
        }
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/** A noul answer's probability, or null when the answer is not one. */
export function noul(answer: unknown): number | null {
  if (!isRecord(answer)) return null;
  const p = answer.noul;
  return typeof p === 'number' && p >= 0 && p <= 1 ? p : null;
}

/** A choice answer's pick and the probability of that pick, or null when the answer is not one. */
export function choice(answer: unknown): { choice: string; p: number } | null {
  if (!isRecord(answer) || typeof answer.choice !== 'string' || !isRecord(answer.probabilities)) return null;
  const p = answer.probabilities[answer.choice];
  return typeof p === 'number' && p >= 0 && p <= 1 ? { choice: answer.choice, p } : null;
}
