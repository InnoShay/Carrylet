import { execFileSync } from 'node:child_process';
// Builds one folder for Chrome and Edge and one for Firefox.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

const root = new URL('..', import.meta.url).pathname;
const chrome = `${root}dist/chrome`;
rmSync(`${root}dist`, { recursive: true, force: true });

const script = (name: string, format: 'es' | 'iife') =>
  build({
    root,
    configFile: false,
    logLevel: 'warn',
    build: {
      outDir: chrome,
      emptyOutDir: false,
      // Readable code is easier for a store to review.
      minify: false,
      lib: {
        entry: `${root}src/${name}.ts`,
        formats: [format],
        name: 'carrylet',
        fileName: () => `${name}.js`,
      },
    },
  });

await build({
  root: `${root}src`,
  configFile: false,
  logLevel: 'warn',
  base: './',
  plugins: [react()],
  build: {
    outDir: chrome,
    emptyOutDir: true,
    modulePreload: false,
    license: { fileName: 'licences.json' },
    rollupOptions: { input: [`${root}src/popup.html`, `${root}src/options.html`] },
  },
});
await script('background', 'es');
// A content script cannot be a module.
await script('content', 'iife');

const { version } = JSON.parse(readFileSync(`${root}package.json`, 'utf8'));
const sites = [
  'https://chatgpt.com/*',
  'https://claude.ai/*',
  'https://gemini.google.com/*',
];
const icons = { 192: 'icons/icon-192.png', 512: 'icons/icon-512.png' };
const manifest = {
  manifest_version: 3,
  name: 'Carrylet: safe paste',
  description:
    'Protect and clean text you move in and out of web pages. Runs on your device.',
  version,
  icons,
  action: { default_popup: 'popup.html', default_title: 'Carrylet' },
  options_page: 'options.html',
  background: { service_worker: 'background.js', type: 'module' },
  content_scripts: [{ matches: sites, js: ['content.js'], run_at: 'document_start' }],
  permissions: [
    'storage',
    'alarms',
    'contextMenus',
    'activeTab',
    'scripting',
    'clipboardWrite',
  ],
  host_permissions: sites,
  optional_host_permissions: ['https://*/*'],
  commands: { _execute_action: { suggested_key: { default: 'Alt+Shift+C' } } },
};
writeFileSync(`${chrome}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
mkdirSync(`${chrome}/icons`, { recursive: true });
for (const file of Object.values(icons))
  cpSync(`${root}../web/public/${file}`, `${chrome}/${file}`);

const firefox = `${root}dist/firefox`;
cpSync(chrome, firefox, { recursive: true });
writeFileSync(
  `${firefox}/manifest.json`,
  `${JSON.stringify(
    {
      ...manifest,
      background: { scripts: ['background.js'], type: 'module' },
      browser_specific_settings: {
        gecko: {
          id: 'carrylet@innoshay.github.io',
          strict_min_version: '128.0',
          data_collection_permissions: { required: ['none'] },
        },
      },
    },
    null,
    2,
  )}\n`,
);
for (const name of ['chrome', 'firefox'])
  execFileSync('zip', ['-qrX', `../carrylet-${name}-${version}.zip`, '.'], {
    cwd: `${root}dist/${name}`,
  });
console.log('Built dist/chrome and dist/firefox, each with a zip.');
