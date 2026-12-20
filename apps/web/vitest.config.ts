import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@tradelog/shared-types': path.resolve(__dirname, '../../packages/shared-types/src/index.ts'),
      '@tradelog/trading-engine': path.resolve(__dirname, '../../packages/trading-engine/src/index.ts'),
      '@tradelog/analytics': path.resolve(__dirname, '../../packages/analytics/src/index.ts'),
      '@tradelog/validation': path.resolve(__dirname, '../../packages/validation/src/index.ts'),
      '@tradelog/ui': path.resolve(__dirname, '../../packages/ui/src/index.ts'),
    },
  },
});
