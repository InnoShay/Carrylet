import type {
  Change,
  EngineError,
  Input,
  Result,
  WhatChangedOptions,
} from '../contract.ts';
import { tooLarge } from '../limits.ts';
import { changedValues, safety, skippedMarkers } from './flags.ts';
import { type Block, compareLines, type Line, linesOf } from './lines.ts';
import { movedBlocks } from './moves.ts';
import {
  importsOf,
  type Language,
  languageOf,
  type Named,
  namedBlocks,
} from './names.ts';
import { compareProse } from './prose.ts';

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;
const shorten = (text: string) => (text.length > 120 ? `${text.slice(0, 117)}...` : text);
// A long list of warnings stops being read.
const MOST = 8;

/** When the new version is one function, only the matching part is compared. */
function matchingPart(
  old: string[],
  fresh: string[],
  language: Language,
): Named | undefined {
  const [first, ...rest] = namedBlocks(fresh, language).filter(
    (item, _, all) =>
      !all.some(
        (other) => other !== item && other.from <= item.from && other.to >= item.to,
      ),
  );
  if (!first || rest.length > 0) return undefined;
  // A whole class on its own is more likely a file with the rest dropped.
  if (
    /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\b/.test(
      fresh[first.from] ?? '',
    )
  )
    return undefined;
  const meaningful = fresh.filter(
    (line, i) => line.trim() && (i < first.from || i >= first.to),
  );
  if (meaningful.length > 0) return undefined;
  const match = namedBlocks(old, language).find((item) => item.name === first.name);
  return match && old.length > (match.to - match.from) * 2 ? match : undefined;
}

function changesFor(
  before: string,
  lines: Line[],
  after: string[],
  blocks: Block[],
  moved: Map<Block, string[]>,
) {
  const at = (line: number) => lines[line]?.start ?? before.length;
  return blocks.map((block): Change => {
    const start = at(block.from);
    const end = block.to > block.from ? at(block.to) : start;
    const added = after.slice(block.newFrom, block.newTo).join('\n');
    const removedOnly = block.newTo === block.newFrom;
    const kind = block.to === block.from ? 'added' : removedOnly ? 'removed' : 'altered';
    const reason = moved.has(block)
      ? 'Moved.'
      : { added: 'Added.', removed: 'Removed.', altered: 'Changed.' }[kind];
    return {
      kind,
      before: before.slice(start, end),
      after: added,
      start,
      end,
      reason,
      certain: true,
    };
  });
}

interface Report {
  warnings: string[];
  lost: string[];
  stats: Record<string, number>;
}

function codeReport(
  old: string[],
  fresh: string[],
  removed: string[],
  added: string[],
  language: Language,
): Report {
  const report: Report = { warnings: [], lost: [], stats: {} };
  const warn = (list: string[], say: (item: string) => string) => {
    for (const item of list.slice(0, MOST)) report.warnings.push(say(shorten(item)));
    if (list.length > MOST)
      report.warnings.push(`And ${list.length - MOST} more like that.`);
  };

  const skipped = skippedMarkers(old, fresh);
  warn(skipped, (line) => `Code was skipped: ${line}`);

  const before = namedBlocks(old, language);
  const after = namedBlocks(fresh, language);
  const names = new Set(after.map((item) => item.name));
  const known = new Set(before.map((item) => item.name));
  const gone: string[] = [];
  const renamed: string[] = [];
  for (const item of before) {
    if (names.has(item.name)) continue;
    const twin = after.find(
      (other) => !known.has(other.name) && other.body === item.body,
    );
    if (twin)
      renamed.push(
        `${item.name} looks renamed to ${twin.name}. Check that nothing still calls ${item.name}.`,
      );
    else gone.push(item.name);
  }
  warn(gone, (name) => `Function removed: ${name}`);

  const kept = new Set(importsOf(fresh));
  const imports = importsOf(old).filter((line) => !kept.has(line));
  warn(imports, (line) => `Import removed: ${line}`);

  const exported = (lines: string[]) =>
    lines.filter((line) => /^\s*export\s/.test(line)).length;
  const exportsLost = Math.max(0, exported(old) - exported(fresh));
  if (exportsLost > 0) report.warnings.push(`${plural(exportsLost, 'export')} removed.`);

  const unsafe = safety(old, fresh);
  if (unsafe.handlingRemoved > 0)
    report.warnings.push(
      `Error handling removed in ${plural(unsafe.handlingRemoved, 'place')}.`,
    );
  if (unsafe.testsRemoved > 0)
    report.warnings.push(`Tests removed or skipped: ${unsafe.testsRemoved}.`);
  warn(unsafe.ignores, (line) => `New ignore comment: ${line}`);
  warn(unsafe.unfinished, (line) => `Unfinished work: ${line}`);

  const values = changedValues(removed, added);
  warn(
    values.map(({ from, to }) => `${from} → ${to}`),
    (change) => `Value changed: ${change}`,
  );
  report.warnings.push(...renamed);

  report.lost = [
    ...gone.map((name) => `the function ${name}`),
    ...imports.map((line) => `the line "${line}"`),
    ...(unsafe.handlingRemoved > 0 ? ['the error handling'] : []),
    ...(unsafe.testsRemoved > 0 ? ['some tests'] : []),
    ...(skipped.length > 0 ? ['the code replaced by a short note'] : []),
  ];
  report.stats = {
    skipped: skipped.length,
    functionsRemoved: gone.length,
    importsRemoved: imports.length,
    valuesChanged: values.length,
  };
  return report;
}

function proseReport(before: string, after: string): Report {
  const { removed, facts, flipped, gaveUp } = compareProse(before, after);
  return {
    warnings: [
      ...(gaveUp ? ['Too different to compare sentence by sentence. Read both.'] : []),
      ...flipped
        .slice(0, MOST)
        .map(
          ({ from, to }) =>
            `A "no" or "not" may be lost: ${shorten(from)} Now: ${shorten(to)}`,
        ),
      ...removed
        .slice(0, MOST)
        .map((sentence) => `Sentence removed: ${shorten(sentence)}`),
      ...facts
        .slice(0, MOST)
        .map(({ from, to }) => `Changed: ${from} → ${to || 'nothing'}`),
    ],
    lost: [...flipped.map(({ from }) => from), ...removed].map(
      (sentence) => `"${shorten(sentence)}"`,
    ),
    stats: {
      sentencesRemoved: removed.length,
      valuesChanged: facts.length,
      meaningsFlipped: flipped.length,
    },
  };
}

function askAgain(lost: string[], language: Language): string {
  if (lost.length === 0) return '';
  const what = language === 'prose' ? 'text' : 'file';
  return `Your last answer left these out:\n${lost
    .slice(0, 30)
    .map((item) => `- ${item}`)
    .join('\n')}\n\nSend the complete ${what} with these put back and no placeholders.`;
}

const empty = (warnings: string[]): Result => ({
  text: '',
  changes: [],
  warnings,
  stats: {},
});

export function whatChanged(input: Input): Result | EngineError {
  const second = input.second ?? '';
  const large = tooLarge(input.text, second);
  if (large) return large;
  try {
    if (!input.text || !second) return empty(['Paste the other version to compare.']);
    const options: WhatChangedOptions =
      input.options?.tool === 'whatChanged' ? input.options : { tool: 'whatChanged' };
    // Offsets are given for the first version with plain line breaks.
    const before = input.text.replace(/\r\n?/g, '\n');
    const after = second.replace(/\r\n?/g, '\n');
    const allLines = linesOf(before);
    const whole = allLines.map((line) => line.text);
    const fresh = linesOf(after).map((line) => line.text);
    const language = languageOf([...whole.slice(0, 2000), ...fresh.slice(0, 2000)]);

    const part = language === 'prose' ? undefined : matchingPart(whole, fresh, language);
    const lines = part ? allLines.slice(part.from, part.to) : allLines;
    const old = part ? whole.slice(part.from, part.to) : whole;

    const loose = options.ignoreFormatting && language !== 'python';
    const key = (line: string) => (loose ? line.replace(/\s+/g, ' ').trim() : line);
    const blocks = compareLines(old.map(key), fresh.map(key));
    if (blocks.length === 0) {
      return empty([
        ...(part ? [`Compared with the function ${part.name} only.`] : []),
        'No differences.',
      ]);
    }
    const moved = movedBlocks(old, fresh, blocks);
    const partEnd = lines.at(-1)?.end ?? 0;
    const changes = changesFor(before.slice(0, partEnd), lines, fresh, blocks, moved);

    const stay = blocks.filter((block) => !moved.has(block));
    const droppedInMoves = [...moved.values()].flat();
    const removedLines = [
      ...stay.flatMap((block) => old.slice(block.from, block.to)),
      ...droppedInMoves,
    ];
    const movedFrom = new Set(
      [...moved.keys()]
        .flatMap((block) => old.slice(block.from, block.to))
        .map((line) => line.trim()),
    );
    // The other end of a move is not new text.
    const addedLines = blocks
      .flatMap((block) => fresh.slice(block.newFrom, block.newTo))
      .filter((line) => !movedFrom.has(line.trim()));

    const report =
      language === 'prose'
        ? proseReport(before, after)
        : codeReport(old, fresh, removedLines, addedLines, language);

    const linesRemoved = stay.reduce(
      (sum, block) =>
        sum + Math.max(0, block.to - block.from - (block.newTo - block.newFrom)),
      droppedInMoves.length,
    );
    const linesAdded = stay.reduce(
      (sum, block) =>
        sum + Math.max(0, block.newTo - block.newFrom - (block.to - block.from)),
      0,
    );
    const linesChanged = stay.reduce(
      (sum, block) => sum + Math.min(block.to - block.from, block.newTo - block.newFrom),
      0,
    );
    const warnings = [...report.warnings];
    if (part) warnings.unshift(`Compared with the function ${part.name} only.`);
    if (linesRemoved === 0 && report.lost.length === 0) {
      const what = [
        linesAdded > 0 && `${plural(linesAdded, 'line')} added`,
        moved.size > 0 && `${plural(moved.size, 'block')} moved`,
      ].filter(Boolean);
      // A rewritten line may have lost something, so it is never called safe.
      warnings.push(
        linesChanged > 0
          ? `${plural(linesChanged, 'line')} changed. Check what ${linesChanged === 1 ? 'it' : 'they'} replaced.`
          : `Nothing was removed. ${what.join(', ')}.`,
      );
    }
    return {
      text: askAgain(report.lost, language),
      changes,
      warnings,
      stats: {
        ...report.stats,
        linesRemoved,
        linesAdded,
        linesChanged,
        moved: moved.size,
      },
    };
  } catch (error) {
    return { error: 'INTERNAL', detail: error instanceof Error ? error.message : '' };
  }
}
