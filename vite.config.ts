import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'client',
  // Relative URLs: GitHub Pages serves the game from /<repository>/.
  base: './',
  plugins: [react()],
  server: { port: 5173, fs: { allow: ['..'] } },
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 900 },
  test: { root: '.', maxWorkers: 1, include: ['tests/**/*.test.ts'] },
});
