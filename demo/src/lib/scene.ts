// Runs one fragment shader behind a section: the mechanics only, the look is the shader you pass in.
// Markup: a sticky or relative section holding <div aria-hidden="true"><canvas hidden></canvas></div> and
// <button type="button" aria-pressed="false" aria-label="Bewegung anhalten" hidden></button>. Give the div a CSS
// background: it is what shows without JavaScript or WebGL.
// The shader gets: uniform vec2 r (canvas pixels), uniform float t (seconds), uniform vec4 d[6]
// (touches: xy in canvas pixels from bottom left, z = start time, w = strength, 0 = none),
// uniform float u (what mood() returns, for example how far a story has been scrolled).
export function scene(o: {
  canvas: HTMLCanvasElement;
  hero: HTMLElement;
  fragment: string;
  button?: HTMLButtonElement | null;
  /** Later see-through sections that show the same canvas again. Needs a sticky hero. */
  again?: (HTMLElement | null)[];
  mood?: () => number;
  /** A photo or video the shader paints, so that ripples can bend it. Its CSS box places it (object-fit: cover and
      object-position). The shader gets sampler2D pic, vec4 pm (image coords = pm.xy + topLeftUv * pm.zw), vec4 bm
      (the same for the box), float soft (soft left edge) and float ready. The hero gets the class "painted" once
      it is drawn: hide the element then. */
  picture?: HTMLImageElement | HTMLVideoElement | null;
}) {
  const { canvas, hero, button, again = [], mood, picture } = o;
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, powerPreference: "low-power" });
  if (!gl) return;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"], [gl.FRAGMENT_SHADER, o.fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(`scene: ${gl.getShaderInfoLog(shader)}`); // so the check sees it
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const size = gl.getUniformLocation(program, "r");
  const clock = gl.getUniformLocation(program, "t");
  const drops = gl.getUniformLocation(program, "d[0]");
  const feeling = gl.getUniformLocation(program, "u");
  const touches = new Float32Array(24);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let frameId = 0, last = 0, time = 4, next = 0, slot = 0, paused = false, touched = 0;
  const SCALE = 0.6; // soft light needs no retina pixels

  const drop = (x: number, y: number, strength: number) => {
    touches.set([x, y, time, strength], (slot++ % 6) * 4);
  };
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const [pm, bm, soft, ready] = ["pm", "bm", "soft", "ready"].map(uniform);
  let uploaded = false;
  if (picture) {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }
  const paint = () => {
    if (!picture) return;
    const video = picture instanceof HTMLVideoElement;
    const width = video ? picture.videoWidth : picture.naturalWidth, height = video ? picture.videoHeight : picture.naturalHeight;
    if (!width) return;
    if (video ? picture.readyState >= 2 : !uploaded) {
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture);
        uploaded = true;
        hero.classList.add("painted");
      } catch { return; } // a page that may not read its own picture keeps the element on screen
    }
    if (!uploaded) return;
    const c = canvas.getBoundingClientRect(), box = picture.getBoundingClientRect();
    const scale = Math.max(box.width / width, box.height / height), w = width * scale, h = height * scale;
    const [x, y] = getComputedStyle(picture).objectPosition.split(" ").map((v) => parseFloat(v) / 100);
    gl.uniform4f(pm, (c.left - box.left - (box.width - w) * x) / w, (c.top - box.top - (box.height - h) * y) / h, c.width / w, c.height / h);
    gl.uniform4f(bm, (c.left - box.left) / box.width, (c.top - box.top) / box.height, c.width / box.width, c.height / box.height);
    gl.uniform1f(soft, box.left > c.left + 1 ? 0.34 : 0.0001);
    gl.uniform1f(ready, 1);
  };
  const draw = () => {
    const w = Math.max(1, Math.round(canvas.clientWidth * SCALE)), h = Math.max(1, Math.round(canvas.clientHeight * SCALE));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    gl.uniform2f(size, w, h);
    gl.uniform1f(clock, time);
    gl.uniform4fv(drops, touches);
    gl.uniform1f(feeling, mood?.() ?? 0);
    paint();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const frame = (now: number) => {
    frameId = requestAnimationFrame(frame);
    if (now - last < 32) return; // about 30 frames a second
    time += last ? Math.min(now - last, 100) / 1000 : 0;
    last = now;
    // now and then a touch of its own, so the scene lives before anybody touches it
    if (time > next) { drop(canvas.width * (0.15 + 0.7 * Math.random()), canvas.height * (0.45 + 0.4 * Math.random()), 0.6); next = time + 3.5 + Math.random() * 3; }
    draw();
  };
  const scrolledPast = () => scrollY >= hero.offsetHeight;
  const covered = () => {
    hero.classList.toggle("gone", scrolledPast()); // hide the hero's text behind see-through sections
    if (!scrolledPast()) return false;
    if (getComputedStyle(hero).position !== "sticky") return true;
    return !again.some((e) => { const box = e?.getBoundingClientRect(); return box && box.bottom > 0 && box.top < innerHeight; });
  };
  const update = () => {
    cancelAnimationFrame(frameId);
    frameId = last = 0;
    if (button) button.hidden = still.matches;
    if (document.hidden || covered() || gl.isContextLost()) return;
    draw();
    if (!still.matches && !paused) frameId = requestAnimationFrame(frame);
  };
  const touch = (e: PointerEvent) => {
    if (paused || still.matches || e.timeStamp - touched < 120) return;
    touched = e.timeStamp;
    const box = canvas.getBoundingClientRect();
    drop((e.clientX - box.left) * SCALE, (box.bottom - e.clientY) * SCALE, 1);
  };
  hero.addEventListener("pointerdown", touch);
  hero.addEventListener("pointermove", touch);
  button?.addEventListener("click", () => {
    paused = !paused;
    button.setAttribute("aria-pressed", String(paused));
    button.setAttribute("aria-label", paused ? "Bewegung starten" : "Bewegung anhalten");
    update();
  });
  let wasCovered = covered();
  addEventListener("scroll", () => { if (covered() !== wasCovered) { wasCovered = !wasCovered; update(); } }, { passive: true });
  document.addEventListener("visibilitychange", update);
  still.addEventListener("change", update);
  addEventListener("resize", update);
  canvas.addEventListener("webglcontextlost", update); // shortcut: the CSS background stays until the next page load
  picture?.addEventListener(picture instanceof HTMLVideoElement ? "loadeddata" : "load", update);
  canvas.hidden = false;
  update();
}
