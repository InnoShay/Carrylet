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
  diff: ['M8 4v10M3.5 9h9', 'M11.5 19h9', 'M18 5.5 21 8.5l-3 3'],
  json: [
    'M9 4c-2 0-3 1-3 3v2.5c0 1.3-.8 2.5-2 2.5 1.2 0 2 1.2 2 2.5V17c0 2 1 3 3 3',
    'M15 4c2 0 3 1 3 3v2.5c0 1.3.8 2.5 2 2.5-1.2 0-2 1.2-2 2.5V17c0 2-1 3-3 3',
  ],
  table: [
    'M6.5 4.5h11a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3z',
    'M3.5 10h17M10 10v9.5',
  ],
  logs: ['M4 6h16M4 10h9M4 14h16M4 18h9'],
  card: [
    'M8 3.5h8a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4z',
    'M8 9h8M8 13h5',
    'M16 17h.01',
  ],
  shots: [
    'M10 8h8a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3z',
    'M17 4.5H7A3.5 3.5 0 0 0 3.5 8v7',
    'm8 18 4-4 3 3 2-2 3 3',
  ],
  files: [
    'M13 3.5H8A2.5 2.5 0 0 0 5.500 6v12A2.500 2.500 0 0 0 8 20.500h8a2.500 2.500 0 0 0 2.500-2.500V9z',
    'M13 3.5V9h5.5',
    'M9 14.5h6',
  ],
  gear: [
    'M4 7h9M18.5 7H20M4 17h1.500M11 17h9',
    'M15.700 4.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z',
    'M8.300 14.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z',
  ],
  globe: [
    'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17z',
    'M3.5 12h17M12 3.5c3 3.2 3 13.8 0 17M12 3.5c-3 3.2-3 13.8 0 17',
  ],
  wifi: [
    'M3 9.5a14 14 0 0 1 18 0M6 13a9.5 9.5 0 0 1 12 0M9 16.5a5 5 0 0 1 6 0',
    'M12 19.5h.01',
  ],
  convert: ['M4 8h13m-3.5-4L17.5 8 14 12', 'M20 16H7m3.5-4L6.5 16l3.5 4'],
  compress: ['M4 4l6 6m0-5v5H5M20 20l-6-6m0 5v-5h5M20 4l-6 6m5 0h-5V5M4 20l6-6m-5 0h5v5'],
  merge: ['M7 4v4c0 4 5 4 5 8v4M17 4v4c0 4-5 4-5 8', 'm9 17.5 3 3 3-3'],
  lock: [
    'M8 10.5h8a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3z',
    'M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.5v2',
  ],
  chev: ['m9 6 6 6-6 6'],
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
