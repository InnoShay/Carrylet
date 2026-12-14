import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { problemWith, scriptsOf } from './budget.ts';

const root = 'apps/web/dist';
// native-jobs.html is loaded from disk by the Mac app, never by a visitor.
const pages = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(
  (file) => file.endsWith('.html') && file !== 'native-jobs.html',
);
if (pages.length === 0) throw new Error(`No pages in ${root}. Build first.`);

for (const page of pages) {
  const scripts = scriptsOf(readFileSync(join(root, page), 'utf8'));
  const bytes = scripts.reduce(
    (total, script) => total + gzipSync(readFileSync(join(root, script))).length,
    0,
  );
  console.log(`${page}: ${(bytes / 1024).toFixed(1)} KB of JavaScript`);
  const problem = problemWith(page, scripts.length, bytes);
  if (problem) {
    console.error(problem);
    process.exitCode = 1;
  }
}
