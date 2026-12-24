import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  base: './',
  root: resolve(__dirname, 'src/panel'),
  build: {
    outDir: resolve(__dirname, 'dist/panel'),
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2020',
  },
  test: {
    root: resolve(__dirname),
    environment: 'happy-dom',
    globals: true,
    include: ['tests/**/*.test.ts'],
  },
});
