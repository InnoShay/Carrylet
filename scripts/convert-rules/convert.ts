import { z } from 'zod';
import { hasNestedRepeat, toSource } from './emit.ts';
import { parsePattern } from './pattern.ts';

const allowSchema = z.object({
  regexes: z.array(z.string()).optional(),
  stopwords: z.array(z.string()).optional(),
  regexTarget: z.string().optional(),
  paths: z.array(z.string()).optional(),
  condition: z.string().optional(),
});

const fileSchema = z.object({
  rules: z.array(
    z.object({
      id: z.string(),
      regex: z.string().optional(),
      keywords: z.array(z.string()).optional(),
      entropy: z.number().optional(),
      secretGroup: z.number().optional(),
      path: z.string().optional(),
      allowlists: z.array(allowSchema).optional(),
    }),
  ),
});

export type SourceRule = z.infer<typeof fileSchema>['rules'][number];

export interface Rule {
  id: string;
  source: string;
  keywords: string[];
  entropy: number;
  group: number;
  /** Matches to drop: checked against the secret. */
  except: string[];
  stopwords: string[];
}

export interface Conversion {
  rules: Rule[];
  rejected: { id: string; why: string }[];
}

// Left out on purpose, with the reason shown in the report.
const SKIPPED: Record<string, string> = {
  'generic-api-key':
    'covered by the engine\'s own "maybe" check, which asks before masking',
};

function convertOne(rule: SourceRule): Rule {
  if (rule.path) throw new Error('only applies to named files');
  if (!rule.regex) throw new Error('has no pattern');
  if (!rule.keywords?.length) throw new Error('has no keyword to gate it');
  const tree = parsePattern(rule.regex);
  if (hasNestedRepeat(tree)) throw new Error('has nested repeats');
  const source = toSource(tree);
  new RegExp(source, 'dg');

  // Exceptions that depend on a file name or need every condition do not apply to pastes.
  const allow = (rule.allowlists ?? []).filter(
    (item) => item.condition?.toUpperCase() !== 'AND' && item.regexTarget !== 'line',
  );
  const except = allow
    .filter((item) => item.regexTarget !== 'match')
    .flatMap((item) => item.regexes ?? [])
    .map((regex) => toSource(parsePattern(regex)));
  return {
    id: rule.id,
    source,
    keywords: rule.keywords.map((keyword) => keyword.toLowerCase()),
    entropy: rule.entropy ?? 0,
    group: rule.secretGroup ?? 0,
    except,
    stopwords: allow.flatMap((item) => item.stopwords ?? []),
  };
}

export function convertRules(parsed: unknown): Conversion {
  const conversion: Conversion = { rules: [], rejected: [] };
  for (const rule of fileSchema.parse(parsed).rules) {
    try {
      const why = SKIPPED[rule.id];
      if (why) throw new Error(why);
      conversion.rules.push(convertOne(rule));
    } catch (error) {
      conversion.rejected.push({
        id: rule.id,
        why: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return conversion;
}
