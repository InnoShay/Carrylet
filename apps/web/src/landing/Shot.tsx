const COLOURS = [
  ['#e9ecff', '#2F45E0', '#D2A354'],
  ['#14172a', '#6fe3d6', '#ff9ec4'],
  ['#fff3e2', '#d9772f', '#2F45E0'],
] as const;

/** A drawn stand-in for a screenshot. */
export function Shot({ kind }: { kind: 0 | 1 | 2 }) {
  const [paper, ink, accent] = COLOURS[kind];
  return (
    <svg className="shot" viewBox="0 0 112 72" aria-hidden="true">
      <rect width="112" height="72" fill={paper} />
      <rect x="8" y="8" width={38 + kind * 14} height="7" rx="3.5" fill={ink} />
      <rect x="8" y="22" width="96" height="4" rx="2" fill={ink} opacity=".22" />
      <rect x="8" y="30" width="78" height="4" rx="2" fill={ink} opacity=".22" />
      <rect x="8" y="42" width="44" height="22" rx="5" fill={ink} opacity=".16" />
      <rect x="58" y="42" width="46" height="22" rx="5" fill={accent} opacity=".55" />
    </svg>
  );
}
