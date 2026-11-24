// A smoke run against a running server: a sample session, one typed tell, a send, and "sent".
// Usage: node scripts/smoke.mjs [ws://127.0.0.1:8787/session]
// It makes one Claude request and a couple of Jev requests on the keys the server holds.

const url = process.argv[2] ?? 'ws://127.0.0.1:8787/session';
const TIMEOUT_MS = 20_000;

const seen = [];
let sentSend = false;

function finish(code, why) {
  console.log(seen.join(' '));
  console.log(code === 0 ? 'PASS' : `FAIL: ${why}`);
  try { ws.close(); } catch { /* already closed */ }
  process.exit(code);
}

const timer = setTimeout(() => finish(1, 'timed out after 20 seconds'), TIMEOUT_MS);
const ws = new WebSocket(url);

ws.addEventListener('open', () => {
  ws.send(JSON.stringify({ t: 'hello', v: 1, mode: 'sample', listen: 'always', zone: 'Europe/Helsinki' }));
});

ws.addEventListener('message', (msg) => {
  if (typeof msg.data !== 'string') return;
  const e = JSON.parse(msg.data);
  if (seen.at(-1) !== e.t || e.t !== 'words') seen.push(e.t);
  if (e.t === 'error') return finish(1, `error ${e.kind}`);
  if (e.t === 'ready') ws.send(JSON.stringify({ t: 'say', text: "Tell Mia I'm ten minutes late." }));
  if (e.t === 'draft' && !sentSend) {
    if (e.person?.name !== 'Mia Korhonen' || e.person?.network !== 'telegram') return finish(1, `draft for ${e.person?.name} on ${e.person?.network}`);
    sentSend = true;
    ws.send(JSON.stringify({ t: 'send', draft: e.id }));
  }
  if (e.t === 'failed') return finish(1, 'the send failed');
  if (e.t === 'dismiss' || e.t === 'notfound') return finish(1, `${e.t} instead of a draft`);
  if (e.t === 'sent') {
    clearTimeout(timer);
    return e.sample === true ? finish(0) : finish(1, 'sent without sample: true');
  }
});

ws.addEventListener('error', () => finish(1, `could not reach ${url}`));
ws.addEventListener('close', () => finish(1, 'the server closed the session'));
