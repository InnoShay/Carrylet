export const LIMIT_BYTES = 200 * 1024;

/** The JavaScript a page loads before anything else happens. */
export function scriptsOf(html: string): string[] {
  const found = html.matchAll(
    /<(?:script\b[^>]*?\ssrc|link\b[^>]*?rel="modulepreload"[^>]*?\shref)="([^"]+)"/g,
  );
  return [...new Set(Array.from(found, (match) => match[1] ?? ''))];
}
