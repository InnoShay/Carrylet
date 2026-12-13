/** From planning/design: one place for every spring. */
export const springs = {
  snap: { stiffness: 520, damping: 34, mass: 1 },
  panel: { stiffness: 380, damping: 31, mass: 0.9 },
  soft: { stiffness: 170, damping: 22, mass: 1 },
  drift: { stiffness: 120, damping: 16, mass: 0.6 },
} as const;
