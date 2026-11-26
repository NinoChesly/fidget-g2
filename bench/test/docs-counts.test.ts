// The docs give the bench's size as scenes.ts has it: how many scenes and lines it holds, in each half.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { census } from '../conversation.ts';
import { SCENES } from '../scenes.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** A file of the repository, as text. */
function doc(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8');
}

/** A count as the docs write it, with a comma in the thousands. */
function num(n: number): string {
  return n.toLocaleString('en-US');
}

describe('the bench\'s size in the docs', () => {
  const held = census(SCENES).all.held;
  const tune = census(SCENES).all.tune;
  const scenes = num(tune.scenes + held.scenes);
  const lines = num(tune.lines + held.lines);

  it('is the one scenes.ts has, in the README and where the measured runs begin', () => {
    expect(held.scenes).toBe(tune.scenes);
    expect(doc('README.md')).toContain(`A bench of ${scenes} invented scenes (${lines} lines:`);
    expect(doc('docs/measured.md')).toContain(
      `The bench holds ${scenes} invented scenes and ${lines} lines today, ${num(tune.scenes)} scenes in each half (${num(tune.lines)} lines for tuning, ${num(held.lines)} held back).`,
    );
  });
});
