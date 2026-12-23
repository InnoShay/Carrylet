export const SIZES = {
  square: { width: 1080, height: 1080 },
  portrait: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
  wide: { width: 1600, height: 900 },
} as const;
export type SizeName = keyof typeof SIZES;

export const THEMES = [
  'light',
  'dark',
  'paper',
  'terminal',
  'gradient',
  'minimal',
] as const;
export type Theme = (typeof THEMES)[number];

// Text steps down to 28 px before anything moves to another slide.
export const TEXT_SIZES = [40, 36, 32, 28];
// A wide card is shown smaller in a feed, so its text is larger.
export const WIDE_TEXT_SIZES = [48, 42, 36, 32, 28];
export const GAP = 24;

const EDGE = 56;
const FOOT = 56;
const CODE_SIZE = 24;

export function roomFor(size: SizeName) {
  const { width, height } = SIZES[size];
  const inner = width - EDGE * 4;
  return {
    width: inner,
    // Room for the foot line is always kept: it holds the slide number and the mark.
    height: height - EDGE * 4 - FOOT,
    // A code letter is about six tenths of its size wide; the block has its own padding.
    charsPerLine: Math.floor((inner - 48) / (CODE_SIZE * 0.61)),
  };
}
