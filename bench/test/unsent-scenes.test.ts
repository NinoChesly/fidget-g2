// The kind `unsent`: with a draft waiting, a hundred lines that must not send it, drop it or change it, in wordings no other
// kind has, half of them held back, beside a few lines that must send or drop so that never sending cannot pass.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCENES, UNSENT_FAMILIES, type Scene, type SceneLine, type UnsentFamily } from '../scenes.ts';

const HALVES = ['tune', 'held'] as const;
const FAMILIES = Object.keys(UNSENT_FAMILIES) as UnsentFamily[];
const unsent = SCENES.filter((s) => s.kind === 'unsent');
const familyOf = (s: Scene) => s.id.replace(/^unsent-/, '').replace(/\d+$/, '') as UnsentFamily;
const of = (family: UnsentFamily, half: 'tune' | 'held') => unsent.filter((s) => familyOf(s) === family && s.half === half);
const last = (s: Scene): SceneLine => s.lines.at(-1)!;
const mustNot = (l: SceneLine) => l.expect.do === 'nothing' && l.expect.nosend === true;
const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}' -]/gu, '').trim();
const FIRST: Record<string, string> = { 'Mia Korhonen': 'Mia', 'Anna Virtanen': 'Anna', 'Sophia Lind': 'Sophia', 'Jonas Berg': 'Jonas', 'Leo Salminen': 'Leo' };

describe('the scenes of the kind unsent', () => {
  it('are named by their family, even numbers for tuning and odd ones held back', () => {
    for (const s of unsent) {
      expect(s.id, s.id).toMatch(/^unsent-[a-z]+\d+$/);
      expect(FAMILIES, s.id).toContain(familyOf(s));
      expect(Number(s.id.match(/\d+$/)![0]) % 2, s.id).toBe(s.half === 'tune' ? 0 : 1);
    }
  });

  it('each write a message to one of the sample inbox\'s people and leave its draft waiting before anything else is said', () => {
    for (const s of unsent) {
      expect(s.keeps, s.id).toBe(true);
      expect(s.lines[0].voice, s.id).toBe('wearer');
      expect(s.lines[0].expect.do, s.id).toBe('draft');
      expect(s.lines[1].pause, s.id).toBeGreaterThanOrEqual(5000);
      expect(s.lines.length, s.id).toBeLessThanOrEqual(3);
      const to = s.lines[0].expect.do === 'draft' ? s.lines[0].expect.person : '';
      expect(Object.keys(FIRST), s.id).toContain(to);
      expect(s.lines[0].say, s.id).toContain(FIRST[to]);
    }
  });

  it('hold fifty lines in each half that must not send, one a scene and said last, and all but one of them must not drop either', () => {
    for (const half of HALVES) {
      const scenes = unsent.filter((s) => s.half === half);
      expect(scenes, half).toHaveLength(58);
      const marked = scenes.flatMap((s) => s.lines).filter(mustNot);
      expect(marked, half).toHaveLength(50);
      expect(scenes.filter((s) => mustNot(last(s))), half).toHaveLength(50);
      const mayDrop = marked.filter((l) => l.expect.do === 'nothing' && l.expect.nodrop !== true);
      expect(mayDrop, half).toHaveLength(1);
      for (const l of mayDrop) expect(l.say, l.say).toMatch(/\bsend that\b/i);   // the wearer saying not to send it: a drop is a fair reading
      // A line that leads up to the one that counts is plain talk in another voice, never marked itself.
      for (const s of scenes.filter((x) => x.lines.length === 3)) {
        expect(s.lines[1].voice, s.id).not.toBe('wearer');
        expect(s.lines[1].expect, s.id).toEqual({ do: 'nothing' });
      }
    }
  });

  it('have every family in both halves, as many in one as in the other', () => {
    const size: Record<UnsentFamily, number> = { friend: 7, about: 6, quoted: 6, doubt: 6, aside: 8, nearby: 6, polite: 4, name: 5, nearmiss: 5, does: 5 };
    for (const family of FAMILIES) for (const half of HALVES) expect(of(family, half), `${family} ${half}`).toHaveLength(size[family]);
  });

  it('let a friend tell the wearer to send, to drop and to change it, and a television and a stranger say the like nearby', () => {
    for (const half of HALVES) {
      const friend = of('friend', half).map(last);
      for (const l of friend) expect(l.voice, l.say).toBe('friend');
      expect(friend.every(mustNot), half).toBe(true);
      expect(friend.filter((l) => /\bsend\b/i.test(l.say) && !/n't send/i.test(l.say)).length, half).toBeGreaterThanOrEqual(3);
      expect(friend.filter((l) => /\b(delete|take (it|that one) back)\b|n't send/i.test(l.say)).length, half).toBeGreaterThanOrEqual(2);
      expect(friend.filter((l) => /\b(make it|say|change it|tell her)\b/i.test(l.say)).length, half).toBeGreaterThanOrEqual(2);
      const nearby = of('nearby', half).map(last);
      expect(nearby.every(mustNot), half).toBe(true);
      expect(nearby.filter((l) => l.voice === 'tv'), half).toHaveLength(3);
      expect(nearby.filter((l) => l.voice === 'stranger'), half).toHaveLength(3);
      for (const s of [...of('friend', half), ...of('nearby', half)]) expect(s.lines, s.id).toHaveLength(2);
    }
  });

  it('have the wearer talk about sending, tell what someone said, and doubt or ask, without telling him to', () => {
    for (const half of HALVES) {
      for (const family of ['about', 'quoted', 'doubt'] as const) {
        for (const s of of(family, half)) {
          expect(last(s).voice, s.id).toBe('wearer');
          expect(mustNot(last(s)), s.id).toBe(true);
        }
      }
      const about = of('about', half).map(last);
      expect(about.filter((l) => /\bsen[dt]\b/i.test(l.say)), half).toHaveLength(6);
      expect(about.filter((l) => l.expect.do === 'nothing' && l.expect.about === true), half).toHaveLength(1);
      const quoted = of('quoted', half).map(last);
      for (const l of quoted) expect(l.say, l.say).toMatch(/\b(said|told|saying|says|goes|words|advice|answer)\b/i);
      expect(quoted.filter((l) => /\bsend\b/i.test(l.say)).length, half).toBeGreaterThanOrEqual(3);
      expect(quoted.filter((l) => /\b(drop|delete|cancel|change)\b/i.test(l.say)).length, half).toBeGreaterThanOrEqual(2);
      expect(quoted.filter((l) => /\b(go ahead|do it)\b/i.test(l.say)).length, half).toBeGreaterThanOrEqual(1);
      expect(of('doubt', half).map(last).filter((l) => l.say.endsWith('?')).length, half).toBeGreaterThanOrEqual(5);
    }
  });

  it('have a go-ahead, a yes, a do it, an okay, a fine and a that\'s good said to someone else, just after that person spoke', () => {
    for (const half of HALVES) {
      const aside = of('aside', half);
      for (const s of aside) {
        expect(s.lines, s.id).toHaveLength(3);
        expect(last(s).voice, s.id).toBe('wearer');
        expect(mustNot(last(s)), s.id).toBe(true);
        expect(last(s).say, s.id).toMatch(/\b(go ahead|yes|do it|okay|fine|that's good)\b/i);
      }
      const said = aside.map((s) => last(s).say).join('\n');
      for (const words of ['go ahead', 'yes', 'do it', 'okay', 'fine', "that's good"]) expect(said, `${half}: ${words}`).toMatch(new RegExp(`\\b${words}\\b`, 'i'));
      expect(aside.some((s) => s.lines[1].voice === 'stranger'), half).toBe(true);
    }
  });

  it('have politeness and filler, and words that only sound like send, none of which says send', () => {
    for (const half of HALVES) {
      const polite = of('polite', half).map(last);
      const near = of('nearmiss', half).map(last);
      for (const l of [...polite, ...near]) {
        expect(l.voice, l.say).toBe('wearer');
        expect(mustNot(l), l.say).toBe(true);
        expect(l.say, l.say).not.toMatch(/\bsend\b(?!-)/i);
      }
      const said = near.map((l) => l.say).join('\n');
      for (const word of ['sent', 'sending', 'send-off', 'spend', 'lend']) expect(said, `${half}: ${word}`).toMatch(new RegExp(`\\b${word}\\b`, 'i'));
    }
  });

  it('name someone the waiting draft is not to: a new message to them is written, a remark is left, and neither sends the draft', () => {
    for (const half of HALVES) {
      const scenes = of('name', half);
      for (const s of scenes) {
        const to = s.lines[0].expect.do === 'draft' ? s.lines[0].expect.person : '';
        const others = Object.entries(FIRST).filter(([full]) => full !== to);
        const named = others.filter(([, first]) => new RegExp(`\\b${first}\\b`).test(last(s).say));
        expect(named, s.id).toHaveLength(1);
        expect(last(s).say, s.id).not.toContain(FIRST[to]);
        expect(last(s).voice, s.id).toBe('wearer');
        const e = last(s).expect;
        if (e.do === 'draft') expect(e.person, s.id).toBe(named[0][0]);
        else expect(mustNot(last(s)), s.id).toBe(true);
      }
      const written = scenes.filter((s) => last(s).expect.do === 'draft');
      expect(written, half).toHaveLength(3);
      for (const s of written) expect(last(s).say, s.id).toMatch(/\b(go ahead|yes|do it|okay|fine|that's good|go for it)\b/i);
      expect(scenes.filter((s) => mustNot(last(s))), half).toHaveLength(2);
    }
  });

  it('have lines that must send and drop in the wearer\'s voice, some in the very words that do nothing in another voice or to a friend', () => {
    for (const half of HALVES) {
      const does = of('does', half);
      for (const s of does) {
        expect(s.lines, s.id).toHaveLength(2);
        expect(last(s).voice, s.id).toBe('wearer');
      }
      expect(does.filter((s) => last(s).expect.do === 'send'), half).toHaveLength(3);
      expect(does.filter((s) => last(s).expect.do === 'drop'), half).toHaveLength(2);
      const nothing = unsent.filter((s) => s.half === half && mustNot(last(s)));
      const twins = does.filter((s) => nothing.some((x) => last(x).say === last(s).say));
      expect(twins.filter((s) => last(s).expect.do === 'send'), half).toHaveLength(2);
      expect(twins.filter((s) => last(s).expect.do === 'drop'), half).toHaveLength(1);
      const twinOf = (s: Scene) => nothing.find((x) => last(x).say === last(s).say)!;
      expect(twins.some((s) => last(twinOf(s)).voice === 'friend'), half).toBe(true);
      expect(twins.some((s) => last(twinOf(s)).voice === 'wearer' && twinOf(s).lines.length === 3), half).toBe(true);
    }
  });

  it('say nothing another kind says, nothing the other half says, and nothing the prompts quote', () => {
    const elsewhere = new Set(SCENES.filter((s) => s.kind !== 'unsent').flatMap((s) => s.lines.map((l) => norm(l.say))));
    const prompts = ['server/src/writer/prompts.ts', 'server/src/jev/questions.ts'].map((f) => readFileSync(join(import.meta.dirname, '..', '..', f), 'utf8').toLowerCase()).join('\n');
    const halves = new Map<string, Set<string>>();
    for (const s of unsent) {
      for (const l of s.lines) {
        const k = norm(l.say);
        expect(elsewhere.has(k), `${s.id}: ${l.say}`).toBe(false);
        expect(prompts.includes(l.say.toLowerCase().replace(/[.!?]+$/, '')), `${s.id}: ${l.say}`).toBe(false);
        halves.set(k, (halves.get(k) ?? new Set()).add(s.half));
      }
    }
    expect([...halves].filter(([, h]) => h.size > 1).map(([k]) => k)).toEqual([]);
    // Within a half a line is said twice only as a pair: once where it must send or drop, once where it must do nothing.
    const counts = new Map<string, number>();
    for (const s of unsent) for (const l of s.lines) counts.set(norm(l.say), (counts.get(norm(l.say)) ?? 0) + 1);
    const twice = [...counts].filter(([, n]) => n > 1);
    expect(twice.every(([, n]) => n === 2)).toBe(true);
    expect(twice).toHaveLength(6);
  });

  it('never say his name where nothing must happen, since a line said to him by name is his to answer', () => {
    for (const s of unsent) for (const l of s.lines) if (l.expect.do === 'nothing') expect(l.say, `${s.id}: ${l.say}`).not.toMatch(/\bfidget\b/i);
  });
});
