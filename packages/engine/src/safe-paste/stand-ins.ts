import type { Vault } from '../contract.ts';

/** Highest number already written in the text for each type, escaped or not. */
export function numbersIn(text: string): Map<string, number> {
  const highest = new Map<string, number>();
  for (const [token] of text.matchAll(/[A-Z][A-Z0-9_\\]{0,60}/g)) {
    const name = token.replaceAll('\\', '');
    const cut = name.lastIndexOf('_');
    const number = Number(name.slice(cut + 1));
    if (cut < 1 || !Number.isSafeInteger(number)) continue;
    const type = name.slice(0, cut);
    highest.set(type, Math.max(highest.get(type) ?? 0, number));
  }
  return highest;
}

/** Hands out stand-ins, one for each value, with numbers that are never reused. */
export function standInMaker(vault: Vault, text: string) {
  const entries = [...vault.entries];
  const counters = { ...vault.counters };
  const known = new Map(entries.map((entry) => [entry.value, entry.standIn]));
  for (const [type, number] of numbersIn(text)) {
    counters[type] = Math.max(counters[type] ?? 0, number);
  }
  return {
    standIn(value: string, type: string): string {
      const existing = known.get(value);
      if (existing) return existing;
      const number = (counters[type] ?? 0) + 1;
      counters[type] = number;
      const standIn = `${type}_${number}`;
      known.set(value, standIn);
      entries.push({ standIn, value, type });
      return standIn;
    },
    vault: (): Vault => ({ entries, counters }),
  };
}
