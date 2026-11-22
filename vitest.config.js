import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.js'],
    pool: 'forks',
    globalSetup: ['test/globalSetup.js'],
    testTimeout: 20000,
  },
});
