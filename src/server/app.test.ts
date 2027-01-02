import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { openDatabase } from './database.ts';
import { createRocks } from './rocks.ts';

describe('server', () => {
  let pages: string;
  beforeAll(async () => {
    pages = await mkdtemp(join(tmpdir(), 'orrery-'));
    await writeFile(join(pages, 'index.html'), '<title>Orrery</title>');
    await mkdir(join(pages, 'assets'));
    await writeFile(join(pages, 'assets', 'index-abc123.js'), '');
  });
  const request = (path: string) =>
    createApp({ pages, rocks: createRocks(openDatabase(':memory:')) }).request(path);
  afterAll(() => rm(pages, { recursive: true }));

  it('reports that it is running', async () => {
    const response = await request('/api/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('serves the page', async () => {
    const response = await request('/');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
    expect(await response.text()).toContain('<title>Orrery</title>');
  });

  it('makes browsers check for a new version of the page every time', async () => {
    const response = await request('/');
    expect(response.headers.get('cache-control')).toBe('no-cache');
  });

  it('lets browsers keep built files, whose names change with their content', async () => {
    const response = await request('/assets/index-abc123.js');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  it('does not let browsers keep a missing file', async () => {
    const response = await request('/assets/index-old.js');
    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBeNull();
  });

  it('answers unknown API paths with an error instead of the page', async () => {
    const response = await request('/api/nothing');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not found' });
  });
});
