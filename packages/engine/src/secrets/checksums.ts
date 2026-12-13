/** The card number check. */
export function passesLuhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) digit = digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
    sum += digit;
  }
  return sum % 10 === 0;
}

// Verhoeff tables: multiplication in the dihedral group of order ten, and a permutation.
const times = (a: number, b: number): number => {
  if (a < 5) return b < 5 ? (a + b) % 5 : ((a + b - 5) % 5) + 5;
  return b < 5 ? ((a - 5 - b + 5) % 5) + 5 : (a - b + 5) % 5;
};
const STEP = [1, 5, 7, 6, 2, 8, 3, 0, 9, 4];
const permuted = (digit: number, rounds: number): number => {
  let value = digit;
  for (let i = 0; i < rounds % 8; i++) value = STEP[value] ?? 0;
  return value;
};

/** The Aadhaar number check. */
export function passesVerhoeff(digits: string): boolean {
  let check = 0;
  for (let i = 0; i < digits.length; i++) {
    check = times(check, permuted(Number(digits[digits.length - 1 - i]), i));
  }
  return check === 0;
}
