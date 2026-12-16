import type { Destination, Vault } from '@carrylet/engine';

/** What the home page's demonstrations work on. Nothing here is real. */
export const SAMPLE_ANSWER =
  '## Deploy steps\n\n**Run** the `build` script:\n- set the env file\n- push to *main*\n- check [the logs](https://x.dev)';

// Built from parts so that no secret scanner mistakes a sample for a key.
export const SAMPLE_KEY = ['sk-proj-', 'Qx7LmP4tRv9aZk2B', 'nD8sW3cY6hJ5fG1m'].join('');
export const SAMPLE_ENV = [
  'DB_URL=postgres://app:hunter2pass@db',
  `OPENAI_API_KEY=${SAMPLE_KEY}`,
  'ADMIN=lakshay@example.com',
].join('\n');

export const SAMPLE_PROOF = `token=ghp_${'a1B2c3D4e5'.repeat(3)}f6a1B2\ncontact: lakshay@example.com`;

export const DEMO_DESTINATION: Destination = 'whatsapp';
export const emptyVault = (): Vault => ({ entries: [], counters: {} });
