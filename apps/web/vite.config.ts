import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { TOOL_ROUTES } from './src/routes.ts';

const SCREENS: Record<string, string[]> = {
  app: ['Workspace'],
  'clean-copy': ['Workspace', 'CleanCopy'],
  'safe-paste': ['Workspace', 'SafePaste'],
  'what-changed': ['Workspace', 'WhatChanged'],
  'fix-json': ['Workspace', 'FixJson'],
  'table-mover': ['Workspace', 'TableMover'],
  'log-trim': ['Workspace', 'LogTrim'],
  'chat-card': ['Workspace', 'ChatCard'],
};

/**
 * Each tool address is a real page with its own title, which names the code it
 * needs so that the browser fetches it at once and the size check counts it.
 */
const toolPages = (): Plugin => ({
  name: 'tool-pages',
  enforce: 'post',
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
    for (const [route, { path, title }] of Object.entries(TOOL_ROUTES)) {
      const links = needs(SCREENS[route] ?? [])
        .map((file) => `<link rel="modulepreload" crossorigin href="/${file}">`)
        .join('');
      this.emitFile({
        type: 'asset',
        fileName: `${path.slice(1)}.html`,
        source: String(index.source)
          .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
          .replace('</head>', `${links}</head>`),
      });
    }
  },
});

export default defineConfig({
  plugins: [react(), toolPages()],
  worker: { format: 'es' },
  // Licences require their notice to travel with the code, so it ships with the site.
  build: { license: { fileName: 'licences.json' } },
});
