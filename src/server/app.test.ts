import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';

describe('server', () => {
  let pages: string;
  beforeAll(async () => {
    pages = await mkdtemp(join(tmpdir(), 'orrery-'));
    await writeFile(join(pages, 'index.html'), '<title>Orrery</title>');
  });
  afterAll(() => rm(pages, { recursive: true }));

  it('reports that it is running', async () => {
    const response = await createApp(pages).request('/api/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('serves the page', async () => {
    const response = await createApp(pages).request('/');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
    expect(await response.text()).toContain('<title>Orrery</title>');
  });

  it('answers unknown API paths with an error instead of the page', async () => {
    const response = await createApp(pages).request('/api/nothing');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not found' });
  });
});
