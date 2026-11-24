// The one fake every HTTP test uses: it records each request and answers from a queue, in order.

export interface FakeCall { url: string; method: string; headers: Record<string, string>; body: string }   // header names lower-cased
export interface FakeAnswer { status?: number; json?: unknown; throws?: boolean; hangs?: boolean }            // hangs: never answers, until its signal aborts

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException('The operation was aborted.', 'AbortError');
}

export function fake(answers: FakeAnswer[]): { fetch: typeof fetch; calls: FakeCall[] } {
  const calls: FakeCall[] = [];
  const queue = [...answers];

  const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, name) => {
      headers[name.toLowerCase()] = value;
    });
    const body = init?.body == null ? '' : typeof init.body === 'string' ? init.body : String(init.body);
    calls.push({ url: urlOf(input), method: (init?.method ?? 'GET').toUpperCase(), headers, body });

    const signal = init?.signal ?? undefined;
    if (signal?.aborted) throw abortReason(signal);

    const answer = queue.shift();
    if (answer === undefined) throw new Error(`fake fetch: no answer left for call ${calls.length}`);
    if (answer.throws) throw new TypeError('fetch failed');
    if (answer.hangs) {
      return new Promise<Response>((_, reject) => {
        signal?.addEventListener('abort', () => reject(abortReason(signal)), { once: true });
      });
    }

    const status = answer.status ?? 200;
    if (answer.json === undefined) return new Response(null, { status });
    const type = status >= 400 ? 'application/problem+json' : 'application/json';
    return new Response(JSON.stringify(answer.json), { status, headers: { 'content-type': type } });
  };

  return { fetch: fakeFetch as typeof fetch, calls };
}
