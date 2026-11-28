import { describe, expect, it } from 'vitest';
import { choose, pick, report, type LineResult, type SceneResult } from '../conversation.ts';
import { SCENES, type Scene } from '../scenes.ts';

const EM_DASH = String.fromCharCode(0x2014);
const scene = (id: string, kind: Scene['kind'], half: Scene['half']): Scene => ({ id, kind, half, lines: [{ voice: 'wearer', pause: 0, say: id, expect: { do: 'nothing' } }] });
const FEW = [scene('a1', 'A', 'tune'), scene('a2', 'A', 'held'), scene('tv1', 'tv', 'tune'), scene('tv2', 'tv', 'held'), scene('f1', 'friend', 'tune')];
const ids = (s: Scene[]) => s.map((x) => x.id);

describe('choosing the scenes of a run', () => {
  it('takes every scene with no filter, in the order scenes.ts has them', () => {
    expect(ids(choose(FEW, { half: 'all', times: 1 }))).toEqual(['a1', 'a2', 'tv1', 'tv2', 'f1']);
  });

  it('takes the scenes named by --only, whatever order they are named in', () => {
    expect(ids(choose(FEW, { only: 'tv2, a1', half: 'all', times: 1 }))).toEqual(['a1', 'tv2']);
  });

  it('takes the kinds named by --kind', () => {
    expect(ids(choose(FEW, { kind: 'tv,friend', half: 'all', times: 1 }))).toEqual(['tv1', 'tv2', 'f1']);
  });

  it('joins --only, --kind and --half: a scene must pass all three', () => {
    expect(ids(choose(FEW, { only: 'a1,tv1,tv2', kind: 'tv', half: 'held', times: 1 }))).toEqual(['tv2']);
  });

  it('plays the choice --times times over in one run', () => {
    expect(ids(choose(FEW, { only: 'a1,f1', half: 'all', times: 3 }))).toEqual(['a1', 'f1', 'a1', 'f1', 'a1', 'f1']);
  });

  it('refuses an id or a kind that does not exist, a choice of nothing, and a count that is no count', () => {
    expect(() => choose(FEW, { only: 'a1,nope,zip', half: 'all', times: 1 })).toThrow('--only names no scene with the id nope, zip');
    expect(() => choose(FEW, { kind: 'tv,films', half: 'all', times: 1 })).toThrow('--kind takes some of: A, A2');
    expect(() => choose(FEW, { only: 'a1', half: 'held', times: 1 })).toThrow('no scene is chosen');
    expect(() => choose(FEW, { half: 'both', times: 1 })).toThrow('--half must be tune, held or all');
    expect(() => choose(FEW, { half: 'all', times: 0 })).toThrow('--times must be a whole number of 1 or more');
    expect(() => choose(FEW, { half: 'all', times: 1.5 })).toThrow('--times');
  });

  it('finds real scenes by their ids, each once', () => {
    const [first, last] = [SCENES[0].id, SCENES[SCENES.length - 1].id];
    expect(ids(choose(SCENES, { only: `${last},${first}`, half: 'all', times: 1 }))).toEqual([first, last]);
    expect(new Set(ids(SCENES)).size).toBe(SCENES.length);
    expect(pick(SCENES, null, 'all')).toHaveLength(SCENES.length);
  });
});

describe('a run that plays scenes more than once', () => {
  const line = (ok: boolean): LineResult => ({ scene: 's', kind: 'A', half: 'tune', index: 0, voice: 'wearer', say: 'x', expect: { do: 'nothing' }, ok, lit: !ok, shown: false, right: null, firstWordsMs: null, got: [], scores: [], pledges: [] });
  const played = (id: string, ok: boolean, error: string | null = null): SceneResult => ({ id, kind: 'A', half: 'tune', error, lines: error ? [] : [line(ok)] });

  it('says for each scene how many of its plays were right, naming the ones that were not right every time', () => {
    const text = report([played('a1', true), played('f1', true), played('a1', false), played('f1', true), played('a1', true), played('f1', true), played('z', true, 'refused'), played('z', true)], { url: 'ws://x', at: 'x', quietMs: 5000 });
    expect(text).toContain('## Each scene over its plays');
    expect(text).toContain('3 scenes were played more than once, and 1 of them were right on every play.');
    expect(text).toContain('- a1: 2 of 3 plays right');
    expect(text).toContain('- z: 1 of 2 plays right');
    expect(text).not.toContain('- f1:');
    expect(text).not.toContain(EM_DASH);
  });

  it('says nothing of plays when every scene was played once', () => {
    expect(report([played('a1', true), played('f1', false)], { url: 'ws://x', at: 'x', quietMs: 5000 })).not.toContain('over its plays');
  });

  it('carries the run\'s spend as a line of its own', () => {
    expect(report([], { url: 'ws://x', at: 'x', quietMs: 5000, spend: 'spend: not metered' })).toContain('\n\nSpend: not metered\n');
    expect(report([], { url: 'ws://x', at: 'x', quietMs: 5000 })).not.toContain('pend:');
  });
});
