import { type Block, fromMarkdown, type Inline } from '@carrylet/engine/convert';
import {
  AlignmentType,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  type ParagraphChild,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

const HEADINGS = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
];
const CODE_FONT = 'Courier New';

interface Look {
  bold?: boolean;
  italics?: boolean;
  strike?: boolean;
  style?: string;
}

const runs = (items: Inline[], look: Look = {}): ParagraphChild[] =>
  items.flatMap((item) => run(item, look));

function run(item: Inline, look: Look): ParagraphChild[] {
  switch (item.kind) {
    case 'text':
      return [new TextRun({ text: item.text, ...look })];
    case 'code':
      return [new TextRun({ text: item.text, font: CODE_FONT, ...look })];
    case 'strong':
      return runs(item.children, { ...look, bold: true });
    case 'em':
      return runs(item.children, { ...look, italics: true });
    case 'strike':
      return runs(item.children, { ...look, strike: true });
    case 'break':
      return [new TextRun({ break: 1 })];
    case 'image':
      // Pictures are never fetched, so their words stand in for them.
      return [new TextRun({ text: item.alt, ...look })];
    case 'link':
      return /^(https?|mailto):/i.test(item.href)
        ? [
            new ExternalHyperlink({
              link: item.href,
              children: runs(item.children, { ...look, style: 'Hyperlink' }),
            }),
          ]
        : runs(item.children, look);
  }
}

const paragraphs = (blocks: Block[], depth = 0, quoted = false): (Paragraph | Table)[] =>
  blocks.flatMap((block) => paragraph(block, depth, quoted));

function paragraph(block: Block, depth: number, quoted: boolean): (Paragraph | Table)[] {
  const indent = quoted ? { indent: { left: 720 } } : {};
  switch (block.kind) {
    case 'paragraph':
      return [new Paragraph({ children: runs(block.children), ...indent })];
    case 'heading':
      return [
        new Paragraph({
          children: runs(block.children),
          heading: HEADINGS[block.level - 1] ?? HeadingLevel.HEADING_6,
        }),
      ];
    case 'code':
      return block.text.split('\n').map(
        (line) =>
          new Paragraph({
            children: [new TextRun({ text: line, font: CODE_FONT, size: 20 })],
            ...indent,
          }),
      );
    case 'quote':
      return paragraphs(block.blocks, depth, true);
    case 'rule':
      return [new Paragraph({ thematicBreak: true })];
    case 'list':
      return block.items.flatMap((item) => {
        const [first, ...rest] = item.blocks;
        const box = item.checked === undefined ? '' : item.checked ? '☒ ' : '☐ ';
        const lead = new Paragraph({
          children: [
            new TextRun(box),
            ...(first?.kind === 'paragraph' ? runs(first.children) : []),
          ],
          numbering: {
            reference: block.ordered ? 'numbers' : 'bullets',
            level: Math.min(depth, 8),
          },
        });
        const others = first?.kind === 'paragraph' ? rest : item.blocks;
        return [lead, ...paragraphs(others, depth + 1, quoted)];
      });
    case 'table':
      return [
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [block.head, ...block.rows].map(
            (cells, row) =>
              new TableRow({
                tableHeader: row === 0,
                children: cells.map(
                  (cell) =>
                    new TableCell({
                      children: [
                        new Paragraph({ children: runs(cell, { bold: row === 0 }) }),
                      ],
                    }),
                ),
              }),
          ),
        }),
      ];
  }
}

const levels = (format: (typeof LevelFormat)[keyof typeof LevelFormat]) =>
  Array.from({ length: 9 }, (_, level) => ({
    level,
    format,
    text: format === LevelFormat.BULLET ? '•' : `%${level + 1}.`,
    alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
  }));

export function blocksToDocx(blocks: Block[]): Promise<Blob> {
  const document = new Document({
    numbering: {
      config: [
        { reference: 'bullets', levels: levels(LevelFormat.BULLET) },
        { reference: 'numbers', levels: levels(LevelFormat.DECIMAL) },
      ],
    },
    sections: [{ children: paragraphs(blocks) }],
  });
  return Packer.toBlob(document);
}

export const markdownToDocx = (markdown: string): Promise<Blob> =>
  blocksToDocx(fromMarkdown(markdown));
