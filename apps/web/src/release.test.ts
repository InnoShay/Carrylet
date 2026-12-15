import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { release } from './release.ts';

// Checked here, not in the page, so visitors load no validation library for it.
const RELEASE = z
  .strictObject({
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    bytes: z.number().int().positive(),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
  })
  .nullable();

describe('release.json', () => {
  it('is empty or holds what the release script writes', () => {
    expect(RELEASE.safeParse(release).success).toBe(true);
  });
});
