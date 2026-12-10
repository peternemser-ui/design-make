import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// Workspace packages are consumed as TypeScript source, aliased the same way
// the root vitest config does it; @examples points at the committed demo
// designs so the library has content on first launch.
const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@dm/core': r('../core/src/index.ts'),
      '@dm/geometry': r('../geometry/src/index.ts'),
      '@dm/catalog': r('../catalog/src/index.ts'),
      '@dm/joinery': r('../joinery/src/index.ts'),
      '@dm/structure': r('../structure/src/index.ts'),
      '@dm/optimize': r('../optimize/src/index.ts'),
      '@dm/wizard': r('../wizard/src/index.ts'),
      '@dm/export': r('../export/src/index.ts'),
      '@examples': r('../../examples'),
    },
  },
});
