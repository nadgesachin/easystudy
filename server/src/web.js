import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';

const YEAR = 365 * 86400000;

/** Gives the built app from this folder. On a slow line every extra round to the server costs the parent half a second. */
export function web(dist) {
  const site = express.Router();
  // The name of a file in here changes with its content, so a phone never has to ask for it again.
  site.use('/assets', express.static(join(dist, 'assets'), { maxAge: YEAR, immutable: true }));
  // A file of an older version is really missing. The start page in its place would only break the app.
  site.use('/assets', (_req, res) => res.sendStatus(404));
  site.use(express.static(dist, { index: false }));

  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  // Made by client/vite.config.js: the files each page needs besides the common ones.
  const list = join(dist, 'files.json');
  const { pages } = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : { pages: {} };
  const ready = new Map(Object.entries(pages).map(([page, files]) => [page, html.replace('</head>', `${files.map((f) => `<link rel="modulepreload" crossorigin href="${f}">`).join('')}</head>`)]));
  site.get('/{*path}', (req, res) => {
    res.set('Cache-Control', 'no-cache').type('html').send(ready.get(req.path.split('/')[1]) ?? html);
  });
  return site;
}
