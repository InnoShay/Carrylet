import { entropy } from './entropy.ts';
import type { Rule } from './rule.ts';
import type { Candidate } from './types.ts';

interface Compiled {
  rule: Rule;
  type: string;
  pattern: RegExp;
  except: RegExp[];
}

const compiled = new Map<Rule, Compiled>();

function compile(rule: Rule): Compiled {
  let made = compiled.get(rule);
  if (!made) {
    made = {
      rule,
      // Stand-in names must start with a letter.
      type: rule.id
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^(?=\d)/, 'KEY_'),
      pattern: new RegExp(rule.source, 'dg'),
      except: rule.except.map((source) => new RegExp(source)),
    };
    compiled.set(rule, made);
  }
  return made;
}

function matches(text: string, { rule, type, pattern, except }: Compiled): Candidate[] {
  const found: Candidate[] = [];
  for (const match of text.matchAll(pattern)) {
    const span = match.indices?.[rule.group] ?? match.indices?.[0];
    if (!span) continue;
    const [start, end] = span;
    const value = text.slice(start, end);
    const lower = value.toLowerCase();
    if (rule.entropy && entropy(value) < rule.entropy) continue;
    if (except.some((item) => item.test(value))) continue;
    if (rule.stopwords.some((word) => lower.includes(word))) continue;
    found.push({ type, category: 'key', certainty: 'sure', start, end });
  }
  return found;
}

// A key sits close to its keyword, so each rule only reads the text around one.
// This keeps large pastes fast.
const BEFORE = 300;
const AFTER = 2000;

function windows(lower: string, keywords: string[]): [number, number][] {
  const hits: number[] = [];
  for (const keyword of keywords) {
    for (
      let at = lower.indexOf(keyword);
      at >= 0;
      at = lower.indexOf(keyword, at + keyword.length)
    ) {
      hits.push(at);
    }
  }
  const found: [number, number][] = [];
  for (const hit of hits.sort((a, b) => a - b)) {
    const last = found.at(-1);
    if (last && hit - BEFORE <= last[1]) last[1] = hit + AFTER;
    else found.push([Math.max(0, hit - BEFORE), hit + AFTER]);
  }
  return found;
}

/** Runs each rule only where one of its keywords is in the text. */
export function findByRules(text: string, rules: readonly Rule[]): Candidate[] {
  // Lower-casing can lengthen a few letters; then offsets would not line up.
  const folded = text.toLowerCase();
  const lower =
    folded.length === text.length
      ? folded
      : text.replace(/[A-Z]+/g, (run) => run.toLowerCase());
  return rules.flatMap((rule) =>
    windows(lower, rule.keywords).flatMap(([from, to]) => {
      const part = text.slice(from, to);
      return matches(part, compile(rule)).map((found) => ({
        ...found,
        start: found.start + from,
        end: found.end + from,
      }));
    }),
  );
}
