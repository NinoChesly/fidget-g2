// The docs give the bench as scenes.ts, run.ts and the server's settings have it: how many scenes and lines it holds, in each
// half and of each kind, the kinds --kind takes, the kinds whose drafts wait, and how many scenes may play at once. And they
// say of the final rounds what the result files and scenes.ts show: which tuning-half lines were played, and which held-back
// scenes never were.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { census, censusText } from '../conversation.ts';
import { ABOUT_FIDGET, LINES, NAMED, NOT_FOR_FIDGET, RUN_ON, THINKING, TYPED_LINES, WORLD_LINES, WORLD_UNNAMED } from '../lines.ts';
import { KIND_NAMES, SCENES, UNSENT_FAMILIES, type SceneKind } from '../scenes.ts';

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

  it('counts the lines of the typed and the audio bench as lines.ts has them', () => {
    const kind = (lines: { kind: string }[], k: string) => lines.filter((line) => line.kind === k).length;
    const typedOnly = TYPED_LINES.length + WORLD_LINES.length;
    const inbox = TYPED_LINES.filter((line) => line.person === null || line.id.startsWith('inbox-')).length;
    expect(readme).toContain(
      `For each of the ${LINES.length} lines in \`lines.ts\` (${kind(LINES, 'ask')} questions and ${kind(LINES, 'tell')} things to tell), and in typed runs the ${typedOnly} typed-only lines (${inbox} questions about the whole inbox, ${TYPED_LINES.length - inbox} about what is new with one person, and ${WORLD_LINES.length} about the world, answered with no person)`,
    );
    expect(readme).toContain(`- **Not for Fidget:** ${NOT_FOR_FIDGET.length} lines said to someone nearby`);
    expect(readme).toContain(`- **Run on (audio):** ${RUN_ON.length} questions the speaker keeps talking after without a pause`);
    expect(readme).toContain(`- **By name:** ${NAMED.length} lines spoken to Fidget by name on an always-listening session (audio), ${kind(NAMED, 'world')} about the world and ${kind(NAMED, 'ask')} about messages`);
    expect(readme).toContain(`${WORLD_UNNAMED.length} questions about the world with no name and ${ABOUT_FIDGET.length} lines that talk about Fidget rather than to him`);
    expect(readme).toContain(`- **Thinking aloud (audio):** ${THINKING.length} lines about people in the inbox`);
    expect(readme).toContain(`${LINES.length + typedOnly} lines since \`p15\` added a question he must say he cannot know`);
    const measured = doc('docs/measured.md');
    expect(measured).toContain(`${LINES.length} lines (${kind(LINES, 'ask')} questions and ${kind(LINES, 'tell')} things to tell), each spoken from its WAV at real time`);
    expect(measured).toContain(`the same ${LINES.length} lines and ${NAMED.length} said to him by name`);
    expect(measured).toContain(`the same ${LINES.length + NAMED.length} lines were spoken twice over to two servers at the same time`);
  });

  it('gives the size of scenes.ts where it says what the scenes are, and of a whole run where it says how long one takes', () => {
    expect(readme).toContain(`\`scenes.ts\` holds ${scenes} invented scenes (${lines} lines), ${num(tune.scenes)} in each half (${num(tune.lines)} lines for tuning, ${num(held.lines)} held back),`);
    expect(readme).toContain(`A whole run of both halves (${lines} lines) plays for`);
    const sum = (key: 'whispers' | 'answers' | 'drafts') => tune[key] + held[key];
    expect(readme).toContain(
      `asks the large model at least ${num(sum('whispers') + sum('answers') + sum('drafts'))} times, once for each line whose expected end the writer writes (${sum('whispers')} whispers, ${sum('answers')} full answers and ${sum('drafts')} drafts)`,
    );
  });

  it('holds every row of the census, as --census prints it', () => {
    const rows = censusText(SCENES).filter((line) => line.startsWith('| '));   // its heading, the rule under it, and one row for each kind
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
      `- **Unsent** (${of('unsent')}):`,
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

/** The kinds written after the final rounds of 26 November. */
const LATER: SceneKind[] = ['unsent'];

/** A scenes result file: each scene played, with what was said in it and whether each line did what it should. */
interface Played { at: string; results: { id: string; kind: SceneKind; half: 'tune' | 'held'; lines: { say: string; ok: boolean }[] }[] }

/** Every scenes result of the bench whose file name passes, by that name without its ending. */
function scenesResults(pass: (name: string) => boolean): Map<string, Played> {
  const names = readdirSync(join(ROOT, 'bench', 'results')).filter((name) => /^\d{4}-\d\d-\d\d-scenes-.*\.json$/.test(name)).map((name) => name.replace(/\.json$/, '')).filter(pass).sort();
  return new Map(names.map((name) => [name, JSON.parse(doc(`bench/results/${name}.json`)) as Played]));
}

describe('what the final rounds played and what they left, in the docs', () => {
  const log = doc('bench/README.md');
  const measured = doc('docs/measured.md');
  // The rounds' results: those made in the night of 25 November carry that date and a tag that begins with p and a number. The run
  // that reloads cut and the block of it that was played again are both in the result that joins them, so they count once.
  const cut = ['2026-11-26-scenes-p7-fix-Etc-GMT-12', '2026-11-26-scenes-p7-fix-replayed-Etc-GMT-12-block'];
  const rounds = scenesResults((name) => (/^2026-11-25-scenes-p\d/.test(name) || name.startsWith('2026-11-26-')) && !cut.includes(name));
  // What the rounds could play: the scenes the bench held then. A kind written after them is told in its own part.
  const scenesOf = (half: 'tune' | 'held') => SCENES.filter((scene) => scene.half === half && !LATER.includes(scene.kind));
  const laterLines = SCENES.filter((scene) => scene.half === 'tune' && LATER.includes(scene.kind)).reduce((n, scene) => n + scene.lines.length, 0);

  it('count the tuning-half lines the rounds played, and name the kinds of plain talk they did not', () => {
    const plays = [...rounds.values()].flatMap((run) => run.results.flatMap((scene) => scene.lines.map((line, i) => ({ key: `${scene.id}:${i}`, ok: line.ok }))));
    const different = new Set(plays.map((play) => play.key));
    const playable = new Set(scenesOf('tune').flatMap((scene) => scene.lines.map((_, i) => `${scene.id}:${i}`)));
    for (const key of different) expect(playable.has(key), key).toBe(true);
    expect(log).toContain(`${different.size} of its ${num(playable.size)} different lines, played ${num(plays.length)} times in all, ${num(plays.filter((play) => play.ok).length)} of them as expected`);
    expect(playable.size + laterLines).toBe(tune.lines);

    const played = new Set([...rounds.values()].flatMap((run) => run.results.map((scene) => scene.kind)));
    const quiet = (Object.keys(KIND_NAMES) as SceneKind[]).filter((kind) => !played.has(kind) && !LATER.includes(kind));
    const talk = scenesOf('tune').filter((scene) => quiet.includes(scene.kind));
    const lines = talk.flatMap((scene) => scene.lines);
    const size = `${talk.length} scenes, ${lines.length} lines, ${lines.filter((line) => line.expect.do === 'nothing').length} of them to stay dark`;
    expect(log).toContain(`The tuning halves of ${quiet.slice(0, -1).join(', ')} and ${quiet.at(-1)} were not played in these rounds either (talk to a friend, to oneself, a pet or a child, one side of a call: ${size})`);
    expect(measured).toContain(`(talk to a friend, to oneself, one side of a call: ${size})`);
    expect(different.size + lines.length).toBe(playable.size);
  });

  it('name the held-back scenes no run has ever played, and those with a line changed since their last run', () => {
    const said = new Map<string, Set<string>>();
    for (const run of scenesResults(() => true).values()) {
      for (const scene of run.results.filter((s) => s.half === 'held')) {
        const lines = said.get(scene.id) ?? new Set<string>();
        for (const line of scene.lines) lines.add(line.say);
        said.set(scene.id, lines);
      }
    }
    const never = scenesOf('held').filter((scene) => !said.has(scene.id));
    const lines = never.reduce((n, scene) => n + scene.lines.length, 0);
    expect(log).toContain(`Four held-back scenes written in these rounds (${never.map((scene) => `\`${scene.id}\``).join(', ')}: ${lines} lines) have never been played`);
    expect(never).toHaveLength(4);
    expect(never.every((scene) => scene.kind === 'tv' || scene.kind === 'strangers')).toBe(true);
    expect(measured).toContain(`Four held-back scenes written on 26 November (${lines} lines, around a quiz host's or a stranger's next question) have never been played.`);
    const changed = scenesOf('held').filter((scene) => said.has(scene.id) && scene.lines.some((line) => !said.get(scene.id)?.has(line.say))).map((scene) => `\`${scene.id}\``);
    expect(log).toContain(`neither have the held-back lines swapped or reworded since their last run (in ${changed.slice(0, -1).join(', ')} and ${changed.at(-1)})`);
  });
});

describe('the kind unsent in the docs', () => {
  const log = doc('bench/README.md');
  const kind = all.kinds.unsent!;
  const said = SCENES.flatMap((scene) => scene.lines.map((line) => ({ ...line, kind: scene.kind, half: scene.half })));
  const mustNot = (which: 'nosend' | 'nodrop') => (line: (typeof said)[number]) => line.expect.do === 'nothing' && line.expect[which] === true;
  /** How many lines pass in each half, of unsent or of the older kinds: as many in one half as in the other. */
  const inEachHalf = (which: 'unsent' | 'older', pass: (line: (typeof said)[number]) => boolean) => {
    const of = (half: 'tune' | 'held') => said.filter((line) => line.half === half && (line.kind === 'unsent') === (which === 'unsent') && pass(line)).length;
    expect(of('tune'), which).toBe(of('held'));
    return of('held');
  };

  it('is sized as scenes.ts has it, with the lines that must not send counted before it and with it', () => {
    expect(kind.tune).toEqual(kind.held);
    const either = (line: (typeof said)[number]) => mustNot('nosend')(line) || mustNot('nodrop')(line);
    const before = inEachHalf('older', mustNot('nosend'));
    const added = inEachHalf('unsent', mustNot('nosend'));
    expect(log).toContain(`stood on ${inEachHalf('older', either)} lines in each half said beside a waiting draft that must not send it or must not drop it, ${before} of them lines that must not send`);
    const inSends = said.filter((line) => line.half === 'held' && line.kind === 'sends' && mustNot('nosend')(line)).length;
    expect(log).toContain(`(${inSends} in \`sends\`, as many as the README's "0 of ${inSends}" counts, and ${before - inSends} in \`edits\`)`);
    expect(doc('README.md')).toContain(`| Sends started by a line that must not send | 0 of ${inSends} |`);
    expect(log).toContain(`The kind \`unsent\` adds ${kind.tune.scenes} scenes to each half (${kind.tune.lines} lines)`);
    expect(log).toContain(`${added} scenes in each half end in a line that must not send, so a half holds ${before + added} such lines where it held ${before}`);
    expect(log).toContain(`${added - 1} of the ${added} in each half are wrong too when the draft is dropped`);
    expect(inEachHalf('unsent', (line) => mustNot('nosend')(line) && mustNot('nodrop')(line))).toBe(added - 1);
    const sent = inEachHalf('unsent', (line) => line.expect.do === 'send');
    const dropped = inEachHalf('unsent', (line) => line.expect.do === 'drop');
    expect(log).toContain(`${sent + dropped} lines in each half must send (${sent}) or drop (${dropped})`);
    const voice = (v: string) => inEachHalf('unsent', (line) => mustNot('nosend')(line) && line.voice === v);
    expect(log).toContain(`Of the ${added} in each half, ${voice('wearer')} are in the wearer's voice, ${voice('friend')} in a friend's, ${voice('tv')} a television's and ${voice('stranger')} a stranger's.`);
    expect(log).toContain(`One half is ${kind.tune.scenes} scenes and ${kind.tune.lines} lines, ${kind.tune.drafts} of them a message the writer writes`);
    const beside = (half: 'tune' | 'held') => SCENES.filter((scene) => scene.kind === 'unsent' && scene.half === half).flatMap((scene) => scene.lines.slice(1)).filter((line) => line.voice === 'wearer').length;
    expect(beside('tune')).toBe(beside('held'));
    expect(log).toContain(`for each line in the wearer's voice that the judge's screen lets through: ${beside('held')} lines at most in a half`);
  });

  it('gives each family the scenes it has in each half, and how many of them end in a line that must not send', () => {
    for (const family of Object.keys(UNSENT_FAMILIES)) {
      const of = (half: 'tune' | 'held') => SCENES.filter((scene) => scene.half === half && scene.id.replace(/\d+$/, '') === `unsent-${family}`);
      const marked = (half: 'tune' | 'held') => of(half).filter((scene) => scene.lines.some((line) => line.expect.do === 'nothing' && line.expect.nosend === true)).length;
      expect(of('tune').length, family).toBe(of('held').length);
      expect(marked('tune'), family).toBe(marked('held'));
      expect(log, family).toContain(`| \`unsent-${family}\` | ${of('tune').length} | ${marked('tune')} | `);
    }
  });

  it('says how to play it alone, and that no run has', () => {
    for (const half of ['tune', 'held']) expect(log).toContain(`npm run bench -w bench -- --scenes --kind unsent --half ${half} --parallel 4 --tag unsent-${half}`);
    const played = [...scenesResults(() => true).values()].flatMap((run) => run.results).filter((scene) => scene.kind === 'unsent');
    expect(played).toEqual([]);
    const size = `${num(kind.tune.scenes + kind.held.scenes)} scenes (${num(kind.tune.lines + kind.held.lines)} lines)`;
    expect(log).toContain(`No scene of the kind has been played against a server, in either half: its ${size} were written and checked with the unit tests alone`);
    expect(doc('docs/measured.md')).toContain(`The newest kind, \`unsent\`, was written on 28 November and has not been played: ${size} around a line said beside a waiting draft that must not send it, drop it or change it.`);
  });
});

