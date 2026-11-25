// The weather where the wearer roughly is, from MET Norway's Locationforecast 2.0 (api.met.no). Chosen by its terms: free for any
// use, commercial use included, under CC BY 4.0, with no key, and global. Those terms ask every client to say who it is in the
// User-Agent (the app's name and a public address, never a person's email), never to ask again before the Expires the service
// gave, to send If-Modified-Since, and to send at most four decimals of a place: here two, about a kilometre, since the place is
// only a city anyway. The forecast lives in the session's memory only, never stored or logged.

import type { Place } from './place';

export const MET_URL = 'https://api.met.no/weatherapi/locationforecast/2.0/compact';
export const USER_AGENT = 'Fidget-G2/1.0 https://fidget-g2.fidget-server.workers.dev';

const HOUR_MS = 3_600_000;
const STALE_MS = 3 * HOUR_MS;    // a forecast whose newest step is older than this says nothing of now
const SLOT_HOURS = 3;            // the steps of the hour-by-hour lines a writer reads
const WET_MM = 0.1;              // an hour with at least this much rain or snow is a wet one

/** One step of the forecast: the temperature and wind at `at`, and the sky and rain or snow (mm) of the step after it. */
export interface Step { at: number; hours: number; temp: number | null; wind: number | null; sky: string | null; rain: number | null }

/** What one fetch brought: the steps, oldest first, and what the service said of asking again. */
export interface Forecast { steps: Step[]; expires: number | null; modified: string | null }

/** One block of a day, `SLOT_HOURS` long: the temperature as it starts, its sky, and the rain or snow over it (mm). */
export interface Slot { hour: string; temp: number | null; sky: string | null; rain: number }

/** A stretch of one day: its low and high, its rain or snow in all, when it is wet, and its blocks. */
export interface DayPart { low: number; high: number; rain: number; wet: { from: string; to: string; skies: string[] } | null; slots: Slot[] }

export interface WeatherFacts {
  now: { hour: string; temp: number; sky: string | null; wind: number | null; rain: number | null };
  rest: DayPart | null;                        // from now to midnight on the wearer's clock
  tomorrow: (DayPart & { day: string }) | null;
}

// ---- the sky in words ----

const PLAIN: Record<string, string> = { clearsky: 'clear sky', fair: 'mostly clear', partlycloudy: 'partly cloudy', cloudy: 'cloudy', fog: 'fog' };

/**
 * MET Norway's symbol code in words: "lightrainshowers_day" is "light rain showers". A code the service sends, never what a person
 * said. Its own spellings ("lightssleetshowersandthunder") read too; an unknown code is null.
 */
export function skyWords(code: unknown): string | null {
  if (typeof code !== 'string') return null;
  const base = code.replace(/_(day|night|polartwilight)$/, '');
  if (Object.hasOwn(PLAIN, base)) return PLAIN[base];
  const m = /^(light|heavy)?s?(rain|sleet|snow)(showers)?(andthunder)?$/.exec(base);
  if (!m) return null;
  return [m[1], m[2], m[3], m[4] ? 'and thunder' : undefined].filter(Boolean).join(' ');
}

// ---- reading the service ----

function num(x: unknown): number | null {
  return typeof x === 'number' && Number.isFinite(x) ? x : null;
}

function field(x: unknown, ...path: string[]): unknown {
  let at: unknown = x;
  for (const key of path) {
    if (typeof at !== 'object' || at === null) return undefined;
    at = (at as Record<string, unknown>)[key];
  }
  return at;
}

/** The steps of a compact forecast, oldest first; null when it holds none. */
export function readSteps(json: unknown): Step[] | null {
  const series = field(json, 'properties', 'timeseries');
  if (!Array.isArray(series)) return null;
  const steps: Step[] = [];
  for (const s of series) {
    const at = typeof field(s, 'time') === 'string' ? Date.parse(field(s, 'time') as string) : Number.NaN;
    if (!Number.isFinite(at)) continue;
    const one = field(s, 'data', 'next_1_hours');
    const six = field(s, 'data', 'next_6_hours');
    const next = one ?? six;
    steps.push({
      at,
      hours: one ? 1 : 6,
      temp: num(field(s, 'data', 'instant', 'details', 'air_temperature')),
      wind: num(field(s, 'data', 'instant', 'details', 'wind_speed')),
      sky: skyWords(field(next, 'summary', 'symbol_code')),
      rain: num(field(next, 'details', 'precipitation_amount')),
    });
  }
  steps.sort((a, b) => a.at - b.at);
  return steps.length === 0 ? null : steps;
}

/** Two decimals of a coordinate, about a kilometre: the service takes at most four. */
function rough(n: number): string {
  return (Math.round(n * 100) / 100).toFixed(2);
}

export function forecastUrl(p: Place): string {
  return `${MET_URL}?lat=${rough(p.lat)}&lon=${rough(p.lon)}`;
}

/**
 * Asks the service for the place's forecast. With the forecast before, it sends If-Modified-Since, and a 304 keeps that one.
 * Null when the call fails or what came back does not read: the weather is then not known.
 */
export async function fetchForecast(fetch: typeof globalThis.fetch, p: Place, before: Forecast | null, signal?: AbortSignal): Promise<Forecast | null> {
  const headers: Record<string, string> = { 'User-Agent': USER_AGENT, Accept: 'application/json' };
  if (before?.modified) headers['If-Modified-Since'] = before.modified;
  try {
    const resp = await fetch(forecastUrl(p), { headers, ...(signal ? { signal } : {}) });
    const expires = Date.parse(resp.headers.get('Expires') ?? '');
    const later = Number.isFinite(expires) ? expires : null;
    if (resp.status === 304 && before) return { ...before, expires: later ?? before.expires };
    if (!resp.ok) return null;
    const steps = readSteps(await resp.json());
    return steps === null ? null : { steps, expires: later, modified: resp.headers.get('Last-Modified') };
  } catch {
    return null;
  }
}

// ---- what it says of now, the rest of today and tomorrow ----

interface Local { day: string; hour: string; weekday: string; date: string }

function local(ms: number, zone: string): Local {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'long',
  };
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: zone }).formatToParts(new Date(ms));
  } catch {
    parts = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).formatToParts(new Date(ms));
  }
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((x) => x.type === type)?.value ?? '';
  let month: string;
  try {
    month = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: zone }).format(new Date(ms));
  } catch {
    month = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(new Date(ms));
  }
  return {
    day: `${part('year')}-${part('month')}-${part('day')}`,
    hour: `${part('hour')}:${part('minute')}`,
    weekday: part('weekday'),
    date: `${part('weekday')} ${Number(part('day'))} ${month}`,
  };
}

/** The hours of a stretch with rain or snow, and their skies; null when it stays dry. */
function wetOf(steps: Step[], zone: string): DayPart['wet'] {
  const wet = steps.filter((s) => (s.rain ?? 0) >= WET_MM);
  if (wet.length === 0) return null;
  const last = wet[wet.length - 1];
  const skies = [...new Set(wet.map((s) => s.sky).filter((x): x is string => x !== null))];
  return { from: local(wet[0].at, zone).hour, to: local(last.at + last.hours * HOUR_MS, zone).hour, skies };
}

/** The blocks of a stretch: each starts at a step, `SLOT_HOURS` apart, with the sky of its wettest hour or, dry, of its first. */
function slotsOf(steps: Step[], zone: string, starts: (s: Step) => boolean): Slot[] {
  const out: Slot[] = [];
  for (const start of steps.filter(starts)) {
    const block = steps.filter((s) => s.at >= start.at && s.at < start.at + SLOT_HOURS * HOUR_MS);
    const rain = block.reduce((sum, s) => sum + (s.rain ?? 0), 0);
    const wettest = [...block].sort((a, b) => (b.rain ?? 0) - (a.rain ?? 0))[0];
    out.push({ hour: local(start.at, zone).hour, temp: start.temp === null ? null : Math.round(start.temp), sky: rain >= WET_MM ? wettest.sky : start.sky, rain: Math.round(rain * 10) / 10 });
  }
  return out;
}

function partOf(steps: Step[], zone: string, starts: (s: Step) => boolean): DayPart | null {
  const temps = steps.map((s) => s.temp).filter((t): t is number => t !== null);
  if (temps.length === 0) return null;
  const rain = steps.reduce((sum, s) => sum + (s.rain ?? 0), 0);
  return {
    low: Math.round(Math.min(...temps)), high: Math.round(Math.max(...temps)), rain: Math.round(rain * 10) / 10,
    wet: wetOf(steps, zone), slots: slotsOf(steps, zone, starts),
  };
}

/**
 * The weather now, for the rest of today and for tomorrow, on the wearer's clock; null when the forecast says nothing of now (it is
 * older than three hours, or holds no temperature for now).
 */
export function weatherFacts(f: Forecast, now: Date, zone: string): WeatherFacts | null {
  const t = now.getTime();
  const past = f.steps.filter((s) => s.at <= t);
  const current = past[past.length - 1] ?? f.steps[0];
  if (!current || current.temp === null || t - current.at > STALE_MS || current.at - t > HOUR_MS) return null;
  const today = local(t, zone).day;
  const rest = f.steps.filter((s) => s.at >= current.at && local(s.at, zone).day === today);
  const next = f.steps.find((s) => s.at > t && local(s.at, zone).day !== today);
  const tomorrowDay = next ? local(next.at, zone).day : null;
  const tomorrow = tomorrowDay === null ? [] : f.steps.filter((s) => local(s.at, zone).day === tomorrowDay);
  const restPart = partOf(rest, zone, (s) => Math.round((s.at - current.at) / HOUR_MS) % SLOT_HOURS === 0);
  const tomorrowPart = partOf(tomorrow, zone, (s) => Number(local(s.at, zone).hour.slice(0, 2)) % SLOT_HOURS === 0);
  return {
    now: { hour: local(current.at, zone).hour, temp: Math.round(current.temp), sky: current.sky, wind: current.wind === null ? null : Math.round(current.wind), rain: current.rain },
    rest: restPart,
    tomorrow: tomorrowPart && next ? { ...tomorrowPart, day: local(next.at, zone).date } : null,
  };
}
