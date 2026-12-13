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
      type: rule.id.toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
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
    const span = match.indices?.[rule.group || (match.length > 1 ? 1 : 0)];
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

/** Runs each rule only when one of its keywords is in the text. */
export function findByRules(text: string, rules: readonly Rule[]): Candidate[] {
  const lower = text.toLowerCase();
  return rules
    .filter((rule) => rule.keywords.some((keyword) => lower.includes(keyword)))
    .flatMap((rule) => matches(text, compile(rule)));
}
