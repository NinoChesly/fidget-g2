// The voices bench: how often a voice he knows is named right, and how often a name is wrong. Each of the sample's people said who
// they are once ("Hi, I'm Leo, nice to meet you."), and that line is the clip he keeps of them, as after one introduction. Then
// every line of every voice in fixtures/voices, the people's and four voices nobody knows (three like one of the people), is matched
// against the voices he keeps with the server's own matcher, live on the speech service. Three tables: two people known, four, and
// four whose clips grew by their first line (as after one line was known), their other lines then matched.
// Two ways to tell, each the server's own: by ear (the speech service; needs ELEVENLABS_API_KEY), or with --embed <url> by print,
// against a running embedder (server/embedder/server.py). Writes results/voices/<UTC date>-voices[-prints][-<n>].json and prints the
// rates. `npm run voices -w bench` bundles it with the server's matchers and runs it.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CANDIDATES_MAX, SHARE_BAR, trimmed, whoseVoice, type Candidate } from '../server/src/engine/prints.ts';
import { NAME_BAR, byPrint, printOf } from '../server/src/engine/voiceprint.ts';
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

/** Whose voice a line is among the people known, each kept as the sound of their introduction (and, grown, of their first line). */
type Tell = (line: Uint8Array, kept: { id: string; sound: Uint8Array }[]) => Promise<string | null>;

/** By ear: the speech service hears each kept voice's clip beside the line (the server's whoseVoice). */
function byEar(key: string): Tell {
  const deps = { fetch, key, set: (fn: () => void, ms: number) => setTimeout(fn, ms), clear: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>) };
  return async (line, kept) => {
    const got = await whoseVoice(line, kept.map((k): Candidate => ({ id: k.id, clip: k.sound })), null, deps);
    return typeof got === 'string' ? got : null;
  };
}

/** By print: the embedder at `url` gives each kept voice's print and the line's (the server's byPrint). */
function byPrints(url: string): Tell {
  const embed = async (pcm: Uint8Array) => {
    const res = await fetch(new URL('/embed', url), { method: 'POST', body: pcm.slice().buffer as ArrayBuffer });
    return res.ok ? printOf(await res.json()) : null;
  };
  const prints = new Map<Uint8Array, Promise<Float32Array | null>>();
  const set = (fn: () => void, ms: number) => setTimeout(fn, ms);
  const clear = (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>);
  return async (line, kept) => {
    const printed = (await Promise.all(kept.map(async (k) => {
      if (!prints.has(k.sound)) prints.set(k.sound, embed(trimmed(k.sound)));
      const print = await prints.get(k.sound)!;
      return print === null ? [] : [{ id: k.id, print, secs: trimmed(k.sound).length / 32_000 }];
    }))).flat();
    const heard = await byPrint(line, printed, embed, set, clear);
    return heard.kind === 'voice' ? heard.id : null;
  };
}

async function main(): Promise<void> {
  const at = process.argv.indexOf('--embed');
  const url = at > 0 ? process.argv[at + 1] : null;
  const key = process.env.ELEVENLABS_API_KEY;
  if (url === null && !key) {
    console.error('voices: set ELEVENLABS_API_KEY, or give --embed <the embedder\'s url>');
    process.exit(1);
  }
  const tell = url !== null ? byPrints(url) : byEar(key!);
  const rows: Row[] = [];
  const play = async (known: readonly string[], kept: { id: string; sound: Uint8Array }[], first: number, grown: boolean) => {
    const jobs = BENCH_VOICES.flatMap((v) => v.lines.map((_, i) => ({ who: v.who, line: i + 1 }))).filter((j) => j.line >= first);
    let next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const job = jobs[next++];
        const t0 = performance.now();
        const named = await tell(pcmOf(`./fixtures/voices/${job.who}-${job.line}.wav`), kept);
        rows.push({ known: [...known], ...job, named, ms: Math.round(performance.now() - t0), ...(grown ? { grown: true as const } : {}) });
      }
    };
    await Promise.all([worker(), worker()]);
  };
  for (const known of KNOWN_SETS) {
    if (known.length > CANDIDATES_MAX) throw new Error('voices: more people known than one line is heard against');
    await play(known, known.map((who) => ({ id: who, sound: pcmOf(`./fixtures/voices/${who}-intro.wav`) })), 1, false);
    const r = rates(rows.filter((x) => x.known.join() === known.join() && x.grown !== true));
    console.log(`${known.length} known (${known.join(', ')}): named right ${r.right}/${r.knownLines}, named wrong ${r.wrongKnown}/${r.knownLines}; voices not known given a name ${r.wrongOther}/${r.otherLines}`);
  }
  const join = (a: Uint8Array, b: Uint8Array) => { const all = new Uint8Array(a.length + b.length); all.set(a, 0); all.set(b, a.length); return all; };
  await play(GROWN, GROWN.map((who) => ({ id: who, sound: join(pcmOf(`./fixtures/voices/${who}-intro.wav`), pcmOf(`./fixtures/voices/${who}-1.wav`)) })), 2, true);
  const r = rates(rows.filter((x) => x.grown === true));
  console.log(`${GROWN.length} known, clips grown by one line: named right ${r.right}/${r.knownLines}, named wrong ${r.wrongKnown}/${r.knownLines}; voices not known given a name ${r.wrongOther}/${r.otherLines}`);
  const day = new Date().toISOString().slice(0, 10);
  mkdirSync(new URL('./results/voices/', import.meta.url), { recursive: true });
  const kind = url !== null ? '-prints' : '';
  let file = `./results/voices/${day}-voices${kind}.json`;
  for (let n = 2; existsSync(new URL(file, import.meta.url)); n += 1) file = `./results/voices/${day}-voices${kind}-${n}.json`;
  // by: by ear (the speech service, with bar the share of a line's words that had to be on a voice) or by print (NAME_BAR)
  const how = url !== null ? { by: 'print', bar: NAME_BAR } : { by: 'ear', bar: SHARE_BAR };
  writeFileSync(new URL(file, import.meta.url), `${JSON.stringify({ at: new Date().toISOString(), ...how, sets: KNOWN_SETS, grown: GROWN, rows }, null, 1)}\n`);
  console.log(`voices: wrote ${file}`);
}

if (process.argv[1]?.endsWith('voices.mjs') || process.argv[1]?.endsWith('voices.ts')) await main();
