import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';
import { readPort } from './src/server/port.ts';

export default defineConfig({
  plugins: [svelte()],
  // Files stay files, because the server lets the page use nothing that is written into it.
  build: { outDir: 'dist', assetsInlineLimit: 0 },
  server: { proxy: { '/api': `http://localhost:${readPort(process.env.PORT)}` } },
  test: { include: ['src/**/*.test.ts'] },
});
