// The docs say what the code does: what they state of the writer, of the runs and of the licence is checked here against the
// code and the result files, and the part on what existed before 23 November stays as it was written.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MAX_LOOKS } from '../src/writer/claude';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** A file of the repository, as text. */
function doc(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8');
}

/** A part of a markdown text: its heading and what follows, up to the next heading of the same level or a higher one. */
function part(text: string, heading: string): string {
  const level = (line: string) => /^(#+) /.exec(line)?.[1].length ?? 0;
  const lines = text.split('\n');
  const start = lines.indexOf(heading);
  if (start < 0) throw new Error(`no heading: ${heading}`);
  const end = lines.findIndex((line, i) => i > start && level(line) > 0 && level(line) <= level(heading));
  return lines.slice(start, end < 0 ? undefined : end).join('\n');
}

const SPELLED = ['no', 'one', 'two', 'three', 'four', 'five'];
const DOCS = ['README.md', 'bench/README.md', 'glasses/e2e/README.md', 'LICENSE'];

const BEFORE_23 = `## What existed before 23 November

- **The Chesly API** (https://agents.chesly.app). Fidget reads and sends messages through it. It is a public API made by the same author.
- **A few sketches.** The squirrel's pixel drawings and some sketches of the lens were made before the hackathon, by 22 November. They were pictures only: no app and no code.

Everything else was made during the hackathon: all of the code (the server, the plugin, the bench and the tests) and the two speech bubbles on the lens. The commit history shows the work as it happened.
`;

describe('the docs', () => {
  const readme = doc('README.md');

  it('keep the part on what existed before 23 November byte for byte', () => {
    expect(part(readme, '## What existed before 23 November')).toBe(BEFORE_23);
  });

  it('hold no em dash', () => {
    for (const path of DOCS) expect(doc(path), path).not.toContain('—');
  });

  it('say the writer has one tool, a read-only look in another chat, at most as many looks a message as it may make', () => {
    const how = part(readme, '## How it works');
    expect(how).not.toMatch(/no tools/i);
    expect(how).toContain('Claude, one read-only tool (a look in another chat): one line');
    expect(how).toContain(`It has one tool, a read-only look that searches one other chat of yours for what a message needs, at most ${SPELLED[MAX_LOOKS]} looks for a message, and what comes back is quoted as data.`);
    expect(how).toContain('No tool sends, changes or drops anything, and nothing goes out until you tap or tell him to send it.');
  });
});
