import { randomUUID } from 'node:crypto';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';
import { readPort } from './src/server/port.ts';
import { VERSION_NAME } from './src/shared/version.ts';

/** Gives every build a version, which the page carries and the server reads from it. */
const version = {
  name: 'version',
  apply: 'build' as const,
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { name: VERSION_NAME, content: randomUUID() },
      injectTo: 'head' as const,
    },
  ],
};

export default defineConfig({
  plugins: [svelte(), version],
  // Files stay files, because the server lets the page use nothing that is written into it.
  build: { outDir: 'dist', assetsInlineLimit: 0 },
  server: { proxy: { '/api': `http://localhost:${readPort(process.env.PORT)}` } },
  test: { include: ['src/**/*.test.ts'] },
});
