// A provider that refused the key or whose balance is spent: the writer's 400 with a billing error, 401, 402 or 403; the judge's
// 401, 402 or 403; speech to text's quota or auth error. Saying the line again cannot help, so the session rests: it asks no
// provider for REST_MS on its own clock, then tries once more.

import type { StreamLike } from './writer/claude';

export const REST_MS = 5 * 60_000;

/** Whether an error a provider's client threw is a refusal of the key or of the balance, not something that may pass. */
export function isRefused(e: unknown): boolean {
  if (typeof e !== 'object' || e === null) return false;
  const status = (e as { status?: unknown }).status;
  if (status === 401 || status === 402 || status === 403) return true;
  if (status !== 400) return false;
  // The writer's 400 is a refusal only when its body says the balance or the billing is the cause.
  const body = (e as { error?: { error?: { type?: unknown; message?: unknown } } }).error?.error;
  return body?.type === 'billing_error' || (typeof body?.message === 'string' && /credit balance|billing/i.test(body.message));
}

/** Whether a status a provider answered with refuses the key or the balance. */
export function refusedStatus(status: number): boolean {
  return status === 401 || status === 402 || status === 403;
}

/** A writer request the resting session does not send: it fails at once, as a refusal, so nothing tries it again. */
export function restingStream(): StreamLike {
  const err = Object.assign(new Error('resting'), { status: 402 });
  return {
    async *[Symbol.asyncIterator]() {
      throw err;
    },
    finalMessage: () => Promise.reject(err),
  };
}

/** The same stream, telling `refused` when it fails with a refusal. */
export function watchRefusal(stream: StreamLike, refused: () => void): StreamLike {
  const told = (e: unknown): never => {
    if (isRefused(e)) refused();
    throw e;
  };
  return {
    async *[Symbol.asyncIterator]() {
      try {
        yield* stream;
      } catch (e) {
        told(e);
      }
    },
    finalMessage: () => stream.finalMessage().catch(told),
  };
}
