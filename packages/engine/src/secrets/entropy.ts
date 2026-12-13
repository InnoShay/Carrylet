/** How mixed the characters are, in bits for each character. */
export function entropy(value: string): number {
  const counts = new Map<string, number>();
  for (const mark of value) counts.set(mark, (counts.get(mark) ?? 0) + 1);
  return Array.from(counts.values()).reduce((sum, count) => {
    const share = count / value.length;
    return sum - share * Math.log2(share);
  }, 0);
}
