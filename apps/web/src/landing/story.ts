import { SAMPLE_KEY } from './demo.ts';

export const KEY = SAMPLE_KEY;
export const STAND_IN = '[[AI_KEY_1]]';

/** The message, in pieces that stay and pieces that fixing takes away. */
export const PIECES: (string | { junk: string } | { key: true })[] = [
  { junk: '## ' },
  'Deploy notes\n\n',
  { junk: '**' },
  'Run',
  { junk: '**' },
  ' the build, then push.\n',
  { junk: '- ' },
  'set ',
  { junk: '`' },
  '.env',
  { junk: '`' },
  '\n',
  { junk: '- ' },
  'use key ',
  { key: true },
  '\n',
  { junk: '- ' },
  'check the logs',
  { junk: '\n\nLet me know if you need anything else!' },
];

/** The message as the chat gave it. */
export const RAW = PIECES.map((piece) => {
  if (typeof piece === 'string') return piece;
  return 'junk' in piece ? piece.junk : KEY;
}).join('');

/**
 * What Clean Copy (for WhatsApp, chatter removed) and then Safe Paste make of it.
 * A test runs both and compares.
 */
export const OUTCOME = `*Deploy notes*\n\n*Run* the build, then push.\n\n- set \`.env\`\n- use key ${STAND_IN}\n- check the logs`;
