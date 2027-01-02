import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAccess } from './access.ts';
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
  const request = (path: string) => {
    const database = openDatabase(':memory:');
    const access = createAccess(database, 'one push-up');
    return createApp({ pages, rocks: createRocks(database), access }).request(path);
  };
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

  it('names the version that the built page carries', async () => {
    const version = async () => (await request('/api/rocks')).headers.get('orrery-version');
    expect(await version()).toBeNull();
    const page = '<meta name="orrery-version" content="12ab-34"><title>Orrery</title>';
    await writeFile(join(pages, 'index.html'), page);
    expect(await version()).toBe('12ab-34');
  });

  it('answers unknown API paths with an error instead of the page', async () => {
    const response = await request('/api/nothing');
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'not logged in' });
  });

  it('lets the page load only its own files, and nobody frame it', async () => {
    const policy = (await request('/')).headers.get('content-security-policy');
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("frame-ancestors 'none'");
  });
});
