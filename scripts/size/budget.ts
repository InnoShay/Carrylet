export const LIMIT_BYTES = 200 * 1024;

/** Why a page fails the budget, if it does. */
export function problemWith(
  page: string,
  scriptCount: number,
  bytes: number,
): string | undefined {
  // The app page always has a script; finding none means the search missed it.
  if (page === 'index.html' && scriptCount === 0) return `No script found in ${page}.`;
  if (bytes > LIMIT_BYTES) return `${page} is over the ${LIMIT_BYTES / 1024} KB limit.`;
  return undefined;
}

/** The JavaScript a page loads before anything else happens. */
export function scriptsOf(html: string): string[] {
  const found = html.matchAll(
    /<(?:script\b[^>]*?\ssrc|link\b[^>]*?rel="modulepreload"[^>]*?\shref)="([^"]+)"/g,
  );
  return [...new Set(Array.from(found, (match) => match[1] ?? ''))];
}
