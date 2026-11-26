import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['shared/test/**/*.test.ts', 'server/test/**/*.test.ts', 'bench/test/**/*.test.ts', 'glasses/test/**/*.test.ts', 'site/test/**/*.test.ts'],
  },
});
