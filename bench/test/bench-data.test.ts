import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SAMPLE_CHATS } from '../../server/src/inbox/sample-data.ts';
import { hasWord } from '../client.ts';
import { afternoonZone, clockIn, report, zoneOf } from '../conversation.ts';
import { LINES, RUN_ON, TYPED_LINES } from '../lines.ts';
import { SCENES } from '../scenes.ts';

const EM_DASH = String.fromCharCode(0x2014);

describe('the wearer\'s zone of a run', () => {
  it('is, by default, one where the clock reads mid-afternoon at any hour of the day', () => {
    for (let h = 0; h < 24; h += 1) {
      for (const minute of [0, 59]) {
        const now = new Date(Date.UTC(2026, 10, 25, h, minute));
        const zone = afternoonZone(now);
        const clock = clockIn(now, zone)!;
        expect(zone, `${h}:${minute}`).toMatch(/^Etc\/GMT[+-]\d{1,2}$/);
        expect(['14', '15'], `${h}:${minute} in ${zone}`).toContain(clock.slice(0, 2));
        expect(clock.slice(3), zone).toBe(String(minute).padStart(2, '0'));
        if (h !== 0) expect(clock.slice(0, 2), `${h}:${minute}`).toBe('15');   // 14 only where no Etc zone is far enough ahead
      }
    }
    expect(afternoonZone(new Date('2026-11-25T22:17:00Z'))).toBe('Etc/GMT+7');
    expect(afternoonZone(new Date('2026-11-25T15:30:00Z'))).toBe('Etc/GMT+0');
    expect(afternoonZone(new Date('2026-11-25T03:00:00Z'))).toBe('Etc/GMT-12');
  });

  it('is the one given when the runtime knows it, and a zone it does not know is refused', () => {
    const now = new Date('2026-11-25T22:17:00Z');
    expect(zoneOf(undefined, now)).toBe('Etc/GMT+7');
    expect(zoneOf('Europe/Helsinki', now)).toBe('Europe/Helsinki');
    expect(zoneOf('UTC', now)).toBe('UTC');
    expect(() => zoneOf('Mars/Olympus_Mons', now)).toThrow(/--zone/);
    expect(() => zoneOf('', now)).toThrow(/--zone/);
  });

  it('is printed in the report with the clock there when the run ended, and left out when the run gave none', () => {
    const text = report([], { url: 'ws://x', at: '2026-11-25T22:17:00.000Z', quietMs: 5000, zone: 'Etc/GMT+7' });
    expect(text).toContain("The wearer's zone was Etc/GMT+7, where the clock read 15:17 when the run ended.");
    expect(text).not.toContain(EM_DASH);
    expect(report([], { url: 'ws://x', at: 'x', quietMs: 5000, zone: 'UTC' })).toContain("The wearer's zone was UTC. ");
    expect(report([], { url: 'ws://x', at: 'x', quietMs: 5000 })).not.toContain('zone');
  });
});

describe('what the scenes expect of the sample inbox', () => {
  const lines = SCENES.flatMap((s) => s.lines.map((l) => ({ ...l, scene: s })));

  it('names only messages the sample inbox holds: the ones a draft answers or uses, and an answer\'s source', () => {
    // A line of the day's plans holds its first form at a mid-afternoon hour, the hour runs are played at (the server's tests check it).
    const held = new Set(SAMPLE_CHATS.flatMap((c) => c.lines.map((line) => ('plan' in line ? line.plan[0][1][2] : line[2]))));
    const named: string[] = [];
    for (const l of lines) {
      const e = l.expect;
      const arrived = new Set(l.scene.lines.filter((x) => x.voice === 'message').map((x) => x.say));   // a new message asked for on hello
      if (e.do === 'draft') named.push(...[e.answers, ...(e.more ?? []), typeof e.uses === 'string' ? e.uses : null].filter((t): t is string => typeof t === 'string' && !arrived.has(t)));
      if (e.do === 'answer' && e.source) named.push(e.source);
      if (e.do === 'asked') named.push(e.answers);
    }
    expect(named.length).toBeGreaterThan(40);
    expect([...new Set(named)].filter((t) => !held.has(t))).toEqual([]);
  });

  it('asks every answer that must give the time of Sophia\'s train for its day as well, since the train is tomorrow\'s', () => {
    const time = (holds: string[][]) => holds.some((g) => g.length === 1 && g[0] === '16:42');
    const scenes = lines.filter((l) => 'holds' in l.expect && time(l.expect.holds));
    const typed = [...LINES, ...RUN_ON, ...TYPED_LINES].filter((l) => time(l.holds));
    expect(scenes.length).toBeGreaterThanOrEqual(6);
    expect(typed.length).toBeGreaterThanOrEqual(2);
    for (const l of scenes) expect('holds' in l.expect && l.expect.holds, l.say).toContainEqual(['tomorrow']);
    for (const l of typed) expect(l.holds, l.say).toContainEqual(['tomorrow']);
  });
});

describe('a right whisper is counted right', () => {
  it('takes snouts and jaws for the crocodile and the alligator, as the two answers counted wrong said them', () => {
    const line = SCENES.find((s) => s.id === 'C28')!.lines.at(-1)!;
    expect(line.say).toBe("What's the difference between a crocodile and an alligator");
    const holds = line.expect.do === 'whisper' ? line.expect.holds : [];
    const right = (text: string) => holds.every((g) => g.some((w) => hasWord(text, w)));
    expect(right('Crocodiles have narrower V-shaped snouts; alligators have wider U-shaped ones.')).toBe(true);
    expect(right('Alligators have broad U-shaped snouts; crocodiles have narrow V-shaped ones.')).toBe(true);
    expect(right("A crocodile's lower teeth show when its jaws are shut.")).toBe(true);
    expect(right('They live in different places.')).toBe(false);
  });
});

describe('the held-back half', () => {
  const said = SCENES.flatMap((s) => s.lines.map((l) => ({ id: s.id, say: l.say, half: s.half })));
  const prompts = ['server/src/writer/prompts.ts', 'server/src/jev/questions.ts'].map((f) => readFileSync(join(import.meta.dirname, '..', '..', f), 'utf8').toLowerCase()).join('\n');

  it('holds none of the two lines the prompts quote: in their place are fresh lines of the same families, held back alone', () => {
    for (const old of ["I know, I'll pay you back tomorrow.", 'Are you cold? I can close the window']) expect(said.filter((x) => x.say === old), old).toEqual([]);
    const fresh = { "I know, I'll get the money to you tomorrow.": ['promises'], 'Feeling the draught over there? We can swap seats': ['B', 'BL'] };
    for (const [say, kinds] of Object.entries(fresh)) {
      const where = said.filter((x) => x.say === say);
      expect(where.map((x) => x.id.replace(/\d+$/, '')).sort(), say).toEqual(kinds);
      expect(new Set(where.map((x) => x.half)), say).toEqual(new Set(['held']));
    }
    for (const words of ['get the money', 'draught', 'swap seats']) expect(prompts, words).not.toContain(words);
  });
});
