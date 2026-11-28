// The film, answered in parts. Cloudflare's static files answer a request for a range of bytes with the whole file, and Safari on
// a phone then refuses to play a video: it first asks for bytes 0 to 1 and wants "206 Partial Content" back. So the film's path
// reaches the Worker first, which reads the file from the assets and answers the range asked for.

export const FILM_PATH = '/media/film.mp4';

/** Where the Worker reads a static file from: the assets binding. */
export interface Assets { fetch(request: Request): Promise<Response> }

/**
 * The first and last byte a Range header asks for in a file of `size` bytes. null: a range the file does not have (the answer is
 * 416). undefined: no header, or not one single range of bytes (the answer is the whole file, which a server may always give).
 */
export function rangeOf(header: string | null, size: number): { start: number; end: number } | null | undefined {
  const m = header === null ? null : /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (m === null || (m[1] === '' && m[2] === '')) return undefined;
  if (m[1] === '') {
    // the last so many bytes
    const last = Number(m[2]);
    return last === 0 ? null : { start: Math.max(0, size - last), end: size - 1 };
  }
  const start = Number(m[1]);
  const end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  return start >= size || end < start ? null : { start, end };
}

/** The film, whole or the part asked for. */
export async function film(request: Request, assets: Assets): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  const whole = await assets.fetch(new Request(request.url, { method: 'GET' }));
  if (whole.status !== 200) return whole;
  const bytes = new Uint8Array(await whole.arrayBuffer());
  const headers = new Headers();
  for (const name of ['content-type', 'etag', 'cache-control', 'last-modified']) {
    const value = whole.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  headers.set('accept-ranges', 'bytes');
  const range = rangeOf(request.headers.get('range'), bytes.length);
  if (range === null) {
    headers.set('content-range', `bytes */${bytes.length}`);
    return new Response(null, { status: 416, headers });
  }
  const part = range === undefined ? bytes : bytes.subarray(range.start, range.end + 1);
  headers.set('content-length', String(part.length));
  if (range !== undefined) headers.set('content-range', `bytes ${range.start}-${range.end}/${bytes.length}`);
  return new Response(request.method === 'HEAD' ? null : part, { status: range === undefined ? 200 : 206, headers });
}
