/**
 * Dots travelling to the outside world, which come to a stop when the switch is off.
 * Draws only while it can be seen. Returns the way to stop it.
 */
export function drawStars(
  canvas: HTMLCanvasElement,
  online: () => boolean,
  still: boolean,
): () => void {
  const paint = canvas.getContext('2d');
  if (!paint) return () => {};
  const dots = Array.from({ length: 80 }, (_, k) => ({
    x: Math.random(),
    y: Math.random(),
    pace: 0.0004 + Math.random() * 0.0012,
    size: 0.6 + Math.random() * 1.4,
    gold: k % 6 === 0,
  }));
  let speed = 1;
  let seen = false;
  let frame = 0;
  const draw = () => {
    frame = 0;
    if (!seen) return;
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    speed += ((online() ? 1 : 0) - speed) * 0.05;
    for (const dot of dots) {
      dot.x = (dot.x + dot.pace * speed) % 1;
      const x = dot.x * canvas.width;
      const y = dot.y * canvas.height;
      paint.fillStyle = `rgba(${dot.gold ? '230,194,122' : '140,155,255'},${0.15 + speed * 0.4})`;
      paint.beginPath();
      paint.arc(x, y, dot.size, 0, 7);
      paint.fill();
      if (speed > 0.1) paint.fillRect(x - 26 * speed, y - 0.4, 26 * speed, 0.8);
    }
    if (!still) frame = requestAnimationFrame(draw);
  };
  const watch = new IntersectionObserver((entries) => {
    seen = entries.some((entry) => entry.isIntersecting);
    if (seen) frame ||= requestAnimationFrame(draw);
  });
  watch.observe(canvas);
  return () => {
    watch.disconnect();
    cancelAnimationFrame(frame);
  };
}
