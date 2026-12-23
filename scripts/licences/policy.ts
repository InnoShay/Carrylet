const ALLOWED = new Set([
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  'MPL-2.0',
  'Unlicense',
  '0BSD',
  'Zlib',
  'OFL-1.1',
]);

// Accepted by name because each ships as a separate chunk with its source linked.
const OPERATORS = new Set(['AND', 'OR', 'WITH']);

const EXCEPTIONS = new Map([
  ['heic-to', 'LGPL-3.0'],
  // Says only "BSD"; its LICENSE file is the two-clause text.
  ['duck', 'BSD'],
]);

// The Python add-on is a separate download the person chooses, so it may also hold these.
const IN_ADDON = new Set([...ALLOWED, 'PSF-2.0', 'MIT-CMU', 'CC0-1.0']);

/** Reads an SPDX expression. Anything it cannot read is refused. */
export function isAllowed(packageName: string, expression: string): boolean {
  if (EXCEPTIONS.get(packageName) === expression) return true;
  return reads(expression, ALLOWED);
}

export function isAllowedInAddon(expression: string): boolean {
  return reads(expression, IN_ADDON);
}

function reads(expression: string, allowed: Set<string>): boolean {
  const tokens = expression.match(/[()]|[^\s()]+/g) ?? [];
  let next = 0;

  const term = (): boolean | undefined => {
    const token = tokens[next++];
    if (token === undefined || token === ')' || OPERATORS.has(token)) return undefined;
    if (token !== '(') return allowed.has(token);
    const inner = choice();
    return tokens[next++] === ')' ? inner : undefined;
  };

  const chain = (
    operator: string,
    operand: () => boolean | undefined,
    join: (a: boolean, b: boolean) => boolean,
  ): boolean | undefined => {
    let result = operand();
    while (result !== undefined && tokens[next] === operator) {
      next++;
      const other = operand();
      result = other === undefined ? undefined : join(result, other);
    }
    return result;
  };

  const all = () => chain('AND', term, (a, b) => a && b);
  const choice = (): boolean | undefined => chain('OR', all, (a, b) => a || b);

  const result = choice();
  return result === true && next === tokens.length;
}
