import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { HOW_TOS, INFO_ROUTES, TOOL_ROUTES } from './src/routes.ts';

const SCREENS: Record<string, string[]> = {
  app: ['Workspace'],
  'clean-copy': ['Workspace', 'CleanCopy'],
  'safe-paste': ['Workspace', 'SafePaste'],
  'what-changed': ['Workspace', 'WhatChanged'],
  'fix-json': ['Workspace', 'FixJson'],
  'table-mover': ['Workspace', 'TableMover'],
  'log-trim': ['Workspace', 'LogTrim'],
  'chat-card': ['Workspace', 'ChatCard'],
  'screenshot-shelf': ['Workspace', 'ScreenshotShelf'],
  'file-tools': ['Workspace', 'FileTools'],
  settings: ['Settings'],
  privacy: [],
  download: [],
  extension: [],
  changelog: [],
};

const PAGES = [
  ...Object.entries({ ...TOOL_ROUTES, ...INFO_ROUTES }).map(
    ([name, { path, title }]) => ({
      path,
      title,
      needs: SCREENS[name] ?? [],
    }),
  ),
  ...HOW_TOS.map(({ path, title, tool }) => ({
    path,
    title,
    needs: SCREENS[tool] ?? [],
  })),
];

/**
 * Each tool address is a real page with its own title, which names the code it
 * needs so that the browser fetches it at once and the size check counts it.
 */
const toolPages = (): Plugin => ({
  name: 'tool-pages',
  enforce: 'post',
  // The second build only draws the words of the pages; it has none of its own.
  apply: (_, env) => !env.isSsrBuild,
  generateBundle(_, bundle) {
    const index = bundle['index.html'];
    if (index?.type !== 'asset') throw new Error('index.html was not built');
    const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
    const needs = (names: string[]): string[] => {
      const files = new Set<string>();
      const add = (fileName: string) => {
        const chunk = chunks.find((each) => each.fileName === fileName);
        if (!chunk || chunk.isEntry || files.has(fileName)) return;
        files.add(fileName);
        chunk.imports.forEach(add);
      };
      for (const name of names) {
        const chunk = chunks.find((each) => each.name === name);
        if (!chunk) throw new Error(`No built code for ${name}`);
        add(chunk.fileName);
      }
      return [...files];
    };
    const preload = (names: string[]) =>
      needs(names)
        .map((file) => `<link rel="modulepreload" crossorigin href="/${file}">`)
        .join('');
    for (const { path, title, needs: names } of PAGES) {
      const links = preload(names);
      this.emitFile({
        type: 'asset',
        fileName: `${path.slice(1)}.html`,
        source: String(index.source)
          .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
          .replace('</head>', `${links}</head>`),
      });
    }
    // Last, so that the other pages are not asked to fetch the home page's code.
    index.source = String(index.source).replace(
      '</head>',
      `${preload(['Landing'])}</head>`,
    );
  },
});

/** What the PDF reader fetches for unusual fonts, scripts and picture formats. */
const pdfData = (): Plugin => ({
  name: 'pdf-data',
  apply: (_, env) => !env.isSsrBuild,
  generateBundle() {
    const root = dirname(
      createRequire(import.meta.url).resolve('pdfjs-dist/package.json'),
    );
    for (const folder of ['cmaps', 'standard_fonts', 'wasm']) {
      for (const name of readdirSync(join(root, folder))) {
        this.emitFile({
          type: 'asset',
          fileName: `pdfjs/${folder}/${name}`,
          source: readFileSync(join(root, folder, name)),
        });
      }
    }
  },
});

/** Libraries only File Tools needs. They are saved for offline use once used. */
const HEAVY =
  /node_modules[\\/](?:\.pnpm[\\/])?(?:pdfjs-dist|heic-to|mediabunny|@mediabunny|@jsquash|mammoth|docx|@cantoo|yaml|@zip\.js)/;

export default defineConfig({
  plugins: [react(), toolPages(), pdfData()],
  worker: { format: 'es' },
  // Licences require their notice to travel with the code, so it ships with the site.
  build: {
    license: { fileName: 'licences.json' },
    rolldownOptions: {
      // The second page is only for the Mac app, which loads it out of sight.
      input: ['index.html', 'native-jobs.html'],
      output: {
        chunkFileNames: ({ moduleIds }) =>
          moduleIds.some((id) => HEAVY.test(id))
            ? 'assets/lazy/[name]-[hash].js'
            : 'assets/[name]-[hash].js',
      },
    },
  },
});
