import {
  anchorFor,
  cardParts,
  cardText,
  detect,
  type Finding,
  findSecrets,
  fixJson,
  type Input,
  logTrim,
  mask,
  type ReadOptions,
  readTables,
  restore,
  run,
  type Vault,
  whatChanged,
  wordPieces,
} from '@carrylet/engine';

export type Job =
  | { kind: 'clean'; input: Input }
  | { kind: 'mask'; input: Input; vault: Vault }
  | { kind: 'restore'; reply: string; vault: Vault }
  | { kind: 'detect'; input: Input }
  | { kind: 'changed'; input: Input }
  | { kind: 'json'; input: Input }
  | { kind: 'table'; text: string; options: ReadOptions }
  | { kind: 'logs'; input: Input }
  | {
      kind: 'card';
      text: string;
      html?: string;
      question: string;
      /** Replace keys and personal details with stand-ins before drawing. */
      hide: boolean;
      /** The person's own words, hidden along with the rest. */
      words: string[];
      charsPerLine: number;
    };

function maskWithFindings(input: Input, vault: Vault) {
  const masked = mask(input, vault);
  if ('error' in masked) return masked;
  const options = input.options?.tool === 'safePaste' ? input.options : undefined;
  // The list on screen also needs what was found but left as it is.
  const hidden = new Set(masked.result.changes.map((change) => change.before));
  const findings: Finding[] = findSecrets(input.text, {
    words: [...(options?.words ?? []), ...(options?.include ?? [])],
    masks: (finding) => hidden.has(finding.value),
  });
  return { ...masked, findings };
}

// Only the first changes get word marks and a place to be put back.
const DETAILED = 200;

function compare(input: Input) {
  const out = whatChanged(input);
  if ('error' in out) return out;
  const after = (input.second ?? '').replace(/\r\n?/g, '\n');
  const before = input.text.replace(/\r\n?/g, '\n');
  const details = out.changes.slice(0, DETAILED).map((change) => ({
    pieces:
      change.kind === 'altered' ? wordPieces(change.before, change.after) : undefined,
    anchor: change.kind === 'removed' ? anchorFor(before, after, change) : undefined,
  }));
  return { ...out, details };
}

/** Trimmed logs are checked for secrets before they are shared. */
function trimmed(input: Input) {
  const out = logTrim(input);
  if ('error' in out) return out;
  const secrets = findSecrets(out.text).filter(
    (item) => item.certainty === 'sure' && !item.likelyHarmless,
  ).length;
  return { ...out, secrets };
}

/** A picture cannot be taken back, so anything found at all holds it up. */
function card(job: Extract<Job, { kind: 'card' }>) {
  let { text, question, html } = job;
  const drawn = () =>
    [question, text, cardText(question), cardText(text, html)].join('\n');
  const found = () => [
    ...new Set(findSecrets(drawn(), { words: job.words }).map((f) => f.value)),
  ];
  if (job.hide) {
    const options = { tool: 'safePaste', words: job.words, include: found() } as const;
    // Masked one at a time, with one set of numbers, so neither runs into the other.
    const asked = mask({ text: question, options }, { entries: [], counters: {} });
    if ('error' in asked) return asked;
    const answer = mask({ text, options }, asked.vault);
    if ('error' in answer) return answer;
    question = asked.result.text;
    text = answer.result.text;
    // Formatting cannot be masked in place, so the plain words are used.
    html = undefined;
  }
  const width = { charsPerLine: job.charsPerLine };
  const parts = [
    ...cardParts(question, width).map((part) => ({
      ...part,
      key: `q.${part.key}`,
      asked: true,
    })),
    ...cardParts(text, { ...width, ...(html && { html }) }),
  ];
  return { parts, secrets: found().length };
}

const jobs = {
  card,
  changed: (job: Extract<Job, { kind: 'changed' }>) => compare(job.input),
  json: (job: Extract<Job, { kind: 'json' }>) => fixJson(job.input),
  table: (job: Extract<Job, { kind: 'table' }>) => readTables(job.text, job.options),
  logs: (job: Extract<Job, { kind: 'logs' }>) => trimmed(job.input),
  clean: (job: Extract<Job, { kind: 'clean' }>) => run('cleanCopy', job.input),
  mask: (job: Extract<Job, { kind: 'mask' }>) => maskWithFindings(job.input, job.vault),
  restore: (job: Extract<Job, { kind: 'restore' }>) => restore(job.reply, job.vault),
  detect: (job: Extract<Job, { kind: 'detect' }>) => detect(job.input),
};

export type Outcome<K extends Job['kind']> = ReturnType<(typeof jobs)[K]>;

addEventListener('message', (event: MessageEvent<Job>) => {
  const job = event.data;
  postMessage((jobs[job.kind] as (job: Job) => unknown)(job));
});
