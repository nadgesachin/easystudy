import { basename } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** The first part of an address and the pages behind it. */
const PAGES = {
  parent: ['ParentHome'], join: ['Join'], class: ['ClassPage', 'ChildPage', 'ClassReport'], homework: ['HomeworkPage'], schools: ['Admin'],
  system: ['System'], slips: ['Slips'], panel: ['PanelDevice'], help: ['Help'], privacy: ['Privacy'],
};

/**
 * Every phone gets only the code of its own page. files.json says which files that is, so the server can announce them
 * early (server/src/web.js) and the phone can keep them (public/sw.js).
 */
const files = () => ({
  name: 'files',
  generateBundle(_options, bundle) {
    const chunks = Object.values(bundle).filter((f) => f.type === 'chunk');
    const withImports = (name, seen = new Set()) => {
      if (seen.has(name) || !bundle[name]) return seen;
      seen.add(name);
      bundle[name].imports.forEach((i) => withImports(i, seen));
      return seen;
    };
    const always = withImports(chunks.find((c) => c.isEntry).fileName);
    const pages = Object.fromEntries(Object.entries(PAGES).map(([path, names]) => [path, [...new Set(names.flatMap((name) => {
      const chunk = chunks.find((c) => c.moduleIds.some((m) => basename(m) === `${name}.jsx`));
      if (!chunk) this.error(`No file has the page ${name}`);
      return [...withImports(chunk.fileName)].filter((f) => !always.has(f)).map((f) => `/${f}`);
    }))]]));
    const all = Object.keys(bundle).filter((f) => f.startsWith('assets/')).map((f) => `/${f}`);
    this.emitFile({ type: 'asset', fileName: 'files.json', source: JSON.stringify({ all, pages }) });
  },
});

/** The first picture in index.html is drawn at once: the styles come after it, not before. */
const stylesAfterPicture = () => ({
  name: 'styles-after-picture',
  transformIndexHtml: { order: 'post', handler: (html) => {
    const styles = html.match(/\s*<link rel="stylesheet"[^>]*>/g) ?? [];
    return styles.reduce((h, s) => h.replace(s, ''), html).replace('</body>', `${styles.map((s) => `  ${s.trim()}\n`).join('')}  </body>`);
  } },
});

export default defineConfig({
  plugins: [react(), files(), stylesAfterPicture()],
  server: { port: 5173, strictPort: true, proxy: { '/api': 'http://localhost:4000' } },
});
