import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));

// Build metadata injected by game-publisher v3 (VITE_GAME_VERSION, VITE_GAME_COMMIT,
// VITE_BUILD_DATE); local dev/build falls back to package.json and the current date.
const version = process.env.VITE_GAME_VERSION || pkg.version || '0.0.0';
const commit = process.env.VITE_GAME_COMMIT || '';
const buildDate = process.env.VITE_BUILD_DATE || new Date().toISOString().slice(0, 10);

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __APP_COMMIT__: JSON.stringify(commit),
    __APP_BUILD_DATE__: JSON.stringify(buildDate),
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1600,
  },
  server: {
    host: '127.0.0.1',
    port: 5179,
    strictPort: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 5178,
    strictPort: false,
  },
});
