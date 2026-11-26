// No bench result holds the rough place its server was in: with SCORES on, every judged line carries the city, region and
// country the server read the weather for, and a result file names them [CITY], [REGION] and [COUNTRY], in its JSON and in
// the scores its Markdown quotes. A failure names the file and the field, never the place.

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const RESULTS = join(dirname(fileURLToPath(import.meta.url)), '..', 'results');
const PLACE: Record<string, string> = { city: '[CITY]', region: '[REGION]', country: '[COUNTRY]' };

/** Every `live` reading in a result, wherever it sits. */
function lives(x: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(x)) {
    for (const y of x) lives(y, out);
  } else if (typeof x === 'object' && x !== null) {
    const o = x as Record<string, unknown>;
    if (typeof o.live === 'object' && o.live !== null) out.push(o.live as Record<string, unknown>);
    for (const y of Object.values(o)) lives(y, out);
  }
  return out;
}

const results = (ext: string) => readdirSync(RESULTS).filter((f) => f.endsWith(ext)).sort();

describe('the bench results', () => {
  it('hold no place in a JSON result: every live reading names it by its placeholders, or not at all', () => {
    let read = 0;
    for (const f of results('.json')) {
      for (const live of lives(JSON.parse(readFileSync(join(RESULTS, f), 'utf8')))) {
        read += 1;
        for (const [k, held] of Object.entries(PLACE)) {
          const v = live[k];
          expect(v === undefined || v === null || v === held, `${f}: live.${k}`).toBe(true);
        }
      }
    }
    expect(read).toBeGreaterThan(0);
  });

  it('and none in the scores a Markdown result quotes', () => {
    for (const f of results('.md')) {
      const text = readFileSync(join(RESULTS, f), 'utf8');
      for (const [k, held] of Object.entries(PLACE)) {
        for (const m of text.matchAll(new RegExp(`"${k}":\\s*("(?:[^"\\\\]|\\\\.)*"|null)`, 'g'))) {
          expect(m[1] === 'null' || m[1] === JSON.stringify(held), `${f}: ${k}`).toBe(true);
        }
      }
    }
  });
});
