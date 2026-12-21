const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAGMENT = `precision mediump float;uniform vec2 r,m;uniform float t,dk;
float n(vec2 p){return sin(p.x*1.3+t*.21)*sin(p.y*1.7-t*.17)+sin((p.x+p.y)*.9+t*.11);}
void main(){vec2 u=gl_FragCoord.xy/r;vec2 p=(u-.5)*vec2(r.x/r.y,1.)*3.;p+=(m-.5)*.5;
float w=n(p+n(p*1.4)*.8);float ray=pow(.5+.5*sin((p.x*1.9-p.y*1.1)+w*2.2+t*.12),7.);
vec3 a=vec3(.36,.42,1.),b=vec3(1.,.62,.77),c=vec3(1.,.79,.47),d=vec3(.44,.89,.84);
vec3 col=mix(a,b,smoothstep(-1.4,1.4,w));col=mix(col,c,smoothstep(.2,1.8,n(p*.7+3.)));col=mix(col,d,smoothstep(.6,1.9,n(p*.55-2.)));
float al=ray*.55+smoothstep(-.2,2.,w)*.2;gl_FragColor=vec4(col,al*smoothstep(0.,.55,u.y)*(dk>.5?.5:.8));}`;

export const drawnInSoftware = (renderer: string): boolean =>
  /swiftshader|llvmpipe|softpipe|basic render|software/i.test(renderer);

/** Some browsers give only a general name unless asked for the real one. */
function rendererOf(gl: WebGLRenderingContext): string {
  const name = String(gl.getParameter(gl.RENDERER));
  if (name !== 'WebKit WebGL') return name;
  const real = gl.getExtension('WEBGL_debug_renderer_info');
  return real ? String(gl.getParameter(real.UNMASKED_RENDERER_WEBGL)) : name;
}

/**
 * Soft spectral light, like sun through glass. Without WebGL the canvas keeps the
 * gradient its style gives it. Returns the way to stop it.
 */
export function drawLight(canvas: HTMLCanvasElement, still: boolean): () => void {
  // Drawn in software it would slow the whole page, so then the gradient is enough.
  const gl = canvas.getContext('webgl', {
    antialias: false,
    premultipliedAlpha: false,
    failIfMajorPerformanceCaveat: true,
  });
  // Not every browser counts a software renderer as that caveat, so ask its name too.
  if (!gl || drawnInSoftware(rendererOf(gl))) return () => {};
  const program = gl.createProgram();
  if (!program) return () => {};
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return () => {};
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return () => {};
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL, not a React hook.
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const place = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(place);
  gl.vertexAttribPointer(place, 2, gl.FLOAT, false, 0, 0);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const size = uniform('r');
  const pointer = uniform('m');
  const time = uniform('t');
  const dark = uniform('dk');
  canvas.classList.add('lit');

  const at = { x: 0.5, y: 0.5 };
  const to = { x: 0.5, y: 0.5 };
  const move = (event: globalThis.PointerEvent) => {
    to.x = event.clientX / innerWidth;
    to.y = 1 - event.clientY / innerHeight;
  };
  let seen = true;
  let frame = 0;
  let drawn = 0;
  const draw = (now: number) => {
    frame = 0;
    if (!seen || !canvas.offsetWidth) return;
    // The light moves slowly: thirty pictures a second are as good as sixty.
    if (now - drawn < 30) {
      frame = requestAnimationFrame(draw);
      return;
    }
    drawn = now;
    // Drawn small and stretched: the light is soft, so nothing is lost.
    const width = Math.round(canvas.offsetWidth * 0.45);
    const height = Math.round(canvas.offsetHeight * 0.45);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    at.x += (to.x - at.x) * 0.03;
    at.y += (to.y - at.y) * 0.03;
    gl.uniform2f(size, width, height);
    gl.uniform2f(pointer, at.x, at.y);
    gl.uniform1f(time, still ? 8 : now / 1000);
    gl.uniform1f(dark, document.documentElement.dataset.theme === 'dark' ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!still) frame = requestAnimationFrame(draw);
  };
  const watch = new IntersectionObserver((entries) => {
    seen = entries.some((entry) => entry.isIntersecting);
    if (seen) frame ||= requestAnimationFrame(draw);
  });
  watch.observe(canvas);
  const theme = new MutationObserver(() => {
    frame ||= requestAnimationFrame(draw);
  });
  theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  addEventListener('pointermove', move, { passive: true });
  return () => {
    removeEventListener('pointermove', move);
    watch.disconnect();
    theme.disconnect();
    cancelAnimationFrame(frame);
  };
}
