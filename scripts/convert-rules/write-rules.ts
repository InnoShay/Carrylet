import { readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'smol-toml';
import { convertRules } from './convert.ts';

const folder = 'scripts/convert-rules';
const licence = readFileSync(`${folder}/source/LICENSE`, 'utf8');
const { rules, rejected } = convertRules(
  parse(readFileSync(`${folder}/source/gitleaks.toml`, 'utf8')),
);

const notice = `Secret rules converted from Gitleaks (https://github.com/gitleaks/gitleaks).\n\n${licence}`;
writeFileSync(
  'packages/engine/src/secrets/rules.generated.ts',
  `// Written by \`pnpm run rules\`. Do not edit.
/*!
${notice}*/
import type { Rule } from './rule.ts';

export const RULES: readonly Rule[] = ${JSON.stringify(rules, null, 2)};
`,
);
writeFileSync('apps/web/public/notices-gitleaks.txt', notice);
writeFileSync(
  `${folder}/REJECTED.md`,
  `# Rules not converted\n\nWritten by \`pnpm run rules\`.\n\n${rejected
    .map(({ id, why }) => `- \`${id}\`: ${why}`)
    .join('\n')}\n`,
);
console.log(`${rules.length} rules converted, ${rejected.length} left out.`);
