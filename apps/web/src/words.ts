import { local, read } from './storage.ts';

export const WORDS_KEY = 'carrylet.words';

export const splitWords = (text: string): string[] =>
  text
    .split(',')
    .map((word) => word.trim())
    .filter(Boolean);

/** The words the person always wants hidden. */
export const savedWords = (): string => {
  const saved = read(local, WORDS_KEY);
  return typeof saved === 'string' ? saved : '';
};
