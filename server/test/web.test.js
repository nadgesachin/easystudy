import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import express from 'express';
import request from 'supertest';
import { web } from '../src/web.js';

const dist = mkdtempSync(join(tmpdir(), 'easystudy-'));
mkdirSync(join(dist, 'assets'));
writeFileSync(join(dist, 'index.html'), '<html><head></head><body><div id="root"></div></body></html>');
writeFileSync(join(dist, 'files.json'), JSON.stringify({ all: ['/assets/Parent-1.js'], pages: { parent: ['/assets/Parent-1.js'] } }));
writeFileSync(join(dist, 'assets', 'Parent-1.js'), 'export {}');
after(() => rmSync(dist, { recursive: true }));
const site = request(express().use(web(dist)));

test('a page announces its own files, and only those', async () => {
  const parent = await site.get('/parent?tab=messages').expect(200);
  assert.match(parent.text, /<link rel="modulepreload" crossorigin href="\/assets\/Parent-1.js">/);
  assert.equal(parent.headers['cache-control'], 'no-cache');
  for (const path of ['/', '/staff', '/no-such-page']) assert.doesNotMatch((await site.get(path).expect(200)).text, /modulepreload/);
});

test('app files are kept for good, and a missing one is never answered with the start page', async () => {
  assert.match((await site.get('/assets/Parent-1.js').expect(200)).headers['cache-control'], /immutable/);
  const old = await site.get('/assets/Parent-0.js').expect(404);
  assert.doesNotMatch(old.text, /root/);
  assert.doesNotMatch(String(old.headers['cache-control']), /immutable/);
});
