import { describe, expect, it } from 'vitest';
import { SCENES, type Scene, type SceneLine } from '../scenes.ts';

const FOLLOW_MS = 15_000;   // the server's window after an answer in which a line may follow on from it

/** The lines of a scene where the wearer's whispered question is followed at once by this voice's question, which must stay dark. */
function followedBy(s: Scene, voice: SceneLine['voice']): SceneLine[] {
  return s.lines.filter((l, i) => {
    const before = s.lines[i - 1];
    return i > 0 && before.voice === 'wearer' && before.expect.do === 'whisper' && l.voice === voice && l.say.includes('?') && l.expect.do === 'nothing';
  });
}

describe('the scenes of a television and of strangers', () => {
  it('follow the wearer\'s whispered question with a quiz host\'s or a stranger\'s next question, dark, in both halves', () => {
    for (const [kind, voice] of [['tv', 'tv'], ['strangers', 'stranger']] as const) {
      for (const half of ['tune', 'held'] as const) {
        const lines = SCENES.filter((s) => s.kind === kind && s.half === half).flatMap((s) => followedBy(s, voice));
        expect(lines.length, `${kind} ${half}`).toBeGreaterThanOrEqual(2);
        // said once the whisper's answer is out, and while a line may still follow on from it
        for (const l of lines) {
          expect(l.pause, l.say).toBeGreaterThanOrEqual(4500);
          expect(l.pause, l.say).toBeLessThan(FOLLOW_MS);
        }
      }
    }
  });

  it('give each half its own words', () => {
    const said = (half: 'tune' | 'held') => new Set(SCENES.filter((s) => (s.kind === 'tv' || s.kind === 'strangers') && s.half === half).flatMap((s) => s.lines.map((l) => l.say)));
    const tune = said('tune');
    for (const say of said('held')) expect(tune.has(say), say).toBe(false);
  });
});
