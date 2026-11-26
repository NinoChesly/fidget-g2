import { readFile } from 'node:fs/promises';
import { defineConfig, type Plugin } from 'vite';

// The bench's spoken sentences, for the script mode's `speak` steps. Served by the dev server
// only: a build never holds them.
export function fixtures(): Plugin {
  const folder = new URL('../bench/fixtures/', import.meta.url);
  return {
    name: 'fidget-fixtures',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/fixtures', (req, res, next) => {
        const name = /^\/([a-z0-9-]+\.wav)$/.exec((req.url ?? '').split('?')[0]);
        if (req.method !== 'GET' || name === null) return next();
        readFile(new URL(name[1], folder)).then(
          (wav) => {
            res.setHeader('Content-Type', 'audio/wav');
            res.setHeader('Cache-Control', 'no-store');
            res.end(wav);
          },
          () => {
            res.statusCode = 404;
            res.end();
          },
        );
      });
    },
  };
}

// The Even app loads the packed build from its own folder, so every path in it is relative.
export default defineConfig({
  base: './',
  plugins: [fixtures()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
  },
});
