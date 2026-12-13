// Drawn for this project on a 24 px grid; the source is planning/design.
const PATHS = {
  clean: [
    'M4 7h10M4 12h7M4 17h9',
    'm17 11 1.3 2.7L21 15l-2.7 1.3L17 19l-1.3-2.7L13 15l2.7-1.3z',
  ],
  safe: ['M12 3 5 6v5.5c0 4.3 2.9 7.8 7 9.5 4.100-1.700 7-5.200 7-9.5V6z', 'M9 12h6'],
  copy: [
    'M11.5 8.5h5.5a3 3 0 0 1 3 3v5.5a3 3 0 0 1-3 3h-5.500a3 3 0 0 1-3-3v-5.500a3 3 0 0 1 3-3z',
    'M15.500 8.500V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v5.500a3 3 0 0 0 3 3h1.500',
  ],
  check: ['m5 12.500 4.500 4.500L19 7.500'],
  sun: [
    'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
    'M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400',
  ],
  search: [
    'M11 4.500a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13z',
    'm16 16 4.500 4.500',
  ],
  down: ['M12 4v11m-4.500-4.500L12 15l4.500-4.500M5 20h14'],
  x: ['m6 6 12 12M18 6 6 18'],
  undo: ['M8 5 3.500 9.500 8 14', 'M4 9.500h10a5.500 5.500 0 0 1 0 11h-3'],
  clip: [
    'M8 5h8a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z',
    'M9 5V4.500A1.500 1.500 0 0 1 10.500 3h3A1.500 1.500 0 0 1 15 4.500V5M9 11h6M9 15h4',
  ],
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="9" y="4" width="14" height="13" rx="4.500" fill="var(--aurum)" />
      <path
        d="M4 15.500c0 8 4 12.500 12 12.500s12-4.500 12-12.500"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.400"
        strokeLinecap="round"
      />
    </svg>
  );
}
