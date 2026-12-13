import type {
  Change,
  CleanCopyOptions,
  EngineError,
  Input,
  Result,
} from '../contract.ts';
import { tooLarge } from '../limits.ts';
import { listChanges } from './changes.ts';
import { findChatter } from './chatter.ts';
import { hasOpenFence, prepareMarkdown } from './footnotes.ts';
import { fromHtml } from './from-html.ts';
import { fromMarkdown } from './from-markdown.ts';
import { missingWords } from './safety.ts';
import { tidy } from './tidy.ts';
import { toHtml } from './to-html.ts';
import { toMarkdown } from './to-markdown.ts';
import { PLAIN, STYLES, toText } from './to-text.ts';
import type { Block } from './tree.ts';

const CITED = /【[^】\n]{0,100}】|\[\d{1,3}(?:[,–-] ?\d{1,3}){0,8}\]/g;

function render(
  blocks: Block[],
  options: CleanCopyOptions,
): { text: string; html?: string } {
  const { destination } = options;
  if (destination === 'github') return { text: toMarkdown(blocks) };
  const formatted =
    destination === 'email' ||
    destination === 'docs' ||
    (destination === 'slack' && !options.slackMarkup);
  if (formatted) return { text: toText(blocks, PLAIN), html: toHtml(blocks) };
  return { text: toText(blocks, STYLES[destination]) };
}

function has(
  blocks: Block[],
  test: (block: Block, depth: number) => boolean,
  depth = 0,
): boolean {
  return blocks.some((block) => {
    if (test(block, depth)) return true;
    if (block.kind === 'quote') return has(block.blocks, test, depth);
    if (block.kind !== 'list') return false;
    return block.items.some((item) => has(item.blocks, test, depth + 1));
  });
}

function warningsFor(
  blocks: Block[],
  source: string,
  options: CleanCopyOptions,
): string[] {
  const { destination } = options;
  const textOnly = ['whatsapp', 'linkedin', 'plain'].includes(destination);
  const warnings: string[] = [];
  if (textOnly && has(blocks, (block) => block.kind === 'table')) {
    warnings.push('Tables are not supported there, so each row became lines.');
  }
  if (destination === 'whatsapp') {
    if (has(blocks, (block, depth) => block.kind === 'list' && depth >= 2)) {
      warnings.push('Lists deeper than two levels were flattened.');
    }
    const starred = (block: Block) =>
      (block.kind === 'paragraph' || block.kind === 'heading') &&
      block.children.some(
        (item) =>
          item.kind === 'text' && /\*[^*\s](?:[^*\n]{0,200}[^*\s])?\*/.test(item.text),
      );
    if (has(blocks, starred))
      warnings.push('Some stars in your text will look bold on WhatsApp.');
  }
  if (hasOpenFence(source))
    warnings.push('A code block was not closed, so it runs to the end.');
  if (/\$\$|\\\(|\\\[[\s\S]{0,500}[\\^_=]/.test(source))
    warnings.push('Maths is left as written.');
  return warnings;
}

export function cleanCopy(input: Input): Result | EngineError {
  const large = tooLarge(input.text, input.html);
  if (large) return large;
  try {
    const options: CleanCopyOptions =
      input.options?.tool === 'cleanCopy'
        ? input.options
        : { tool: 'cleanCopy', destination: 'plain' };
    const source = input.text.replace(/\r\n?/g, '\n');
    const page = input.html ? fromHtml(input.html) : undefined;
    const parsed = page?.blocks ?? fromMarkdown(prepareMarkdown(source));
    const chatter = findChatter(parsed);
    const removed = options.removeChatter
      ? new Set(chatter.map((item) => item.index))
      : new Set();
    const blocks = tidy(
      parsed.filter((_, index) => !removed.has(index)),
      options,
    );
    const { text, html } = render(blocks, options);
    const unchanged = text === source && !input.html;

    const changes: Change[] = listChanges(source, text, 'Changed for where it is going.');
    if (!options.removeChatter) {
      const paragraphs = source.trim().split(/\n[ \t]*\n/);
      for (const item of chatter) {
        // Only the first or last paragraph is ever chatter.
        const raw = (item.index === 0 ? paragraphs[0] : paragraphs.at(-1)) ?? '';
        const start = item.index === 0 ? source.indexOf(raw) : source.lastIndexOf(raw);
        changes.push({
          kind: 'removed',
          before: raw,
          after: raw,
          start,
          end: start + raw.length,
          reason: 'Chatter. Tick to remove it.',
          certain: false,
        });
      }
    }

    const chosen = [
      ...(options.removeChatter ? chatter.map((item) => item.text) : []),
      ...(options.removeCitations ? (source.match(CITED) ?? []) : []),
    ];
    const warnings = warningsFor(parsed, source, options);
    // A web page has no Markdown syntax, so all of its own words must survive.
    const missing = missingWords(page?.words ?? source, text, chosen);
    if (missing.length > 0) {
      warnings.push(
        `Some words may be missing: ${[...new Set(missing)].slice(0, 5).join(', ')}. Compare with the original.`,
      );
    }
    if (unchanged && warnings.length === 0)
      warnings.push('Already clean. Copied as it is.');
    return {
      text,
      ...(html === undefined ? {} : { html }),
      changes: inInput(input.text, changes),
      warnings,
      stats: {
        changes: changes.filter((change) => change.certain).length,
        chatter: chatter.length,
        characters: [...text].length,
      },
    };
  } catch (error) {
    return { error: 'INTERNAL', detail: error instanceof Error ? error.message : '' };
  }
}

/** Offsets were measured with plain line breaks; point them back into the input. */
function inInput(text: string, changes: Change[]): Change[] {
  const cuts = Array.from(text.matchAll(/\r\n/g), (match, i) => match.index - i);
  if (cuts.length === 0) return changes;
  const original = (index: number) => {
    let low = 0;
    let high = cuts.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((cuts[middle] ?? 0) < index) low = middle + 1;
      else high = middle;
    }
    return index + low;
  };
  return changes.map((change) => ({
    ...change,
    start: original(change.start),
    end: original(change.end),
  }));
}
