export const MIN_LENGTH = 8;

export type Strength = 'too short' | 'weak' | 'fair' | 'strong';

/** A hint, not a promise: length counts most, then variety. */
export function strengthOf(password: string): Strength {
  const length = [...password].length;
  if (length < MIN_LENGTH) return 'too short';
  const variety = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}]/u].filter((kind) =>
    kind.test(password),
  ).length;
  if (new Set(password).size < 5) return 'weak';
  if (length >= 16 || (length >= 12 && variety >= 3)) return 'strong';
  return length >= 12 || variety >= 3 ? 'fair' : 'weak';
}

export function passwordProblem(first: string, second: string): string | undefined {
  if ([...first].length < MIN_LENGTH) return `Use at least ${MIN_LENGTH} characters.`;
  if (first !== second) return 'The two passwords are not the same.';
  return undefined;
}
