import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { fixtures } from './vite.config';

// The page is web/index.html. The build makes it the folder's own page, /app/; the dev server sends /app/ on to it, at
// /app/web/, where its relative paths hold.
function page(): Plugin {
  return {
    name: 'fidget-web-page',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const [path, query] = (req.url ?? '').split('?');
        if (path !== '/app' && path !== '/app/' && path !== '/app/index.html') return next();
        res.statusCode = 302;
        res.setHeader('Location', `/app/web/${query === undefined ? '' : `?${query}`}`);
        res.end();
      });
    },
    generateBundle(_options, bundle) {
      const built = bundle['web/index.html'];
      if (built !== undefined) built.fileName = 'index.html';
    },
  };
}

// The app in a plain browser, served under /app/ by the server's Worker. The package for the glasses is built by
// vite.config.ts alone and holds none of this.
export default defineConfig({
  base: '/app/',
  plugins: [fixtures(), page()],
  build: {
    target: 'es2022',
    outDir: fileURLToPath(new URL('./dist-web', import.meta.url)),
    emptyOutDir: true,
    rollupOptions: { input: fileURLToPath(new URL('./web/index.html', import.meta.url)) },
  },
});
