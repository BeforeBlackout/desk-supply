import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/integration/**/*.test.ts'],
    fileParallelism: false,
    env: {
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/ecommerce_test?schema=public',
    },
    hookTimeout: 60_000,
    testTimeout: 30_000,
  },
});
