import {
  detect,
  type Finding,
  findSecrets,
  type Input,
  mask,
  restore,
  run,
  type Vault,
} from '@carrylet/engine';

export type Job =
  | { kind: 'clean'; input: Input }
  | { kind: 'mask'; input: Input; vault: Vault }
  | { kind: 'restore'; reply: string; vault: Vault }
  | { kind: 'detect'; input: Input };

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

const jobs = {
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
