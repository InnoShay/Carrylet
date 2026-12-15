import {
  type Block,
  fromHtml,
  fromMarkdown,
  PLAIN,
  toHtml,
  toMarkdown,
  toText,
} from '@carrylet/engine/convert';
import mammoth from 'mammoth';
import { FileProblem } from './errors.ts';

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** A whole page that holds only what our own writer made. */
export const htmlPage = (body: string, title: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${escapeHtml(title)}</title>
<style>
body{font:16px/1.6 system-ui,sans-serif;max-width:44rem;margin:2rem auto;padding:0 1rem;color:#161821}
pre{background:#f4f5f7;padding:.75rem;overflow-wrap:anywhere;white-space:pre-wrap}
table{border-collapse:collapse}td,th{border:1px solid #d5d7de;padding:.3rem .6rem;text-align:left}
img{max-width:100%}
</style>
</head>
<body>
${body}
</body>
</html>
`;

export const markdownBlocks = (markdown: string): Block[] => fromMarkdown(markdown);

export const markdownToHtml = (markdown: string, title: string): string =>
  htmlPage(toHtml(fromMarkdown(markdown)), title);

/** Headings, lists, tables and links are kept; pictures and styling are not. */
export async function readDocx(bytes: Uint8Array): Promise<Block[]> {
  const input =
    typeof Buffer === 'undefined'
      ? { arrayBuffer: bytes.slice().buffer }
      : { buffer: Buffer.from(bytes) };
  try {
    const { value } = await mammoth.convertToHtml(input, {
      convertImage: mammoth.images.imgElement(async () => ({ src: '' })),
    });
    return fromHtml(value).blocks;
  } catch {
    throw new FileProblem(
      'This Word file could not be read. It may be damaged or locked.',
    );
  }
}

export type TextFormat = 'html' | 'markdown' | 'text';

export function writeBlocks(blocks: Block[], to: TextFormat, title: string): string {
  if (to === 'html') return htmlPage(toHtml(blocks), title);
  return (
    `${to === 'markdown' ? toMarkdown(blocks) : toText(blocks, PLAIN)}`.trimEnd() + '\n'
  );
}
