/**
 * The shorter side is the one limited, so that a long screenshot keeps its width
 * and its words stay readable. Nothing is ever made larger.
 */
export function shrunkSize(width: number, height: number, side: number) {
  const scale = Math.min(1, side / Math.min(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
