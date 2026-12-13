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
import { hasOpenFence, numberFootnotes } from './footnotes.ts';
import { fromHtml } from './from-html.ts';
import { fromMarkdown } from './from-markdown.ts';
import { missingWords } from './safety.ts';
import { tidy } from './tidy.ts';
import { toHtml } from './to-html.ts';
import { toMarkdown } from './to-markdown.ts';
import { PLAIN, STYLES, toText } from './to-text.ts';
import { type Block, plainText } from './tree.ts';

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
    const parsed = input.html
      ? fromHtml(input.html)
      : fromMarkdown(numberFootnotes(source));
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
      for (const item of chatter) {
        const start = Math.max(0, source.indexOf(item.text));
        changes.push({
          kind: 'removed',
          before: item.text,
          after: item.text,
          start,
          end: start + item.text.length,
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
    // Raw HTML input has no Markdown syntax, so its own text is what must survive.
    const original = input.html ? parsed.map(wordsOf).join(' ') : source;
    const missing = missingWords(original, `${text} ${html ?? ''}`, chosen);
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
      changes,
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

function wordsOf(block: Block): string {
  switch (block.kind) {
    case 'paragraph':
    case 'heading':
      return plainText(block.children);
    case 'code':
      return block.text;
    case 'quote':
      return block.blocks.map(wordsOf).join(' ');
    case 'list':
      return block.items.flatMap((item) => item.blocks.map(wordsOf)).join(' ');
    case 'table':
      return [block.head, ...block.rows].flat().map(plainText).join(' ');
    case 'rule':
      return '';
  }
}
