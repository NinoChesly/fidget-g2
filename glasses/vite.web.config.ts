import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { fixtures } from './vite.config';

// The app in a plain browser, served under /app/ by the server's Worker. The package for the glasses is built by
// vite.config.ts alone and holds none of this.
export default defineConfig({
  root: fileURLToPath(new URL('./web', import.meta.url)),
  base: '/app/',
  envDir: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [fixtures()],
  build: {
    target: 'es2022',
    outDir: fileURLToPath(new URL('./dist-web', import.meta.url)),
    emptyOutDir: true,
  },
});
