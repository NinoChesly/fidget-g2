// The share picture: the built page served on a free local port, laid out at 1200 x 630 (?og=1, every motion at its end:
// Fidget's start as the close ends on it, and the page's line under it), shot by headless Chrome into media/og.png.
// Its home is the owner's media folder with the film and the render (FIDGET_MEDIA): media.sh empties site/media and fills
// it from there, so a picture left only in site/media is lost on the next run. With FIDGET_MEDIA set, the picture is
// also written there. Then run media.sh and build again, so the page names it. Needs Chrome; CHROME names its binary
// when it is not in the usual place on a Mac.
import { spawn } from 'node:child_process';
import { copyFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('..', import.meta.url));
const dist = join(site, 'dist');
const out = join(site, 'media', 'og.png');
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff': 'font/woff' };

if (!existsSync(join(dist, 'index.html'))) throw new Error('og: build the site first (npm run build -w site)');
mkdirSync(join(site, 'media'), { recursive: true });

const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0]));
  let file = join(dist, path);
  if (!file.startsWith(dist)) file = dist;
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) {
    res.statusCode = 404;
    res.end();
    return;
  }
  res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
  createReadStream(file).pipe(res);
});

// an old picture is removed first, so only a fresh one counts
rmSync(out, { force: true });

server.listen(0, '127.0.0.1', () => {
  const { port } = server.address();
  const profile = mkdtempSync(join(tmpdir(), 'fidget-og-'));
  // spawned, not run in step: the server has to answer Chrome while it loads the page
  const shot = spawn(chrome, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${profile}`,
    '--window-size=1200,630', '--virtual-time-budget=8000', `--screenshot=${out}`,
    `http://127.0.0.1:${port}/?og=1&still=1`,
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let said = '';
  shot.stderr.on('data', (d) => (said += d));
  shot.on('exit', (code) => {
    rmSync(profile, { recursive: true, force: true });
    server.close();
    // Chrome can exit non-zero while tearing down after it has written the picture: the picture is what counts
    if (!existsSync(out)) throw new Error(`og: Chrome made no picture (${code}): ${said.slice(-400)}`);
    console.log(`og: ${out}`);
    const home = process.env.FIDGET_MEDIA;
    if (home !== undefined && home !== '' && existsSync(home)) {
      copyFileSync(out, join(home, 'og.png'));
      console.log(`og: kept at ${join(home, 'og.png')}, where media.sh takes it from`);
    } else {
      console.log('og: it belongs in the owner\'s media folder: copy it to $FIDGET_MEDIA/og.png, where media.sh takes it from');
    }
  });
});
