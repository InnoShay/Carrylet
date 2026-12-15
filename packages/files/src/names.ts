import { extensionOf } from './kinds.ts';

const stem = (name: string): string => {
  const extension = extensionOf(name);
  return extension ? name.slice(0, -extension.length - 1) : name;
};

/** `report.pdf` and `locked` give `report locked.pdf`. */
export const outputName = (source: string, extension: string, what = ''): string => {
  const base = what ? `${stem(source)} ${what}` : stem(source);
  const name = `${base}.${extension}`;
  return name.toLowerCase() === source.toLowerCase() ? `${base} new.${extension}` : name;
};

/** Adds a number to any name that is already taken. */
export function unique(names: string[]): string[] {
  const taken = new Set<string>();
  return names.map((name) => {
    let next = name;
    for (let n = 2; taken.has(next.toLowerCase()); n++) {
      next = outputName(name, extensionOf(name), String(n));
    }
    taken.add(next.toLowerCase());
    return next;
  });
}
