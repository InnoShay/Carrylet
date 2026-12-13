import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { LIMIT_BYTES, scriptsOf } from './budget.ts';

const root = 'apps/web/dist';
const pages = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((file) =>
  file.endsWith('.html'),
);
if (pages.length === 0) throw new Error(`No pages in ${root}. Build first.`);

for (const page of pages) {
  const bytes = scriptsOf(readFileSync(join(root, page), 'utf8')).reduce(
    (total, script) => total + gzipSync(readFileSync(join(root, script))).length,
    0,
  );
  console.log(`${page}: ${(bytes / 1024).toFixed(1)} KB of JavaScript`);
  if (bytes > LIMIT_BYTES) {
    console.error(`${page} is over the ${LIMIT_BYTES / 1024} KB limit.`);
    process.exitCode = 1;
  }
}
