import type { Node } from './pattern.ts';

export function toSource(options: Node[][]): string {
  return options.map((sequence) => sequence.map(nodeSource).join('')).join('|');
}

function nodeSource(node: Node): string {
  if (node.kind === 'text' || node.kind === 'anchor') return node.source;
  if (node.kind === 'group') {
    return `(${node.capture ? '' : '?:'}${toSource(node.options)})`;
  }
  const { min, max } = node;
  const count =
    max === Number.POSITIVE_INFINITY
      ? min === 0
        ? '*'
        : min === 1
          ? '+'
          : `{${min},}`
      : min === 0 && max === 1
        ? '?'
        : min === max
          ? `{${min}}`
          : `{${min},${max}}`;
  return `${nodeSource(node.node)}${count}${node.lazy ? '?' : ''}`;
}

const varies = (node: Node): boolean => {
  if (node.kind === 'repeat') return node.min !== node.max || varies(node.node);
  if (node.kind !== 'group') return false;
  return node.options.some((sequence) => sequence.some(varies));
};

/** A repeat of something that itself varies in length can take ages to fail. */
export function hasNestedRepeat(options: Node[][]): boolean {
  return options.some((sequence) =>
    sequence.some((node) => {
      if (node.kind === 'group') return hasNestedRepeat(node.options);
      if (node.kind !== 'repeat') return false;
      if (node.max > 1 && varies(node.node)) return true;
      return node.node.kind === 'group' && hasNestedRepeat(node.node.options);
    }),
  );
}

/** A string the pattern should match, built from the pattern itself. */
export function sampleOf(options: Node[][]): string {
  let turn = 0;
  const build = (node: Node): string => {
    if (node.kind === 'anchor') return '';
    if (node.kind === 'text') return node.sample[turn++ % node.sample.length] ?? '';
    if (node.kind === 'group') return (node.options[0] ?? []).map(build).join('');
    return Array.from({ length: node.min }, () => build(node.node)).join('');
  };
  return (options[0] ?? []).map(build).join('');
}
