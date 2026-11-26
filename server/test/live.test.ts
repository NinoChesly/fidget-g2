// live-answers: the rough place from the connection, the weather from MET Norway, and what reaches the judge and the writer.
// Every place and forecast here is invented for the test; nothing touches the network.

import { describe, expect, it } from 'vitest';
import { LIVE_WAIT_MS, Live, REFRESH_MS, RETRY_MS, describe as describeLive } from '../src/live/live';
import { PLACE_HEADER, countryName, handOver, placeHeader, placeOf, placeWords, readPlace, type Place } from '../src/live/place';
import { MET_URL, USER_AGENT, fetchForecast, forecastUrl, readSteps, skyWords, weatherFacts, type Forecast } from '../src/live/weather';
import { fakeClock } from './fakes';

const ZONE = 'Pacific/Auckland';   // UTC+13 in November
const WELLINGTON: Place = { city: 'Wellington', region: 'Wellington Region', country: 'New Zealand', lat: -41.28664, lon: 174.77557 };
const START = '2026-11-24T22:00:00Z';   // 11:00 on Wednesday 25 November in Auckland's time
const NOW = new Date('2026-11-24T22:20:00Z');
const HOUR = 3_600_000;

/** A compact forecast in MET Norway's shape: hourly steps from `start`, 10 to 15 °C, light rain at the fourth and fifth steps. */
function compact(start = START, hours = 60): unknown {
  const t0 = Date.parse(start);
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [174.78, -41.29, 10] },
    properties: {
      meta: { updated_at: start },
      timeseries: Array.from({ length: hours }, (_, i) => ({
        time: new Date(t0 + i * HOUR).toISOString().replace('.000', ''),
        data: {
          instant: { details: { air_temperature: 10 + (i % 6), wind_speed: 4.2 } },
          next_1_hours: { summary: { symbol_code: i === 3 || i === 4 ? 'lightrain' : i < 13 ? 'cloudy' : 'partlycloudy_day' }, details: { precipitation_amount: i === 3 ? 0.6 : i === 4 ? 0.4 : 0 } },
          next_6_hours: { summary: { symbol_code: 'rain' }, details: { precipitation_amount: 9 } },
        },
      })),
    },
  };
}

function forecast(json: unknown = compact()): Forecast {
  return { steps: readSteps(json)!, expires: null, modified: null };
}

describe('the rough place', () => {
  it('reads the city, region, country and coordinates of request.cf, and nothing without coordinates', () => {
    const cf = { city: 'Wellington', region: 'Wellington Region', country: 'NZ', latitude: '-41.28664', longitude: '174.77557', timezone: ZONE, postalCode: '6011', asn: 1 };
    expect(placeOf(cf)).toEqual(WELLINGTON);
    expect(placeOf({ ...cf, latitude: undefined })).toBeNull();
    expect(placeOf({ ...cf, longitude: '200' })).toBeNull();
    expect(placeOf(undefined)).toBeNull();
    expect(placeOf({ latitude: 1, longitude: 2 })).toEqual({ city: null, region: null, country: null, lat: 1, lon: 2 });
    expect(placeOf({ ...cf, city: 'Well\u0000ing\nton', region: 'x'.repeat(90) })).toMatchObject({ city: 'Well ing ton', region: 'x'.repeat(60) });
  });

  it('names a country in English, and keeps a code it has no name for', () => {
    expect(countryName('nz')).toBe('New Zealand');
    expect(countryName('BR')).toBe('Brazil');
    expect(countryName('not a code')).toBe('not a code');
  });

  it('hands the place over in a header that holds any letter, and reads nothing else', () => {
    const place: Place = { city: 'Ōtautahi', region: 'Canterbury', country: 'New Zealand', lat: -43.53, lon: 172.63 };
    const value = placeHeader(place);
    expect(() => new Headers({ [PLACE_HEADER]: value })).not.toThrow();
    expect(readPlace(value)).toEqual(place);
    expect(readPlace(null)).toBeNull();
    expect(readPlace('%7Bnot json')).toBeNull();
    expect(readPlace(encodeURIComponent(JSON.stringify({ city: 'X', lat: 'north', lon: 2 })))).toBeNull();
  });

  it('hands the session\'s object the place of request.cf, never one a client sent, and keeps the upgrade', () => {
    const asked = new Request('https://fidget.example/session', { headers: { Upgrade: 'websocket', [PLACE_HEADER]: placeHeader({ ...WELLINGTON, city: 'Spoofed' }) } });
    const none = handOver(asked, undefined);
    expect(none.headers.get(PLACE_HEADER)).toBeNull();
    expect(none.headers.get('Upgrade')).toBe('websocket');
    const placed = handOver(asked, { city: 'Wellington', region: 'Wellington Region', country: 'NZ', latitude: '-41.28664', longitude: '174.77557' });
    expect(readPlace(placed.headers.get(PLACE_HEADER))).toEqual(WELLINGTON);
    expect(placed.url).toBe('https://fidget.example/session');
  });

  it('says the place from the city out, each name once', () => {
    expect(placeWords(WELLINGTON)).toBe('Wellington, Wellington Region, New Zealand');
    expect(placeWords({ city: 'Singapore', region: 'Singapore', country: 'Singapore', lat: 1.29, lon: 103.85 })).toBe('Singapore');
    expect(placeWords({ city: null, region: null, country: null, lat: 0, lon: 0 })).toBeNull();
  });
});

describe('the weather', () => {
  it('says MET Norway\'s symbol codes in words, its own spellings too, and nothing for a code it does not know', () => {
    expect(skyWords('lightrainshowers_day')).toBe('light rain showers');
    expect(skyWords('clearsky_night')).toBe('clear sky');
    expect(skyWords('partlycloudy_polartwilight')).toBe('partly cloudy');
    expect(skyWords('fair_day')).toBe('mostly clear');
    expect(skyWords('heavysnowshowersandthunder_day')).toBe('heavy snow showers and thunder');
    expect(skyWords('lightssleetshowersandthunder')).toBe('light sleet showers and thunder');
    expect(skyWords('sleet')).toBe('sleet');
    expect(skyWords('sunny')).toBeNull();
    expect(skyWords(7)).toBeNull();
  });

  it('reads the steps of a compact forecast, the hour after each where it has one and six hours where not', () => {
    const json = compact(START, 2) as { properties: { timeseries: { data: Record<string, unknown> }[] } };
    delete json.properties.timeseries[1].data.next_1_hours;
    const steps = readSteps(json)!;
    expect(steps).toHaveLength(2);
    expect(steps[0]).toEqual({ at: Date.parse(START), hours: 1, temp: 10, wind: 4.2, sky: 'cloudy', rain: 0 });
    expect(steps[1]).toMatchObject({ hours: 6, sky: 'rain', rain: 9 });
    expect(readSteps({ properties: { timeseries: [] } })).toBeNull();
    expect(readSteps('nonsense')).toBeNull();
  });

  it('asks with the app\'s name and public address, the place to two decimals, and If-Modified-Since once it has a forecast', async () => {
    const calls: { url: string; headers: Headers }[] = [];
    const answers = [
      new Response(JSON.stringify(compact()), { status: 200, headers: { Expires: 'Tue, 24 Nov 2026 23:00:00 GMT', 'Last-Modified': 'Tue, 24 Nov 2026 22:10:00 GMT' } }),
      new Response(null, { status: 304, headers: { Expires: 'Tue, 24 Nov 2026 23:30:00 GMT' } }),
      new Response('{}', { status: 500 }),
    ];
    const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), headers: new Headers(init?.headers) });
      return answers.shift()!;
    }) as typeof fetch;
    const first = await fetchForecast(f, WELLINGTON, null);
    expect(calls[0].url).toBe(`${MET_URL}?lat=-41.29&lon=174.78`);
    expect(forecastUrl(WELLINGTON)).toBe(calls[0].url);
    expect(calls[0].headers.get('User-Agent')).toBe(USER_AGENT);
    expect(USER_AGENT).not.toMatch(/@/);   // never a person's email
    expect(calls[0].headers.get('If-Modified-Since')).toBeNull();
    expect(first).toMatchObject({ expires: Date.parse('2026-11-24T23:00:00Z'), modified: 'Tue, 24 Nov 2026 22:10:00 GMT' });
    const second = await fetchForecast(f, WELLINGTON, first);
    expect(calls[1].headers.get('If-Modified-Since')).toBe('Tue, 24 Nov 2026 22:10:00 GMT');
    expect(second).toEqual({ ...first, expires: Date.parse('2026-11-24T23:30:00Z') });
    expect(await fetchForecast(f, WELLINGTON, second)).toBeNull();
    expect(await fetchForecast((async () => { throw new TypeError('fetch failed'); }) as typeof fetch, WELLINGTON, null)).toBeNull();
  });

  it('tells now, the rest of today and tomorrow on the wearer\'s clock', () => {
    const w = weatherFacts(forecast(), NOW, ZONE)!;
    expect(w.now).toEqual({ hour: '11:00', temp: 10, sky: 'cloudy', wind: 4, rain: 0 });
    expect(w.rest).toMatchObject({ low: 10, high: 15, rain: 1, wet: { from: '14:00', to: '16:00', skies: ['light rain'] } });
    expect(w.rest!.slots.map((s) => s.hour)).toEqual(['11:00', '14:00', '17:00', '20:00', '23:00']);
    expect(w.rest!.slots[1]).toEqual({ hour: '14:00', temp: 13, sky: 'light rain', rain: 1 });
    expect(w.tomorrow).toMatchObject({ day: 'Thursday 26 November', low: 10, high: 15, rain: 0, wet: null });
    expect(w.tomorrow!.slots.map((s) => s.hour)).toEqual(['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00', '21:00']);
    expect(w.tomorrow!.slots[0]).toEqual({ hour: '00:00', temp: 11, sky: 'partly cloudy', rain: 0 });
  });

  it('says nothing of now from a forecast that does not reach it, and reads a zone it does not know as UTC', () => {
    expect(weatherFacts(forecast(), new Date(Date.parse(START) + 70 * HOUR), ZONE)).toBeNull();
    expect(weatherFacts(forecast(), new Date(Date.parse(START) - 2 * HOUR), ZONE)).toBeNull();
    expect(weatherFacts(forecast(), NOW, 'Not/AZone')?.now.hour).toBe('22:00');
  });
});

describe('what he knows of the here and now', () => {
  it('tells the judge and the writer that he knows only the time, with no place', () => {
    const live = describeLive(null, null);
    expect(live.judge).toBe('What the assistant knows of the here and now: only the time and date above. It does not know where the viewer is, nor the weather.');
    expect(live.writer).toBe([
      'What you know of the here and now, as data:',
      '- The time and date above, from the wearer\'s phone.',
      '- Where they are: not known.',
      '- The weather: not known.',
      'Nothing else of the here and now is known to you.',
    ].join('\n'));
    expect(live.bench).toBeNull();
  });

  it('tells them the rough place, and that the weather is not known when it is not', () => {
    const live = describeLive(WELLINGTON, null);
    expect(live.judge).toBe('What the assistant knows of the here and now, besides the time and date above: the viewer is roughly in Wellington, Wellington Region, New Zealand, going by their connection (a city, not a street), and it does not know the weather there. It knows nothing else of the here and now.');
    expect(live.writer).toContain('- Where they are, roughly, going by their connection: Wellington, Wellington Region, New Zealand. A city, not a street.\n- The weather: not known.');
    expect(live.bench).toEqual({ city: 'Wellington', region: 'Wellington Region', country: 'New Zealand', temps: [], words: [] });
  });

  it('tells them the weather now, for the rest of today and for tomorrow, and the bench every temperature and sky in it', () => {
    const live = describeLive(WELLINGTON, weatherFacts(forecast(), NOW, ZONE));
    expect(live.judge).toBe('What the assistant knows of the here and now, besides the time and date above: the viewer is roughly in Wellington, Wellington Region, New Zealand, going by their connection (a city, not a street), and the weather there from a forecast: 10 °C and cloudy now, and the rest of today and tomorrow. It knows nothing else of the here and now.');
    expect(live.writer.split('\n')).toEqual([
      'What you know of the here and now, as data:',
      '- The time and date above, from the wearer\'s phone.',
      '- Where they are, roughly, going by their connection: Wellington, Wellington Region, New Zealand. A city, not a street.',
      '- The weather there, from MET Norway\'s forecast. Now (11:00): 10 °C, cloudy, wind 4 m/s, dry this hour.',
      '- The rest of today: 10 to 15 °C; light rain from 14:00 to 16:00, 1 mm in all. By the hour: 11:00 10 °C cloudy; 14:00 13 °C light rain 1 mm; 17:00 10 °C cloudy; 20:00 13 °C cloudy; 23:00 10 °C cloudy.',
      '- Tomorrow, Thursday 26 November: 10 to 15 °C; dry. By the hour: 00:00 11 °C partly cloudy; 03:00 14 °C partly cloudy; 06:00 11 °C partly cloudy; 09:00 14 °C partly cloudy; 12:00 11 °C partly cloudy; 15:00 14 °C partly cloudy; 18:00 11 °C partly cloudy; 21:00 14 °C partly cloudy.',
      'Nothing else of the here and now is known to you.',
    ]);
    expect(live.bench!.temps.sort((a, b) => a - b)).toEqual([10, 11, 13, 14, 15]);
    expect(live.bench!.words.sort()).toEqual(['cloudy', 'dry', 'light rain', 'partly cloudy']);
    expect(`${live.judge}${live.writer}`).not.toMatch(/\u2014/);
  });
});

describe('the session\'s weather', () => {
  function rig(answers: (() => Response | Promise<Response>)[], place: Place | null = WELLINGTON) {
    const clock = fakeClock(NOW);
    const calls: { url: string; headers: Headers }[] = [];
    const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), headers: new Headers(init?.headers) });
      const next = answers.shift();
      if (!next) throw new Error('no answer left');
      return next();
    }) as typeof fetch;
    const live = new Live({ place, fetch: f, now: clock.now, set: clock.set, clear: clock.clear });
    return { live, clock, calls };
  }
  const ok = (headers: Record<string, string> = {}) => () => new Response(JSON.stringify(compact()), { status: 200, headers });

  it('fetches once when it starts, and again every 30 minutes, never before the service\'s Expires', async () => {
    const r = rig([ok({ Expires: new Date(NOW.getTime() + 50 * 60_000).toUTCString(), 'Last-Modified': 'Tue, 24 Nov 2026 22:00:00 GMT' }), ok(), ok()]);
    r.live.start();
    r.live.start();
    await r.clock.advance(0);
    expect(r.calls).toHaveLength(1);
    expect((await r.live.now(ZONE)).writer).toContain('Now (11:00): 10 °C');
    await r.clock.advance(49 * 60_000);
    expect(r.calls).toHaveLength(1);
    await r.clock.advance(60_000);
    expect(r.calls).toHaveLength(2);
    expect(r.calls[1].headers.get('If-Modified-Since')).toBe('Tue, 24 Nov 2026 22:00:00 GMT');
    await r.clock.advance(REFRESH_MS);
    expect(r.calls).toHaveLength(3);
    r.live.close();
    await r.clock.advance(5 * REFRESH_MS);
    expect(r.calls).toHaveLength(3);
  });

  it('leaves the weather unknown after a failed fetch, and tries again in five minutes', async () => {
    const r = rig([() => new Response(null, { status: 503 }), ok()]);
    r.live.start();
    await r.clock.advance(0);
    expect((await r.live.now(ZONE)).writer).toContain('- The weather: not known.');
    await r.clock.advance(RETRY_MS);
    expect(r.calls).toHaveLength(2);
    expect((await r.live.now(ZONE)).writer).toContain('Now (11:00)');
  });

  it('waits for the first fetch while it is out, at most a moment, and fetches nothing with no place', async () => {
    let answer: (r: Response) => void = () => {};
    const r = rig([() => new Promise<Response>((resolve) => { answer = resolve; })]);
    r.live.start();
    let got: string | null = null;
    void r.live.now(ZONE).then((l) => { got = l.writer; });
    await r.clock.advance(LIVE_WAIT_MS - 1);
    expect(got).toBeNull();
    await r.clock.advance(1);
    expect(got).toContain('- The weather: not known.');
    answer(ok()());
    await r.clock.advance(0);
    expect((await r.live.now(ZONE)).writer).toContain('Now (11:00)');
    const none = rig([], null);
    none.live.start();
    expect((await none.live.now(ZONE)).judge).toContain('It does not know where the viewer is, nor the weather.');
    expect(none.calls).toHaveLength(0);
  });
});
