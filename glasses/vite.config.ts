import { defineConfig } from 'vite';

// The Even app loads the packed build from its own folder, so every path in it is relative.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
  },
});
