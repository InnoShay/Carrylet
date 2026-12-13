import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { isAllowed } from './policy.ts';
import { addBundled, readPackages, renderReport } from './report.ts';

const output = execFileSync('pnpm', ['licenses', 'list', '-r', '--prod', '--json'], {
  encoding: 'utf8',
});
// Written by the web build, so build first.
const bundled = readFileSync('apps/web/dist/licences.json', 'utf8');
const packages = addBundled(readPackages(JSON.parse(output)), JSON.parse(bundled));
writeFileSync('THIRD_PARTY_LICENCES.md', renderReport(packages));

const refused = packages.filter(({ name, licence }) => !isAllowed(name, licence));
for (const { name, licence } of refused) {
  console.error(`Licence not allowed: ${name} (${licence})`);
}
if (refused.length > 0) process.exitCode = 1;
