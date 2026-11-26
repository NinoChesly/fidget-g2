// The examples a writer is given for who is waiting, for a change to the draft that waits and for a promise with no name said
// are neutral: none is a message of the sample inbox, an answer the README or the docs quote, or a line of the bench, and none
// names anyone of the sample inbox.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SAMPLE_CHATS, type SampleLine } from '../src/inbox/sample-data';
import { systemFor, userFor } from '../src/writer/prompts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const text = (path: string) => readFileSync(join(ROOT, path), 'utf8').toLowerCase();

/** What each writer is told, and the examples it is given there. */
const GIVEN: { where: string; told: string; examples: string[] }[] = [
  {
    where: 'who is waiting',
    told: systemFor('inbox', true),
    examples: ['Kim asks if the rehearsal has moved to Thursday, and Ben wants the guest list. Ola and Pia wrote too.'],
  },
  {
    where: 'a change to the draft that waits',
    told: userFor({ kind: 'tell', said: 'Make it shorter.', to: 'Mia Korhonen', network: 'telegram', chat: [], draft: 'On my way.' }, 'UTC'),
    examples: [
      "I've got the banner.", "add that I've got the balloons", "I've got the banner and the balloons.",
      "I'm going to be about an hour late because I had a puncture just outside town and had to wait for the tow truck.", 'An hour late, I had a puncture.',
    ],
  },
  { where: 'a promise with no name said', told: systemFor('pledge'), examples: ['Your coach sends you the plan on Monday.'] },
];

const EXAMPLES = GIVEN.flatMap((g) => g.examples.map((example) => ({ where: g.where, example })));
/** Every message of the sample inbox, in every form a planned line has, and what each person writes back. */
const SAMPLE = SAMPLE_CHATS.flatMap((c) => [c.reply, ...c.lines.flatMap((l): SampleLine[] => ('plan' in l ? l.plan.map(([, line]) => line) : [l])).map((line) => line[2])]);

describe('the examples a writer is given', () => {
  it('are in what it is told, as listed here', () => {
    for (const g of GIVEN) for (const example of g.examples) expect(g.told, `${g.where}: ${example}`).toContain(example);
  });

  it('are no line of the bench', () => {
    const bench = ['bench/scenes.ts', 'bench/lines.ts'].map(text).join('\n');
    for (const { where, example } of EXAMPLES) expect(bench.includes(example.toLowerCase()), `${where}: ${example}`).toBe(false);
  });

  it('are no message of the sample inbox, and hold none', () => {
    const whole = SAMPLE.filter((line) => line.split(/\s+/).length >= 3).map((line) => line.toLowerCase());
    for (const { where, example } of EXAMPLES) {
      const e = example.toLowerCase();
      for (const line of whole) expect(e.includes(line) || line.includes(e), `${where}: ${example} / ${line}`).toBe(false);
    }
  });

  it('name nobody of the sample inbox', () => {
    const names = SAMPLE_CHATS.flatMap((c) => c.name.split(' '));
    for (const { where, example } of EXAMPLES) for (const name of names) expect(new RegExp(`\\b${name}\\b`, 'i').test(example), `${where}: ${name}`).toBe(false);
  });

  it('are quoted nowhere in the README, the guide for judges or the docs', () => {
    const docs = ['README.md', 'JUDGES.md', 'docs/try-it.md', 'docs/how-it-works.md', 'docs/measured.md', 'docs/safety.md', 'bench/README.md'].map(text).join('\n');
    for (const { where, example } of EXAMPLES) expect(docs.includes(example.toLowerCase()), `${where}: ${example}`).toBe(false);
  });
});
