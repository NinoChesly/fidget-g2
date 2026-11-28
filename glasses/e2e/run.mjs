// Runs the plugin's script mode in Even's simulator and keeps a picture of every card.
//
//   npm run e2e -w glasses -- --script incoming,shots,today,anything,twenty,voice,promises,voices [--film] [--lane] [--simulator <path>]
//   npm run e2e -w glasses -- --script tour [--film] [--lane]       (or tour-phone, or tour-idle: the onboarding, from its first phone screen)
//   npm run e2e -w glasses -- --gallery [--part reads] [--lane] [--plugin-port 5318] [--automation-port 9943]
//
// It expects Fidget's server on 127.0.0.1:8787 (or --server-port) and the plugin's dev server on 127.0.0.1:5317 (or --plugin-port).
// With --gallery it plays the gallery of cards (?gallery=1), which needs no server.
// It starts one simulator, reads the page's console for `fidget:card` and `fidget:script` lines,
// saves the lens 1.2 s after each new card (and at 3.5 s while it is still up), stops the simulator, and writes out/index.html.
// With --film it also films the lens as often as the simulator answers, into out/film/, and saves the phone page once.
// With --lane the app paces its writes as real glasses would (?lane=1), and out/lane.txt holds the lane's log.
// Exit 0 only when every script ended done, showed its cards in order, sent nothing (twenty, voice, today, anything, voices,
// promises) or no more than its own sends, and showed on its waiting drafts what it must (reply, arrives).

import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('./out/', import.meta.url));

const LIMIT_MS = 10 * 60_000;   // the whole run
const GALLERY_LIMIT_MS = 15 * 60_000;   // the whole gallery, which grows with every build
const START_MS = 30_000;        // the simulator's automation port must answer by then
const CLICK_MS = 500;           // a click this often keeps a hidden window's timers running (script mode ignores it)
const SHOT_AFTER_MS = 1200;     // a card is pictured this long after it came up
const LATER_MS = 3500;          // and again this long after, when it is still up, so its hint is seen too
const STOP_MS = 5000;
const NO_SENDS = new Set(['twenty', 'voice', 'today', 'anything', 'voices', 'promises', 'remembers', 'knows', 'table', 'teach']);
// The most `sent` cards a script that sends may show: each of its sends is a tap or the wearer's own words, written into it.
const SENDS_MOST = { shots: 1, incoming: 1, reply: 1, arrives: 2, away: 2 };
// What a script's waiting drafts must show, in this order among its `draft waiting` card lines: each a set of the line's
// words (answering: the message it answers above it; suggested, arrived: his, for a new message; from: where it came from).
const DRAFTS = {
  reply: [['answering', 'suggested'], ['answering'], ['answering'], ['from']],
  arrives: [['answering', 'suggested', 'arrived'], ['answering', 'suggested', 'arrived', 'from']],
};
const FILM_MS = 100;            // with --film, a picture of the lens this often, or as often as the simulator answers

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const USAGE = 'usage: run.mjs (--script <name>[,<name>...] | --gallery [--part <name>]) [--film] [--lane] [--simulator <path>] [--plugin-port <port>] [--automation-port <port>] [--server-port <port>]';

function port(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error(`not a port: ${value}\n${USAGE}`);
  return n;
}

function args(argv) {
  const out = { script: '', part: '', simulator: 'evenhub-simulator', film: false, gallery: false, lane: false, pluginPort: 5317, automationPort: 9941, serverPort: 8787 };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--film' || argv[i] === '--gallery' || argv[i] === '--lane') {
      out[argv[i].slice(2)] = true;
      continue;
    }
    const [flag, inline] = argv[i].split(/=(.*)/s, 2);
    const value = inline ?? argv[++i];
    if (flag === '--script') out.script = value ?? '';
    else if (flag === '--simulator') out.simulator = value ?? '';
    else if (flag === '--part') out.part = value ?? '';
    else if (flag === '--plugin-port') out.pluginPort = port(value);
    else if (flag === '--automation-port') out.automationPort = port(value);
    else if (flag === '--server-port') out.serverPort = port(value);
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  out.names = out.gallery ? ['gallery'] : out.script.split(',').map((s) => s.trim()).filter(Boolean);
  if (out.names.length === 0 || !out.simulator || (out.gallery && out.script !== '') || (out.part !== '' && (!out.gallery || !/^[a-z]+$/.test(out.part)))) throw new Error(USAGE);
  return out;
}

async function answers(url) {
  try {
    await fetch(url, { signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
}

let API = '';   // the simulator's automation address, once the arguments are read

async function api(path, init) {
  return fetch(`${API}${path}`, { ...init, signal: AbortSignal.timeout(10_000) });
}

const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function page(shots) {
  const figures = shots
    .map((s) => `<figure><img src="${escape(s.file)}" width="576" height="288" alt=""><figcaption>${escape(s.script)} · ${escape(s.card)}</figcaption></figure>`)
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Fidget lens run</title>
<style>
  body { margin: 0; padding: 24px; background: #000; color: #8a8a8a; font: 13px/1.4 system-ui, sans-serif; }
  figure { margin: 0 0 24px; }
  img { display: block; max-width: 100%; height: auto; background: #000; outline: 1px solid #1c1c1c; }
  figcaption { margin-top: 6px; }
</style>
</head>
<body>
${figures}
</body>
</html>
`;
}

/**
 * Names each film picture `<script>-<ms>.png`, by the script that was playing and the ms since it began
 * (`between-<ms>` before the first, counted from the first picture), and writes out/film.json.
 */
async function nameFilm(film, starts, consoleLines) {
  const first = film.length > 0 ? film[0].at : 0;
  const owner = (at) => {
    let s = null;
    for (const x of starts) if (Number.isFinite(x.ts) && x.ts <= at) s = x;
    return s ?? { name: 'between', ts: first };
  };
  const pictures = [];
  for (const f of film) {
    const s = owner(f.at);
    const ms = f.at - s.ts;
    const file = `film/${s.name}-${String(ms).padStart(6, '0')}.png`;
    await rename(`${OUT}${f.file}`, `${OUT}${file}`);
    pictures.push({ file, script: s.name, ms, at: f.at, took: f.took });
  }
  const cards = consoleLines
    .filter((l) => /fidget:(card|script|lane|tour)/.test(l.message))
    .map((l) => {
      const s = owner(Number(l.ts));
      return { at: Number(l.ts), script: s.name, ms: Number(l.ts) - s.ts, line: l.message.slice(l.message.indexOf('fidget:')) };
    });
  await writeFile(`${OUT}film.json`, `${JSON.stringify({ starts, pictures, cards }, null, 1)}\n`);
}

/** True when every card in `want` appears in `seen`, in that order. */
function inOrder(want, seen) {
  let at = 0;
  for (const card of seen) if (at < want.length && card === want[at]) at++;
  return at === want.length;
}

async function main() {
  const opts = args(process.argv.slice(2));
  const PLUGIN = `http://127.0.0.1:${opts.pluginPort}/`;
  const PORT = opts.automationPort;
  const SERVER = `http://127.0.0.1:${opts.serverPort}/health`;
  API = `http://127.0.0.1:${PORT}`;

  if (!opts.gallery && !(await answers(SERVER))) throw new Error(`no server at ${SERVER}: start it with npm run dev -w server`);
  if (!(await answers(PLUGIN))) throw new Error(`no plugin at ${PLUGIN}: start it with npm run dev -w glasses`);
  if (await answers(`${API}/api/ping`)) throw new Error(`something already answers on port ${PORT}: stop that simulator first`);

  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  if (opts.film) await mkdir(`${OUT}film/`);

  const lane = opts.lane ? '&lane=1' : '';
  const url = opts.gallery ? `${PLUGIN}?gallery=${opts.part || '1'}${lane}` : `${PLUGIN}?script=${encodeURIComponent(opts.names.join(','))}${lane}`;
  const sim = spawn(opts.simulator, ['--no-glow', '--automation-port', String(PORT), url], { cwd: OUT, stdio: ['ignore', 'pipe', 'pipe'] });
  const simLog = createWriteStream(`${OUT}simulator.log`);
  sim.stdout.pipe(simLog);
  sim.stderr.pipe(simLog);
  let exited = false;
  let spawnError = null;
  sim.on('error', (e) => {
    spawnError = e;
    exited = true;
  });
  sim.on('exit', () => {
    exited = true;
  });
  process.once('SIGINT', () => {
    if (!exited) sim.kill('SIGTERM');
    process.exit(130);
  });

  const scripts = [];         // { name, untils, cards, result, shots }
  const cards = [];           // every card, in order: { script, card }
  const shots = [];           // { file, script, card, order, at }
  const pending = [];
  const consoleLines = [];
  let current = null;
  const between = { name: 'between', shots: 0 };   // cards outside any script, such as the splash
  let over = false;
  let stopped = false;          // the run has ended, however it ended
  let failure = '';
  const film = [];            // { file, at, took }: every picture of the film, at the middle of its request
  const starts = [];          // { name, ts }: when each script began, by the page's clock

  function scriptFor(name) {
    let s = scripts.find((x) => x.name === name && x.result === null);
    if (!s) {
      s = { name, untils: [], cards: [], lines: [], result: null, shots: 0 };
      scripts.push(s);
    }
    return s;
  }

  let seq = 0;                // how many cards have come so far

  // A picture is timed from the moment the page logged its card, not from when the console was read.
  // A later picture is kept only when no other card came around it: the console is read every 500 ms.
  function picture(file, script, card, order, from, after, later) {
    pending.push(
      sleep(Math.max(0, from + after - Date.now()))
        .then(async () => {
          if (later && seq !== order) return;
          const res = await api('/api/screenshot/glasses');
          if (!res.ok) throw new Error(String(res.status));
          const png = new Uint8Array(await res.arrayBuffer());
          if (later) {
            await sleep(CLICK_MS + 500);
            if (seq !== order) return;
          }
          await writeFile(`${OUT}${file}`, png);
          shots.push({ file, script, card, order, at: after });
        })
        .catch((e) => console.log(`e2e: no picture for ${file} (${e.message})`)),
    );
  }

  function shoot(owner, label, ts) {
    const name = `${owner.name}-${String(++owner.shots).padStart(2, '0')}-${label}`;
    const card = label.replace('-', ' ');
    const now = Date.now();
    const from = Number.isFinite(ts) && Math.abs(ts - now) < 60_000 ? ts : now;   // the page's own time, when it is plausible
    picture(`${name}.png`, owner.name, card, seq, from, SHOT_AFTER_MS, false);
    picture(`${name}-later.png`, owner.name, `${card}, later`, seq, from, LATER_MS, true);
  }

  function line(message, ts) {
    const at = message.indexOf('fidget:');
    if (at < 0) return;
    const words = message.slice(at).trim().split(/\s+/);
    switch (words[0]) {
      case 'fidget:card': {
        const k = words[1];
        const label = words[2] ? `${k}-${words[2]}` : k;
        seq++;
        cards.push({ script: (current ?? between).name, card: label.replace('-', ' ') });
        if (current) {
          current.cards.push(k);
          current.lines.push(words.slice(1).join(' '));
        }
        if (k !== 'dark') shoot(current ?? between, label, ts);
        return;
      }
      case 'fidget:script': {
        const [, what, name, detail] = words;
        if (what === 'start') {
          starts.push({ name, ts });
          current = scriptFor(name);
          current.untils = detail && detail !== '-' ? detail.split(',') : [];
        } else if (what === 'done' || what === 'failed') {
          const s = current && current.name === name ? current : scriptFor(name);
          s.result = what === 'done' ? 'done' : `failed at step ${detail}`;
          current = null;
        }
        return;
      }
      case 'fidget:scripts':
        if (words[1] === 'over') over = true;
        return;
      case 'fidget:tour':
        // where the tour is: kept in console.json, film.json and lane.txt, shown as it happens, and the phone pictured
        console.log(`e2e: tour ${words[1]}`);
        phoneAt(words[1], ts);
        return;
      case 'fidget:lane':
        // the lane's log goes to out/lane.txt; only what must never happen is shown as it happens
        if (words[1] === 'held-redraw' || words[1] === 'repeat') console.log(`e2e: ${message}`);
        return;
      default:
        // fidget:failed and fidget:bridge lines are worth seeing as they happen
        console.log(`e2e: ${message}`);
    }
  }

  // The phone page at each step of the tour, 1.2 s after the step began, as out/phone-<n>-<step>.png.
  let phones = 0;
  function phoneAt(step, ts) {
    const name = `phone-${String(++phones).padStart(2, '0')}-${step}.png`;
    const from = Number.isFinite(ts) && Math.abs(ts - Date.now()) < 60_000 ? ts : Date.now();
    pending.push(
      sleep(Math.max(0, from + SHOT_AFTER_MS - Date.now()))
        .then(async () => {
          const res = await api('/api/screenshot/webview');
          if (!res.ok) throw new Error(String(res.status));
          await writeFile(`${OUT}${name}`, new Uint8Array(await res.arrayBuffer()));
        })
        .catch((e) => console.log(`e2e: no picture for ${name} (${e.message})`)),
    );
  }

  // The film: a picture of the lens as often as the simulator answers, named for now by its own time.
  async function filmLens(done) {
    while (!done()) {
      const sentAt = Date.now();
      try {
        const res = await api('/api/screenshot/glasses');
        if (res.ok) {
          const png = new Uint8Array(await res.arrayBuffer());
          const took = Date.now() - sentAt;
          const at = sentAt + Math.round(took / 2);
          const file = `film/raw-${at}.png`;
          await writeFile(`${OUT}${file}`, png);
          film.push({ file, at, took });
        }
      } catch {
        // a picture the simulator did not give is a gap in the film, nothing more
      }
      await sleep(Math.max(0, FILM_MS - (Date.now() - sentAt)));
    }
  }

  // The phone page, once, after the app has had time to draw it.
  async function phonePicture() {
    await sleep(4000);
    try {
      const res = await api('/api/screenshot/webview');
      if (!res.ok) throw new Error(String(res.status));
      await writeFile(`${OUT}phone.png`, new Uint8Array(await res.arrayBuffer()));
    } catch (e) {
      console.log(`e2e: no picture of the phone page (${e.message})`);
    }
  }

  try {
    const startBy = Date.now() + START_MS;
    while (!(await answers(`${API}/api/ping`))) {
      if (exited) throw new Error(`the simulator did not start${spawnError ? `: ${spawnError.message}` : ''}`);
      if (Date.now() > startBy) throw new Error(`the simulator's automation port ${PORT} did not answer`);
      await sleep(250);
    }

    if (opts.film) pending.push(filmLens(() => over || exited || stopped), phonePicture());

    const endBy = Date.now() + (opts.gallery ? GALLERY_LIMIT_MS : LIMIT_MS);
    let lastId = null;
    while (!over) {
      if (exited) throw new Error('the simulator closed during the run');
      if (Date.now() > endBy) throw new Error(`the run took more than ${opts.gallery ? 15 : 10} minutes`);
      await api('/api/input', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"action":"click"}' }).catch(() => {});
      const res = await api(lastId === null ? '/api/console' : `/api/console?since_id=${lastId}`).catch(() => null);
      if (res && res.ok) {
        const { entries = [] } = await res.json().catch(() => ({}));
        for (const e of entries) {
          if (lastId !== null && e.id <= lastId) continue;
          lastId = Math.max(lastId ?? 0, e.id);
          const message = String(e.message ?? '');
          consoleLines.push({ ts: e.ts, level: e.level, message });
          if (/^\[(uncaught|unhandledrejection)\]/.test(message)) console.log(`e2e: ${message}`);
          else line(message, Number(e.ts));
        }
      }
      await sleep(CLICK_MS);
    }
  } catch (e) {
    failure = e.message;
  } finally {
    stopped = true;
    await Promise.all(pending);
    if (!exited) {
      sim.kill('SIGTERM');
      const stopBy = Date.now() + STOP_MS;
      while (!exited && Date.now() < stopBy) await sleep(100);
      if (!exited) sim.kill('SIGKILL');
    }
  }

  shots.sort((a, b) => a.order - b.order || a.at - b.at);   // in the order the cards came
  await writeFile(`${OUT}index.html`, page(shots));
  await writeFile(`${OUT}console.json`, `${JSON.stringify(consoleLines, null, 1)}\n`);
  if (opts.lane) {
    const laneLines = consoleLines.filter((l) => /fidget:(lane|card|script|tour)/.test(l.message)).map((l) => `${l.ts} ${l.message.slice(l.message.indexOf('fidget:'))}`);
    await writeFile(`${OUT}lane.txt`, `${laneLines.join('\n')}\n`);
  }
  if (opts.film) await nameFilm(film, starts, consoleLines);

  // What was shown, and what is wrong with it.
  const problems = failure ? [failure] : [];
  for (const name of opts.names) {
    const runs = scripts.filter((s) => s.name === name);
    if (runs.length === 0) problems.push(`${name}: never started`);
    for (const s of runs) {
      if (s.result !== 'done') problems.push(`${name}: ${s.result ?? 'did not end'}`);
      if (!inOrder(s.untils, s.cards)) problems.push(`${name}: cards ${s.cards.join(', ') || 'none'}, expected ${s.untils.join(', ')} in that order`);
      if (NO_SENDS.has(name) && s.cards.includes('sent')) problems.push(`${name}: a message was sent`);
      const sent = s.cards.filter((k) => k === 'sent').length;
      if (Object.hasOwn(SENDS_MOST, name) && sent > SENDS_MOST[name]) problems.push(`${name}: ${sent} messages sent, at most ${SENDS_MOST[name]}`);
      if (Object.hasOwn(DRAFTS, name)) {
        const waiting = s.lines.filter((l) => l.startsWith('draft waiting')).map((l) => l.split(' '));
        let at = 0;
        for (const words of waiting) if (at < DRAFTS[name].length && DRAFTS[name][at].every((w) => words.includes(w))) at++;
        if (at < DRAFTS[name].length) problems.push(`${name}: no waiting draft showed ${DRAFTS[name][at].join(' ')} (drafts: ${waiting.map((w) => w.slice(2).join(' ') || '-').join(' / ') || 'none'})`);
      }
    }
  }

  for (const c of cards) console.log(`${c.script.padEnd(8)} ${c.card}`);
  console.log(`e2e: ${shots.length} pictures in ${OUT}`);
  if (problems.length > 0) {
    for (const p of problems) console.log(`e2e: FAIL ${p}`);
    process.exitCode = 1;
  } else {
    console.log('e2e: PASS');
  }
}

main().catch((e) => {
  console.log(`e2e: ${e.message}`);
  process.exitCode = 1;
});
