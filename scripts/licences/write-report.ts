import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { isAllowed, isAllowedInAddon } from './policy.ts';
import { addBundled, readAddonParts, readPackages, renderReport } from './report.ts';

const output = execFileSync('pnpm', ['licenses', 'list', '-r', '--prod', '--json'], {
  encoding: 'utf8',
});
// Written by the web build, so build first.
const bundled = readFileSync('apps/web/dist/licences.json', 'utf8');
const packages = addBundled(readPackages(JSON.parse(output)), JSON.parse(bundled));
// The add-on's build fails if it holds a part that is not in this list.
const addon = readAddonParts(
  JSON.parse(readFileSync('scripts/python-pack/parts.json', 'utf8')),
);
writeFileSync('THIRD_PARTY_LICENCES.md', renderReport(packages, addon));

const refused = [
  ...packages.filter(({ name, licence }) => !isAllowed(name, licence)),
  ...addon.filter(({ licence }) => !isAllowedInAddon(licence)),
];
for (const { name, licence } of refused) {
  console.error(`Licence not allowed: ${name} (${licence})`);
}
if (refused.length > 0) process.exitCode = 1;
