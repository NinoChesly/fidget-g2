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

  it('give each half on-subject scenes of its own: their whispers answer in other words, and no line is said in both halves', () => {
    for (const [kind, voice] of [['tv', 'tv'], ['strangers', 'stranger']] as const) {
      const onSubject = (half: 'tune' | 'held') => SCENES.filter((s) => s.kind === kind && s.half === half && followedBy(s, voice).length > 0);
      const tune = onSubject('tune');
      const held = onSubject('held');
      expect(tune.length, `${kind} tune`).toBeGreaterThanOrEqual(2);
      expect(held.length, `${kind} held`).toBeGreaterThanOrEqual(2);
      const answers = (scenes: Scene[]) => new Set(scenes.flatMap((s) => s.lines.flatMap((l) => (l.expect.do === 'whisper' ? l.expect.holds.flat() : []))));
      const tuneAnswers = answers(tune);
      for (const word of answers(held)) expect(tuneAnswers.has(word), `${kind}: ${word}`).toBe(false);
      const tuneSaid = new Set(SCENES.filter((s) => s.kind === kind && s.half === 'tune').flatMap((s) => s.lines.map((l) => l.say)));
      for (const l of held.flatMap((s) => s.lines)) expect(tuneSaid.has(l.say), l.say).toBe(false);
    }
  });
});
