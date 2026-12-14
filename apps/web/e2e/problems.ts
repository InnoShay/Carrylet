import type { ConsoleMessage } from '@playwright/test';

/**
 * Every test comes from one address, so the counting limit can be reached. That
 * refusal is the limit working; the counting itself has its own tests.
 */
export const isProblem = (message: ConsoleMessage): boolean =>
  message.type() === 'error' &&
  !(message.location().url.endsWith('/api/v1/count') && message.text().includes('429'));
