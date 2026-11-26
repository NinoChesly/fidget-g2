/// <reference types="node" />
import { cpSync, createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const here = fileURLToPath(new URL('.', import.meta.url));
const MEDIA = join(here, 'media');

const TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

/** Which of the owner's media files this copy has: the page is built for what is there, and looks deliberate without it. */
function mediaOn(): { glasses: boolean; film: boolean; poster: boolean; side: boolean; og: boolean } {
  const has = (path: string) => existsSync(join(MEDIA, path));
  return {
    glasses: has('g2/frame.webp') && has('g2/mask-l.png') && has('g2/mask-r.png'),
    film: has('film.mp4'),
    poster: has('poster.jpg'),
    side: has('g2/side.webp'),
    og: has('og.png'),
  };
}

/**
 * The owner's media lives in site/media (filled by scripts/media.sh, never committed). The dev server serves it at
 * /media/, and the page is told which files are there as data-* flags on <html>.
 */
function media(): Plugin {
  let outDir = join(here, 'dist');
  return {
    name: 'fidget-site-media',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use('/media', (req, res, next) => {
        const path = normalize(decodeURIComponent((req.url ?? '').split('?')[0]));
        const file = join(MEDIA, path);
        if (!file.startsWith(MEDIA) || !existsSync(file) || !statSync(file).isFile()) return next();
        const size = statSync(file).size;
        res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
        res.setHeader('Accept-Ranges', 'bytes');
        // the film is played from ranges, as a browser asks for it
        const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
        if (range !== null) {
          const start = range[1] === '' ? 0 : Number(range[1]);
          const end = range[2] === '' ? size - 1 : Math.min(size - 1, Number(range[2]));
          res.statusCode = 206;
          res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
          res.setHeader('Content-Length', String(end - start + 1));
          createReadStream(file, { start, end }).pipe(res);
          return;
        }
        res.setHeader('Content-Length', String(size));
        createReadStream(file).pipe(res);
      });
    },
    transformIndexHtml(html) {
      const on = mediaOn();
      const flags = Object.entries(on).map(([k, v]) => `data-${k}="${v ? 'on' : 'off'}"`).join(' ');
      let out = html.replace('<html lang="en">', `<html lang="en" ${flags}>`);
      // a picture this copy does not have is left out, so nothing asks for it
      const drop = (cls: string) => (out = out.replace(new RegExp(`\\s*<img class="${cls}"[^>]*>`), ''));
      if (!on.glasses) drop('glasses-frame');
      if (!on.poster) drop('film-poster');
      if (!on.side) drop('sheet-glasses');
      // the social picture is made from the hero by scripts/og.mjs; without it the page names none
      // where the site is served, so the social picture's address is whole: the hosted Worker unless SITE_URL names another
      const site = (process.env.SITE_URL ?? 'https://fidget-g2.fidget-server.workers.dev').replace(/\/$/, '');
      out = on.og
        ? out.replace('<!--og-image-->', `<meta property="og:image" content="${site}/media/og.png" />\n    <meta property="og:image:width" content="1200" />\n    <meta property="og:image:height" content="630" />\n    <meta name="twitter:image" content="${site}/media/og.png" />`)
        : out.replace('<!--og-image-->', '');
      return out;
    },
    // The pictures the page names are hashed into assets/ by the build; the film (asked for by the script on play) and
    // the social picture (named by a meta tag) are copied as they are.
    closeBundle() {
      for (const name of ['film.mp4', 'og.png']) {
        if (existsSync(join(MEDIA, name))) cpSync(join(MEDIA, name), join(outDir, 'media', name));
      }
    },
  };
}

export default defineConfig({
  root: here,
  base: '/',
  plugins: [media()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    cssCodeSplit: false,
  },
});
