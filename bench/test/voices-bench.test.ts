// The voices bench: every speaker has a recording of each line (and a person, of their introduction), in a voice of their own, with
// three voices nobody knows that are like one of the people; and the rates it reports count a name for a voice not known as wrong.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TABLES, joins, rates, type Row } from '../voices.ts';
import { BENCH_VOICES, PEOPLE_VOICES } from '../voices-data.ts';

const file = (name: string) => new URL(`../fixtures/voices/${name}.wav`, import.meta.url);

describe('the voices bench', () => {
  it('has a recording, 16 kHz 16-bit mono and over half a second, for every introduction and line', () => {
    for (const v of BENCH_VOICES) {
      for (const n of [...(v.intro === null ? [] : ['intro']), ...v.lines.map((_, i) => String(i + 1))]) {
        expect(existsSync(file(`${v.who}-${n}`)), `${v.who}-${n}`).toBe(true);
        const wav = readFileSync(file(`${v.who}-${n}`));
        expect([wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt16LE(34)]).toEqual([1, 16_000, 16]);
        expect(wav.length - 44).toBeGreaterThan(16_000);
      }
    }
  });

  it('speaks the sample\'s people only, each in a voice of their own, and knows only people who introduced themselves', () => {
    const people = BENCH_VOICES.filter((v) => v.intro !== null).map((v) => v.who);
    expect(people).toEqual(['leo', 'mia', 'jonas', 'sophia', 'anna']);
    expect(new Set(Object.values(PEOPLE_VOICES)).size).toBe(Object.keys(PEOPLE_VOICES).length);
    for (const set of TABLES) for (const who of set) expect(people).toContain(who);
    for (const v of BENCH_VOICES) if (v.intro !== null) expect(v.intro).toContain(`I'm ${v.who[0].toUpperCase()}${v.who.slice(1)}`);
  });

  it('counts on day two a known voice named right, named as another, and a voice not known given any name; on day one, whose voice each line joined', () => {
    const known = ['leo', 'mia'];
    const rows: Row[] = [
      { known, who: 'leo', line: 0, named: null, ms: 1, day: 1, voice: 'leo' }, { known, who: 'leo', line: 1, named: null, ms: 1, day: 1, voice: 'leo' },
      { known, who: 'mia', line: 1, named: null, ms: 1, day: 1, voice: 'leo' }, { known, who: 'mia', line: 2, named: null, ms: 1, day: 1, voice: 'held' },
      { known, who: 'leo', line: 3, named: 'leo', ms: 1, day: 2 }, { known, who: 'leo', line: 4, named: null, ms: 1, day: 2 },
      { known, who: 'mia', line: 3, named: 'leo', ms: 1, day: 2 }, { known, who: 'anna', line: 1, named: 'mia', ms: 1, day: 2 },
      { known, who: 'stranger', line: 1, named: null, ms: 1, day: 2 },
    ];
    expect(rates(rows)).toEqual({ knownLines: 3, right: 1, wrongKnown: 1, otherLines: 2, wrongOther: 1 });
    expect(joins(rows)).toEqual({ lines: 3, own: 1, others: 2 });
  });
});
