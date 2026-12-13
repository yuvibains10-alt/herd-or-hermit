import { defineConfig } from 'vitest/config';

// Tests live in test/ at the repo root; vite.config.ts points its root at src/app for the front end.
export default defineConfig({
  test: { root: '.', include: ['test/**/*.test.ts'] },
});
