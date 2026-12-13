/** Puts parts on slides in order. A part taller than a slide gets one to itself. */
export function pack(heights: number[], available: number, gap: number): number[][] {
  const slides: number[][] = [];
  let used = 0;
  heights.forEach((height, i) => {
    const slide = slides.at(-1);
    if (slide && used + gap + height <= available) {
      slide.push(i);
      used += gap + height;
    } else {
      slides.push([i]);
      used = height;
    }
  });
  return slides;
}
