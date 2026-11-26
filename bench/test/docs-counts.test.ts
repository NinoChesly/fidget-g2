// The docs give the bench as scenes.ts, run.ts and the server's settings have it: how many scenes and lines it holds, in each
// half and of each kind, the kinds --kind takes, the kinds whose drafts wait, and how many scenes may play at once.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { census, censusText } from '../conversation.ts';
import { KIND_NAMES, SCENES, type SceneKind } from '../scenes.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** A file of the repository, as text. */
function doc(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8');
}

/** A count as the docs write it, with a comma in the thousands. */
function num(n: number): string {
  return n.toLocaleString('en-US');
}

/** The settings wrangler.jsonc gives the server (it holds whole-line comments only). */
function serverVars(): Record<string, string> {
  return (JSON.parse(doc('server/wrangler.jsonc').replace(/^\s*\/\/.*$/gm, '')) as { vars: Record<string, string> }).vars;
}

const all = census(SCENES);
const { tune, held } = all.all;
const scenes = num(tune.scenes + held.scenes);
const lines = num(tune.lines + held.lines);
/** A kind's scenes, in both halves. */
const of = (kind: SceneKind) => (all.kinds[kind]?.tune.scenes ?? 0) + (all.kinds[kind]?.held.scenes ?? 0);

describe('the bench\'s size in the docs', () => {
  it('is the one scenes.ts has, in the README and where the measured runs begin', () => {
    expect(held.scenes).toBe(tune.scenes);
    expect(doc('README.md')).toContain(`A bench of ${scenes} invented scenes (${lines} lines:`);
    expect(doc('docs/measured.md')).toContain(
      `The bench holds ${scenes} invented scenes and ${lines} lines today, ${num(tune.scenes)} scenes in each half (${num(tune.lines)} lines for tuning, ${num(held.lines)} held back).`,
    );
  });
});

describe('the bench\'s own README', () => {
  const readme = doc('bench/README.md');

  it('gives the size of scenes.ts where it says what the scenes are, and of a whole run where it says how long one takes', () => {
    expect(readme).toContain(`\`scenes.ts\` holds ${scenes} invented scenes (${lines} lines), ${num(tune.scenes)} in each half (${num(tune.lines)} lines for tuning, ${num(held.lines)} held back),`);
    expect(readme).toContain(`A whole run of both halves (${lines} lines) plays for`);
    const sum = (key: 'whispers' | 'answers' | 'drafts') => tune[key] + held[key];
    expect(readme).toContain(
      `asks the large model at least ${num(sum('whispers') + sum('answers') + sum('drafts'))} times, once for each line whose expected end the writer writes (${sum('whispers')} whispers, ${sum('answers')} full answers and ${sum('drafts')} drafts)`,
    );
  });

  it('holds every row of the census, as --census prints it', () => {
    const rows = censusText(SCENES).filter((line) => line.startsWith('| '));   // its heading, the rule under it, and a row a kind
    expect(rows).toHaveLength(Object.keys(KIND_NAMES).length + 2);
    for (const row of rows) expect(readme, row).toContain(`${row}\n`);
  });

  it('gives each kind it describes the number of scenes scenes.ts has of it', () => {
    expect(of('tv')).toBe(of('strangers'));
    expect(all.kinds.tv?.tune.scenes).toBe(all.kinds.tv?.held.scenes);
    for (const said of [
      `- **The wearer and a friend** (${of('friend')} scenes):`,
      `- **A television** and **strangers** (${of('tv')} scenes each, ${all.kinds.tv?.tune.scenes} in each half):`,
      `- **Right or silent:** ${of('known')} questions with a known short answer, and ${of('unknowable')} he cannot know`,
      `- **Live** (${of('live')}):`,
      `- **Follow-ups** (${of('followup')}):`,
      `- **Again** (${of('again')}):`,
      `- **After** (${of('after')}):`,
      `- **Replies** (${of('replies')}):`,
      `- **Context** (${of('context')}) and **Edits** (${of('edits')}):`,
      `- **Sends** (${of('sends')}):`,
      `- **Promises** (${of('promises')}):`,
      `- **Reply** (${of('reply')}):`,
      `- **Arrives** (${of('arrives')}):`,
    ]) expect(readme, said).toContain(said);
  });

  it('names the kinds --kind takes, the kinds whose drafts wait, and --zone and --census beside them', () => {
    expect(readme).toContain(`Options: \`--kind\` (some of ${Object.keys(KIND_NAMES).join(', ')}), \`--half tune|held|all\``);
    const [last, ...first] = all.keeps.map((kind) => `\`${kind}\``).reverse();
    expect(readme).toContain(`A draft is dropped at once, except in ${first.reverse().join(', ')} and ${last}, whose scenes keep it waiting as the lens does`);
    expect(readme).toContain('`--zone <zone>` (the wearer\'s zone every session opens in');
    expect(readme).toContain('`--census` prints what `scenes.ts` holds, per kind and half, with no server.');
    expect(readme).toContain('`results/<UTC date>-<mode>[-<tag>][-<n>].json`');
    expect(readme).toContain('`results/<UTC date>-scenes[-tag][-<n>].json`');
  });

  it('bounds --parallel, the opens a minute and a session\'s calls as the server\'s settings do', () => {
    const vars = serverVars();
    expect(readme).toContain(`at most ${vars.OPEN_SESSIONS_PER_ADDRESS}, since the server lets one address hold ${vars.OPEN_SESSIONS_PER_ADDRESS} sessions open`);
    expect(readme).toContain(`(the server lets one address open ${vars.OPENS_PER_MINUTE} sessions a minute)`);
    expect(readme).toContain(`the budget is ${num(Number(vars.CALL_BUDGET))} calls, which a session meets long after it renews at two hours`);
    expect(readme).toContain(`\`--var STT_MODEL:scribe_v3_live\` for the other speech model`);
    expect(vars.STT_MODEL).toBe('scribe_v2_realtime');
  });

  it('gives the pace of a run as the runs of 26 November had it', () => {
    // A run of a hundred lines or more that no reload cut into; a result put together from two passes has no single start and end.
    const paces = readdirSync(join(ROOT, 'bench', 'results'))
      .filter((name) => /^2026-11-26-scenes-.*\.json$/.test(name) && !name.includes('replayed'))
      .map((name) => JSON.parse(doc(`bench/results/${name}`)) as { at: string; began?: string; results: { error: string | null; lines: unknown[] }[] })
      .filter((run) => run.began !== undefined && run.results.every((scene) => scene.error === null))
      .map((run) => ({ lines: run.results.reduce((n, scene) => n + scene.lines.length, 0), minutes: (Date.parse(run.at) - Date.parse(run.began ?? run.at)) / 60_000 }))
      .filter((run) => run.lines >= 100)
      .map((run) => run.lines / run.minutes);
    expect(paces.length).toBeGreaterThan(10);
    expect(readme).toContain(`the runs of 26 November of a hundred lines or more played ${Math.floor(Math.min(...paces))} to ${Math.ceil(Math.max(...paces))} lines a minute`);
  });
});
