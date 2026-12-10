import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@dm/core': r('./packages/core/src/index.ts'),
      '@dm/geometry': r('./packages/geometry/src/index.ts'),
      '@dm/catalog': r('./packages/catalog/src/index.ts'),
      '@dm/joinery': r('./packages/joinery/src/index.ts'),
      '@dm/structure': r('./packages/structure/src/index.ts'),
      '@dm/optimize': r('./packages/optimize/src/index.ts'),
      '@dm/wizard': r('./packages/wizard/src/index.ts'),
      '@dm/export': r('./packages/export/src/index.ts'),
    },
  },
  test: {
    include: ['packages/*/tests/**/*.test.ts'],
    environment: 'node',
  },
});
