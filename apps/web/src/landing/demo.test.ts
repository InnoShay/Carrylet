import { mask, run } from '@carrylet/engine';
import { describe, expect, it } from 'vitest';
import { emptyVault, SAMPLE_ENV, SAMPLE_KEY } from './demo.ts';
import { OUTCOME, RAW, STAND_IN } from './story.ts';

const masked = (text: string) => {
  const out = mask({ text, options: { tool: 'safePaste' } }, emptyVault());
  if (!('result' in out)) throw new Error(out.detail);
  return out.result.text;
};

describe('what the home page shows is what the tools do', () => {
  it('hides every secret in the sample file', () => {
    const out = masked(SAMPLE_ENV);
    for (const secret of ['hunter2pass', SAMPLE_KEY, 'lakshay@example.com'])
      expect(out).not.toContain(secret);
  });

  it('cleans and masks the story message into exactly what is dropped', () => {
    const cleaned = run('cleanCopy', {
      text: RAW,
      // With "remove chatter" on, a switch the tool offers.
      options: { tool: 'cleanCopy', destination: 'whatsapp', removeChatter: true },
    });
    if (!('text' in cleaned)) throw new Error(cleaned.detail);
    expect(masked(cleaned.text)).toBe(OUTCOME);
    expect(OUTCOME).toContain(STAND_IN);
  });
});
