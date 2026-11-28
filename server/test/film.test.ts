// The film is answered in parts. Cloudflare's static files answer a request for a range of bytes with the whole file, and Safari
// on a phone then refuses to play a video: it first asks for bytes 0 to 1 and wants "206 Partial Content" back. So the film's path
// reaches the Worker, which answers the range asked for from the file.
import { describe, expect, it } from 'vitest';
import { FILM_PATH, film, rangeOf } from '../src/film';

const BYTES = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
const URL_ = `https://fidget.example${FILM_PATH}`;

function assets(status = 200): { fetch(request: Request): Promise<Response>; asked: Request[] } {
  const asked: Request[] = [];
  return {
    asked,
    fetch: async (request) => {
      asked.push(request);
      if (status !== 200) return new Response('not found', { status });
      return new Response(BYTES, { headers: { 'content-type': 'video/mp4', etag: '"abc"', 'cache-control': 'public, max-age=0, must-revalidate' } });
    },
  };
}
const get = (range?: string, method = 'GET') => new Request(URL_, { method, headers: range === undefined ? {} : { range } });
const body = async (r: Response) => new Uint8Array(await r.arrayBuffer());

describe('the bytes a Range header asks for', () => {
  it('reads a first and last byte, an open end and a suffix', () => {
    expect(rangeOf('bytes=0-1', 1000)).toEqual({ start: 0, end: 1 });
    expect(rangeOf('bytes=500-', 1000)).toEqual({ start: 500, end: 999 });
    expect(rangeOf('bytes=-100', 1000)).toEqual({ start: 900, end: 999 });
    expect(rangeOf('bytes=990-2000', 1000)).toEqual({ start: 990, end: 999 });
    expect(rangeOf(' bytes=0-0 ', 1000)).toEqual({ start: 0, end: 0 });
  });
  it('gives null for a range the file does not have, and undefined where there is no single range to read', () => {
    expect(rangeOf('bytes=1000-', 1000)).toBeNull();
    expect(rangeOf('bytes=5-2', 1000)).toBeNull();
    expect(rangeOf('bytes=-0', 1000)).toBeNull();
    expect(rangeOf(null, 1000)).toBeUndefined();
    expect(rangeOf('bytes=0-1,5-9', 1000)).toBeUndefined();
    expect(rangeOf('items=0-1', 1000)).toBeUndefined();
    expect(rangeOf('bytes=-', 1000)).toBeUndefined();
  });
});

describe('the film', () => {
  it('answers the two bytes Safari asks for first with 206, their place in the file and their length', async () => {
    const a = assets();
    const r = await film(get('bytes=0-1'), a);
    expect(r.status).toBe(206);
    expect(r.headers.get('content-range')).toBe('bytes 0-1/1000');
    expect(r.headers.get('content-length')).toBe('2');
    expect(r.headers.get('accept-ranges')).toBe('bytes');
    expect(r.headers.get('content-type')).toBe('video/mp4');
    expect(r.headers.get('etag')).toBe('"abc"');
    expect([...(await body(r))]).toEqual([0, 1]);
    // the file is asked for whole, with no range of its own
    expect(a.asked).toHaveLength(1);
    expect(a.asked[0].headers.get('range')).toBeNull();
    expect(new URL(a.asked[0].url).pathname).toBe(FILM_PATH);
  });

  it('answers a part from the middle, an open end and the last bytes', async () => {
    const mid = await film(get('bytes=300-349'), assets());
    expect(mid.headers.get('content-range')).toBe('bytes 300-349/1000');
    expect([...(await body(mid))]).toEqual([...BYTES.subarray(300, 350)]);
    const tail = await film(get('bytes=990-'), assets());
    expect(tail.status).toBe(206);
    expect(tail.headers.get('content-range')).toBe('bytes 990-999/1000');
    expect((await body(tail)).length).toBe(10);
    const last = await film(get('bytes=-5'), assets());
    expect(last.headers.get('content-range')).toBe('bytes 995-999/1000');
    expect([...(await body(last))]).toEqual([...BYTES.subarray(995)]);
  });

  it('answers the whole file, saying it takes ranges, when none is asked for or more than one is', async () => {
    for (const range of [undefined, 'bytes=0-1,5-9']) {
      const r = await film(get(range), assets());
      expect(r.status).toBe(200);
      expect(r.headers.get('accept-ranges')).toBe('bytes');
      expect(r.headers.get('content-range')).toBeNull();
      expect(r.headers.get('content-length')).toBe('1000');
      expect((await body(r)).length).toBe(1000);
    }
  });

  it('answers 416 with the file\'s size for a range past its end', async () => {
    const r = await film(get('bytes=1000-1001'), assets());
    expect(r.status).toBe(416);
    expect(r.headers.get('content-range')).toBe('bytes */1000');
  });

  it('answers a HEAD with the size and no body, passes a missing file on, and refuses other methods', async () => {
    const head = await film(get(undefined, 'HEAD'), assets());
    expect(head.status).toBe(200);
    expect(head.headers.get('content-length')).toBe('1000');
    expect(head.headers.get('accept-ranges')).toBe('bytes');
    expect((await body(head)).length).toBe(0);
    expect((await film(get('bytes=0-1'), assets(404))).status).toBe(404);
    expect((await film(get(undefined, 'POST'), assets())).status).toBe(405);
  });
});
