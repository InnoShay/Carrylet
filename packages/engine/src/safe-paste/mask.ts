import type {
  Change,
  EngineError,
  Input,
  Result,
  SafePasteOptions,
  Vault,
} from '../contract.ts';
import { tooLarge } from '../limits.ts';
import { type Finding, findSecrets } from '../secrets/find.ts';
import { standInMaker } from './stand-ins.ts';
import { fingerprint } from './trusted.ts';

const REASONS: Record<Finding['category'], string> = {
  key: 'A key with a known shape.',
  password: 'A password or token.',
  personal: 'A personal detail.',
  word: 'One of your words.',
};

function chosen(found: Finding, options: SafePasteOptions): boolean {
  if (options.exclude?.includes(found.value)) return false;
  // A tick made now outweighs trust given earlier.
  if (options.include?.includes(found.value)) return true;
  const { trusted } = options;
  if (trusted?.fingerprints.includes(fingerprint(found.value, trusted.salt)))
    return false;
  if (found.certainty === 'maybe') return false;
  return found.category !== 'personal' || options.personal !== 'highlight';
}

export function mask(
  input: Input,
  vault: Vault,
): { result: Result; vault: Vault } | EngineError {
  const large = tooLarge(input.text);
  if (large) return large;
  try {
    const options: SafePasteOptions =
      input.options?.tool === 'safePaste' ? input.options : { tool: 'safePaste' };
    const { text } = input;
    const words = options.words ?? [];
    const masks = (finding: Finding) => chosen(finding, options);
    let found = findSecrets(text, { words, masks });
    // Chosen values that no check found are the words the person clicked.
    const clicked = (options.include ?? []).filter(
      (value) => !found.some((item) => item.value === value),
    );
    if (clicked.length > 0)
      found = findSecrets(text, { words: [...words, ...clicked], masks });
    const maker = standInMaker(vault, text);
    const changes: Change[] = [];
    let out = '';
    let at = 0;
    for (const item of found.filter((finding) => chosen(finding, options))) {
      const standIn = `[[${maker.standIn(item.value, item.type)}]]`;
      out += text.slice(at, item.start) + standIn;
      at = item.end;
      changes.push({
        kind: 'masked',
        before: item.value,
        after: standIn,
        start: item.start,
        end: item.end,
        reason: REASONS[item.category],
        certain: item.certainty === 'sure',
      });
    }
    const maybe = found.filter((item) => item.certainty === 'maybe').length;
    return {
      result: {
        text: out + text.slice(at),
        changes,
        warnings:
          found.length === 0
            ? ['Nothing found by these checks. Read it before you send it.']
            : [],
        stats: { found: found.length, masked: changes.length, maybe },
      },
      vault: maker.vault(),
    };
  } catch (error) {
    return { error: 'INTERNAL', detail: error instanceof Error ? error.message : '' };
  }
}
