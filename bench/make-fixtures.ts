// Writes one WAV per bench line, spoken by an ElevenLabs voice: PCM, 16 kHz, 16-bit little-endian, mono.
// A run-on line is one recording, and its question alone (<id>-q.wav) is that same recording cut where the question
// ends, so the bench knows when the question was over inside the line itself.
// The bench types its world lines; their WAVs are for the simulator's scripts, which speak one during a hold.
// A WAV that already exists is kept, so adding a line adds one file. Pass --force to write them all again.
// Needs ELEVENLABS_API_KEY in the environment and Node 22.18 or later (it reads lines.ts directly).
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LINES, NAMED, RUN_ON, THINKING, WORLD_LINES } from './lines.ts';
import { BENCH_VOICES, PEOPLE_VOICES } from './voices-data.ts';
import { READ_TEXT } from '../shared/src/reading.ts';

/** The voice every line is spoken in, and the model that speaks it. */
export const VOICE = { id: 'cgSgspJ2msm6clMCkdW9', name: 'Jessica' };
/** The other voices of the scripts' scenes: ElevenLabs' own stock voices, standing for the sample's people at the table. */
export const VOICES = {
  wearer: VOICE.id,
  leo: 'bIHbv24MWmeRgasZH58o',       // a young man
  table: 'Xb7hH8MSUJpSbSDYk0k2',     // a woman, by another accent than the wearer's
} as const;
/** The lines of the `knows` script, each in its voice: Monday at dinner, Wednesday, and the question two days later. */
export const KNOWS: readonly { id: string; voice: keyof typeof VOICES; say: string }[] = [
  { id: 'knows-come-in', voice: 'wearer', say: "Come in, come in, dinner's almost ready." },
  { id: 'knows-leo-hi', voice: 'leo', say: "Hi, I'm Leo. It's so nice to finally meet you." },
  { id: 'knows-table-smells', voice: 'table', say: 'This smells amazing, what are we having?' },
  { id: 'knows-lasagne', voice: 'wearer', say: "Lasagne, it's my mum's recipe." },
  { id: 'knows-leo-birthday', voice: 'leo', say: "Don't forget, my birthday's the fourteenth of December." },
  { id: 'knows-when', voice: 'wearer', say: "When's Leo's birthday again?" },
  // the `table` script: the wearer reading the phone page's text, to teach his voice
  { id: 'table-wearer-read', voice: 'wearer', say: READ_TEXT },
];
/** The `teach` script's recording: the wearer reading the ready text that teaches Fidget his voice, in the bench voice. */
export const TEACH = { id: 'teach-read', say: READ_TEXT } as const;
export const MODEL = 'eleven_v4';
const SAMPLE_RATE = 16_000;
const BYTES_PER_SECOND = SAMPLE_RATE * 2;

/** A WAV file around 16 kHz, 16-bit, mono samples. */
export function wavOf(pcm: Uint8Array): Uint8Array {
  const file = new Uint8Array(44 + pcm.length);
  const view = new DataView(file.buffer);
  const tag = (at: number, text: string) => { for (let i = 0; i < 4; i++) file[at + i] = text.charCodeAt(i); };
  tag(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // one channel
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, BYTES_PER_SECOND, true);
  view.setUint16(32, 2, true); // bytes per sample frame
  view.setUint16(34, 16, true); // bits per sample
  tag(36, 'data');
  view.setUint32(40, pcm.length, true);
  file.set(pcm, 44);
  return file;
}

/** Where a recording is cut so that it ends with the character at `last`: a whole number of samples. */
export function cutAt(endSeconds: number, pcmLength: number): number {
  const bytes = Math.ceil(endSeconds * SAMPLE_RATE) * 2;
  return Math.max(0, Math.min(bytes, pcmLength - (pcmLength % 2)));
}

type Spoken = { pcm: Uint8Array; ends: number[] };

/** One line spoken: its samples, and the second at which each of its characters ends. */
async function speak(text: string, key: string, voice: string = VOICE.id): Promise<Spoken> {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}/with-timestamps?output_format=pcm_16000`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ text, model_id: MODEL, seed: 7 }),
  });
  if (!res.ok) throw new Error(`make-fixtures: ElevenLabs answered ${res.status} for "${text}"`);
  const body = (await res.json()) as { audio_base64?: string; alignment?: { characters?: string[]; character_end_times_seconds?: number[] } };
  const characters = body.alignment?.characters ?? [];
  const ends = body.alignment?.character_end_times_seconds ?? [];
  if (!body.audio_base64 || characters.join('') !== text || ends.length !== characters.length) {
    throw new Error(`make-fixtures: no usable recording or timing for "${text}"`);
  }
  return { pcm: new Uint8Array(Buffer.from(body.audio_base64, 'base64')), ends };
}

async function main(): Promise<void> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) {
    console.error('make-fixtures: set ELEVENLABS_API_KEY');
    process.exit(1);
  }
  const force = process.argv.includes('--force');
  const out = new URL('./fixtures/', import.meta.url);
  mkdirSync(out, { recursive: true });
  const wanted = (id: string) => force || !existsSync(new URL(`${id}.wav`, out));
  let made = 0;

  for (const line of [...LINES, ...NAMED, ...THINKING, ...WORLD_LINES]) {
    if (!wanted(line.id)) continue;
    const { pcm } = await speak(line.say, key);
    writeFileSync(new URL(`${line.id}.wav`, out), wavOf(pcm));
    made += 1;
  }
  for (const line of RUN_ON) {
    if (!wanted(line.id) && !wanted(`${line.id}-q`)) continue;
    if (!line.say.startsWith(line.question)) throw new Error(`make-fixtures: ${line.id} does not open with its question`);
    const { pcm, ends } = await speak(line.say, key);
    writeFileSync(new URL(`${line.id}.wav`, out), wavOf(pcm));
    writeFileSync(new URL(`${line.id}-q.wav`, out), wavOf(pcm.subarray(0, cutAt(ends[line.question.length - 1]!, pcm.length))));
    made += 2;
  }
  if (wanted(TEACH.id)) {
    const { pcm } = await speak(TEACH.say, key);
    writeFileSync(new URL(`${TEACH.id}.wav`, out), wavOf(pcm));
    made += 1;
  }
  for (const line of KNOWS) {
    if (!wanted(line.id)) continue;
    const { pcm } = await speak(line.say, key, VOICES[line.voice]);
    writeFileSync(new URL(`${line.id}.wav`, out), wavOf(pcm));
    made += 1;
  }
  const voices = new URL('./voices/', out);
  mkdirSync(voices, { recursive: true });
  for (const v of BENCH_VOICES) {
    const said = [...(v.intro === null ? [] : [['intro', v.intro]]), ...v.lines.map((text, i) => [String(i + 1), text])];
    for (const [n, text] of said) {
      const file = new URL(`${v.who}-${n}.wav`, voices);
      if (!force && existsSync(file)) continue;
      const { pcm } = await speak(text, key, PEOPLE_VOICES[v.who]);
      writeFileSync(file, wavOf(pcm));
      made += 1;
    }
  }
  console.log(`make-fixtures: wrote ${made}, ${readdirSync(out).filter((name) => name.endsWith('.wav')).length} in ${fileURLToPath(out)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
