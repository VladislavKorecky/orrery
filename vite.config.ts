import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';
import { readPort } from './src/server/port.ts';

export default defineConfig({
  plugins: [svelte()],
  build: { outDir: 'dist' },
  server: { proxy: { '/api': `http://localhost:${readPort(process.env.PORT)}` } },
  test: { include: ['src/**/*.test.ts'] },
});
