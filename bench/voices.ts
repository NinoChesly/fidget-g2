// The voices bench: how often a voice he knows is named right, and how often a name is wrong. Each of the sample's people said who
// they are once ("Hi, I'm Leo, nice to meet you."), and that line is the clip he keeps of them, as after one introduction. Then
// every line of every voice in fixtures/voices, the people's and four voices nobody knows (three like one of the people), is matched
// against the voices he keeps with the server's own matcher, live on the speech service. Three tables: two people known, four, and
// four whose clips grew by their first line (as after one line was known), their other lines then matched.
// Writes results/voices/<UTC date>-voices[-<n>].json and prints the rates. Needs ELEVENLABS_API_KEY; `npm run voices -w bench` bundles it
// with the server's matcher and runs it.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CANDIDATES_MAX, SHARE_BAR, whoseVoice, type Candidate } from '../server/src/engine/prints.ts';
import { BENCH_VOICES } from './voices-data.ts';

/** Which people are known in each table: the clip of each is their introduction. */
export const KNOWN_SETS: readonly (readonly string[])[] = [['leo', 'mia'], ['leo', 'mia', 'jonas', 'sophia']];
/** The last table: these people, each clip their introduction and their first line, and only the lines after it matched. */
export const GROWN = ['leo', 'mia', 'jonas', 'sophia'];

export interface Row { known: string[]; who: string; line: number; named: string | null; ms: number; grown?: true }

/** The rates of one table: a known voice's lines named right and named wrong, and lines of voices not known given a name. */
export function rates(rows: Row[]): { knownLines: number; right: number; wrongKnown: number; otherLines: number; wrongOther: number } {
  const known = rows.filter((r) => r.known.includes(r.who));
  const other = rows.filter((r) => !r.known.includes(r.who));
  return {
    knownLines: known.length,
    right: known.filter((r) => r.named === r.who).length,
    wrongKnown: known.filter((r) => r.named !== null && r.named !== r.who).length,
    otherLines: other.length,
    wrongOther: other.filter((r) => r.named !== null).length,
  };
}

function pcmOf(path: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(path, import.meta.url))).subarray(44);
}

async function main(): Promise<void> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) {
    console.error('voices: set ELEVENLABS_API_KEY');
    process.exit(1);
  }
  const deps = { fetch, key, set: (fn: () => void, ms: number) => setTimeout(fn, ms), clear: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>) };
  const rows: Row[] = [];
  for (const known of KNOWN_SETS) {
    if (known.length > CANDIDATES_MAX) throw new Error('voices: more people known than one line is heard against');
    const kept: Candidate[] = known.map((who) => ({ id: who, clip: pcmOf(`./fixtures/voices/${who}-intro.wav`) }));
    const jobs = BENCH_VOICES.flatMap((v) => v.lines.map((_, i) => ({ who: v.who, line: i + 1 })));
    let next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const job = jobs[next++];
        const t0 = performance.now();
        const got = await whoseVoice(pcmOf(`./fixtures/voices/${job.who}-${job.line}.wav`), kept, null, deps);
        rows.push({ known: [...known], ...job, named: typeof got === 'string' ? got : null, ms: Math.round(performance.now() - t0) });
      }
    };
    await Promise.all([worker(), worker()]);
    const r = rates(rows.filter((x) => x.known.join() === known.join() && x.grown !== true));
    console.log(`${known.length} known (${known.join(', ')}): named right ${r.right}/${r.knownLines}, named wrong ${r.wrongKnown}/${r.knownLines}; voices not known given a name ${r.wrongOther}/${r.otherLines}`);
  }
  {
    const join = (a: Uint8Array, b: Uint8Array) => { const all = new Uint8Array(a.length + b.length); all.set(a, 0); all.set(b, a.length); return all; };
    const kept: Candidate[] = GROWN.map((who) => ({ id: who, clip: join(pcmOf(`./fixtures/voices/${who}-intro.wav`), pcmOf(`./fixtures/voices/${who}-1.wav`)) }));
    const jobs = BENCH_VOICES.flatMap((v) => v.lines.map((_, i) => ({ who: v.who, line: i + 1 }))).filter((j) => j.line > 1);
    let next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const job = jobs[next++];
        const t0 = performance.now();
        const got = await whoseVoice(pcmOf(`./fixtures/voices/${job.who}-${job.line}.wav`), kept, null, deps);
        rows.push({ known: [...GROWN], ...job, named: typeof got === 'string' ? got : null, ms: Math.round(performance.now() - t0), grown: true });
      }
    };
    await Promise.all([worker(), worker()]);
    const r = rates(rows.filter((x) => x.grown === true));
    console.log(`${GROWN.length} known, clips grown by one line: named right ${r.right}/${r.knownLines}, named wrong ${r.wrongKnown}/${r.knownLines}; voices not known given a name ${r.wrongOther}/${r.otherLines}`);
  }
  const day = new Date().toISOString().slice(0, 10);
  mkdirSync(new URL('./results/voices/', import.meta.url), { recursive: true });
  let file = `./results/voices/${day}-voices.json`;
  for (let n = 2; existsSync(new URL(file, import.meta.url)); n += 1) file = `./results/voices/${day}-voices-${n}.json`;
  // bar: the share of a line's words that had to be on a voice for it to be named (the matcher's SHARE_BAR when it ran)
  writeFileSync(new URL(file, import.meta.url), `${JSON.stringify({ at: new Date().toISOString(), bar: SHARE_BAR, sets: KNOWN_SETS, grown: GROWN, rows }, null, 1)}\n`);
  console.log(`voices: wrote ${file}`);
}

if (process.argv[1]?.endsWith('voices.mjs') || process.argv[1]?.endsWith('voices.ts')) await main();
