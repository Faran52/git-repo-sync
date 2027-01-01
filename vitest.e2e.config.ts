import { defineConfig } from 'vitest/config';

// Kept out of `pnpm check`: it packs the package and installs it with npm.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    environment: 'node',
    include: ['e2e/*.e2e.ts'],
    testTimeout: 60_000,
    hookTimeout: 180_000,
  },
});
