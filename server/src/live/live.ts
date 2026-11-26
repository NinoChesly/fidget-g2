// What Fidget knows of the here and now in one session: the wearer's rough place, from the connection, and the weather there,
// fetched when the session opens and again every 30 minutes while it lives (never before the service's own Expires). The time and
// the date come from the wearer's clock, the hello's zone. All of it lives in the session's memory only: never stored, never logged.
// What he knows reaches the judge and the writers as data; they decide what a line asks and how to answer it.

import type { LiveFacts } from '@fidget/shared';
import { placeWords, type Place } from './place';
import { fetchForecast, weatherFacts, type DayPart, type Forecast, type Slot, type WeatherFacts } from './weather';

export const REFRESH_MS = 30 * 60_000;
export const RETRY_MS = 5 * 60_000;      // after a failed fetch
export const LIVE_WAIT_MS = 1_500;       // the longest a line's judge waits for the session's first fetch while it is out, once a session
export const FETCH_MAX_MS = 3_000;       // a forecast fetch that has not answered by then has failed

/** For the bench only (SCORES): the place and every temperature and sky the writer was given, to check an answer against. */
export type LiveBench = LiveFacts;

/** What he knows of the here and now for one line: a line for the judge, a block for a writer, and what the bench may check (null with no place). */
export interface LiveNow { judge: string; writer: string; bench: LiveBench | null }

export interface LiveDeps {
  place: Place | null;
  fetch: typeof globalThis.fetch;   // the session's counted fetch: the weather is an outbound call like any other
  now: () => Date;
  set: (fn: () => void, ms: number) => unknown;
  clear: (h: unknown) => void;
  signal?: AbortSignal;
}

export class Live {
  private forecast: Forecast | null = null;
  private first: Promise<void> | null = null;
  private loaded = false;           // the first fetch came back, with the weather or without
  private waited = false;           // a line has waited for the first fetch: no line waits again
  private timer: unknown = null;
  private closed = false;

  constructor(private readonly deps: LiveDeps) {}

  /** Starts fetching the weather for the place, when there is one. */
  start(): void {
    if (this.deps.place === null || this.first !== null) return;
    this.first = this.load(this.deps.place).finally(() => { this.loaded = true; });
  }

  /** What he knows now. While the session's first fetch is out, the first line to ask waits for it, at most `waitMs`. */
  async now(zone: string, waitMs = LIVE_WAIT_MS): Promise<LiveNow> {
    if (this.first && !this.loaded && !this.waited && waitMs > 0) {
      this.waited = true;
      let h: unknown = null;
      await Promise.race([this.first, new Promise<void>((resolve) => { h = this.deps.set(resolve, waitMs); })]);
      this.deps.clear(h);
    }
    const weather = this.forecast ? weatherFacts(this.forecast, this.deps.now(), zone) : null;
    return describe(this.deps.place, weather);
  }

  close(): void {
    this.closed = true;
    if (this.timer !== null) this.deps.clear(this.timer);
    this.timer = null;
  }

  /** One fetch of the forecast, given up after FETCH_MAX_MS on the session's clock, or when the session ends. */
  private async fetchOnce(place: Place): Promise<Forecast | null> {
    const ctrl = new AbortController();
    const outer = this.deps.signal;
    const end = () => ctrl.abort();
    outer?.addEventListener('abort', end, { once: true });
    if (outer?.aborted) ctrl.abort();
    let h: unknown = null;
    const late = new Promise<null>((resolve) => {
      h = this.deps.set(() => {
        ctrl.abort();
        resolve(null);
      }, FETCH_MAX_MS);
    });
    try {
      return await Promise.race([fetchForecast(this.deps.fetch, place, this.forecast, ctrl.signal), late]);
    } finally {
      this.deps.clear(h);
      outer?.removeEventListener('abort', end);
    }
  }

  private async load(place: Place): Promise<void> {
    const got = await this.fetchOnce(place);
    if (this.closed) return;
    if (got) this.forecast = got;
    const left = got?.expires == null ? 0 : got.expires - this.deps.now().getTime();
    this.timer = this.deps.set(() => { void this.load(place); }, got ? Math.max(REFRESH_MS, left) : RETRY_MS);
  }
}

// ---- in words ----

function degrees(t: number): string {
  return `${t} °C`;
}

function slotText(s: Slot): string {
  return [s.hour, s.temp === null ? null : degrees(s.temp), s.sky, s.rain >= 0.1 ? `${s.rain} mm` : null].filter(Boolean).join(' ');
}

function partText(p: DayPart): string {
  const range = p.low === p.high ? degrees(p.low) : `${p.low} to ${degrees(p.high)}`;
  const wet = p.wet ? `${p.wet.skies.length > 0 ? p.wet.skies.join(', then ') : 'rain or snow'} from ${p.wet.from} to ${p.wet.to}, ${p.rain} mm in all` : 'dry';
  return `${range}; ${wet}. By the hour: ${p.slots.map(slotText).join('; ')}.`;
}

function nowText(w: WeatherFacts): string {
  const n = w.now;
  const rain = n.rain === null ? null : n.rain >= 0.1 ? `${n.rain} mm of rain or snow in the next hour` : 'dry this hour';
  return [degrees(n.temp), n.sky, n.wind === null ? null : `wind ${n.wind} m/s`, rain].filter(Boolean).join(', ');
}

/** Every temperature and sky a writer is given, for the bench to check an answer against. */
function benchOf(place: Place | null, w: WeatherFacts | null): LiveBench | null {
  if (place === null) return null;
  const temps = new Set<number>();
  const words = new Set<string>();
  if (w) {
    temps.add(w.now.temp);
    if (w.now.sky) words.add(w.now.sky);
    for (const p of [w.rest, w.tomorrow]) {
      if (!p) continue;
      temps.add(p.low).add(p.high);
      if (!p.wet) words.add('dry');
      for (const sky of p.wet?.skies ?? []) words.add(sky);
      for (const s of p.slots) {
        if (s.temp !== null) temps.add(s.temp);
        if (s.sky) words.add(s.sky);
      }
    }
  }
  return { city: place.city, region: place.region, country: place.country, temps: [...temps], words: [...words] };
}

/** What he knows, for the judge in one line and for a writer as a block. Nothing he does not know is ever filled in. */
export function describe(place: Place | null, w: WeatherFacts | null): LiveNow {
  const where = place ? placeWords(place) : null;
  const judge = where === null
    ? 'What the assistant knows of the here and now: only the time and date above. It does not know where the viewer is, nor the weather.'
    : `What the assistant knows of the here and now, besides the time and date above: the viewer is roughly in ${where}, going by their connection (a city, not a street), and ${
      w ? `the weather there from a forecast: ${degrees(w.now.temp)}${w.now.sky ? ` and ${w.now.sky}` : ''} now, and the rest of today and tomorrow` : 'it does not know the weather there'
    }. It knows nothing else of the here and now.`;
  const writer = [
    'What you know of the here and now, as data:',
    '- The time and date above, from the wearer\'s phone.',
    where === null ? '- Where they are: not known.' : `- Where they are, roughly, going by their connection: ${where}. A city, not a street.`,
    ...(w === null
      ? ['- The weather: not known.']
      : [
        `- The weather there, from MET Norway's forecast. Now (${w.now.hour}): ${nowText(w)}.`,
        ...(w.rest ? [`- The rest of today: ${partText(w.rest)}`] : []),
        ...(w.tomorrow ? [`- Tomorrow, ${w.tomorrow.day}: ${partText(w.tomorrow)}`] : []),
      ]),
    'Nothing else of the here and now is known to you.',
  ].join('\n');
  return { judge, writer, bench: benchOf(place, w) };
}
