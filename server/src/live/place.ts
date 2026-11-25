// Where the wearer roughly is: the city Cloudflare's network gives the connection a session opens on (`request.cf`). A city, not a
// street. The Worker reads it when the session's WebSocket opens and hands it to the session's object in a header it sets itself,
// so it never rests on whether a forwarded request keeps its `cf`. It lives in that session's memory only: never stored, never logged.

export interface Place {
  city: string | null;
  region: string | null;
  country: string | null;   // the country's name in English, as "New Zealand"
  lat: number;
  lon: number;
}

/** The header the Worker sets on the request it hands to the session's object. A client's own is always replaced or removed. */
export const PLACE_HEADER = 'X-Fidget-Place';

const NAME_MAX = 60;

/** A name from Cloudflare's data: printable, one line, at most 60 characters; null when there is none. */
function nameOf(x: unknown): string | null {
  if (typeof x !== 'string') return null;
  const s = x.replace(/[\p{C}]/gu, ' ').replace(/\s+/g, ' ').trim();
  return s === '' ? null : s.slice(0, NAME_MAX);
}

function coordOf(x: unknown, max: number): number | null {
  const n = typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : Number.NaN;
  return Number.isFinite(n) && Math.abs(n) <= max ? n : null;
}

/** "NZ" as "New Zealand"; the code itself when the runtime has no name for it. */
export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

/** The rough place in `request.cf`, or null when it has no coordinates (a test, or a connection Cloudflare could not place). */
export function placeOf(cf: unknown): Place | null {
  if (typeof cf !== 'object' || cf === null) return null;
  const c = cf as Record<string, unknown>;
  const lat = coordOf(c.latitude, 90);
  const lon = coordOf(c.longitude, 180);
  if (lat === null || lon === null) return null;
  const code = nameOf(c.country);
  return { city: nameOf(c.city), region: nameOf(c.region), country: code === null ? null : nameOf(countryName(code)), lat, lon };
}

/** The header's value: JSON, URI-encoded, since a city may hold letters a header cannot. */
export function placeHeader(p: Place): string {
  return encodeURIComponent(JSON.stringify(p));
}

/** The request the session's object is handed: any place header a client sent is gone, and the place of `cf` is set when it has one. */
export function handOver(request: Request, cf: unknown): Request {
  const headers = new Headers(request.headers);
  headers.delete(PLACE_HEADER);
  const place = placeOf(cf);
  if (place) headers.set(PLACE_HEADER, placeHeader(place));
  return new Request(request, { headers });
}

/** The place the Worker handed over, or null when there is none or it does not read whole. */
export function readPlace(value: string | null): Place | null {
  if (value === null || value === '') return null;
  let x: unknown;
  try {
    x = JSON.parse(decodeURIComponent(value));
  } catch {
    return null;
  }
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return null;
  const p = x as Record<string, unknown>;
  const lat = coordOf(p.lat, 90);
  const lon = coordOf(p.lon, 180);
  if (lat === null || lon === null) return null;
  return { city: nameOf(p.city), region: nameOf(p.region), country: nameOf(p.country), lat, lon };
}

/** The place in words, from the city out, as "Wellington, Wellington Region, New Zealand"; null when it has no name at all. */
export function placeWords(p: Place): string | null {
  const parts = [p.city, p.region, p.country].filter((s): s is string => s !== null);
  const once = parts.filter((s, i) => parts.indexOf(s) === i);   // a city-state's city and region can be one name
  return once.length === 0 ? null : once.join(', ');
}
