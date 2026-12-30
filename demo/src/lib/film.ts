/** Scroll film: the frames of one video follow the scroll position. Make the frames with `npm run film`.
 *  Markup: <section data-film="/film/film" data-frames="96" style="height:400svh">
 *            <div style="position:sticky;top:0;height:100svh">
 *              <div style="position:relative;height:100%"><img src="/film/film-s/000.webp" width="720" height="1280" alt="…">
 *                <canvas role="img" aria-label="…" style="position:absolute;inset:0;width:100%;height:100%"></canvas></div>
 *              …captions, each with data-words…
 *            </div>
 *          </section>
 *  The first child of the section is the sticky stage. The <img> is the picture without JavaScript or motion; its width
 *  and height give the frame's shape. The canvas is covered by the frame; data-focus="0.5 0.4" says which point stays visible.
 *  The section gets --p (0 to 1) and data-step (from data-steps="0,.3,.7") for the captions.
 *  The shown position eases towards the scroll position and neighbouring frames are cross-faded.
 *  Living loop (optional): data-loop="80" plus <button type="button" data-pause hidden></button>. A visitor who rests from
 *  that frame on sees the last frames go back and forth. No button, no loop. Its words: data-stop="…" data-go="…".
 *  Large text: if one of the [data-words] does not fit the screen, the section gets data-stack and base.css
 *  stacks the still picture and the words. data-room="0.9" is the share of the screen height words may take. */
export function film(section: HTMLElement) {
  const stage = section.firstElementChild as HTMLElement | null;
  const words = [...section.querySelectorAll<HTMLElement>("[data-words]")];
  // Measured as the page lays them out over the film, so the stacked layout is taken away first.
  const fit = () => {
    delete section.dataset.stack;
    const room = innerHeight * Number(section.dataset.room ?? 0.66);
    if (words.some((e) => e.offsetHeight > room || e.scrollWidth > e.clientWidth + 1)) section.dataset.stack = "";
  };
  const canvas = section.querySelector("canvas");
  const ctx = canvas?.getContext("2d");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  if (!stage) return;
  fit();
  addEventListener("resize", fit);
  document.fonts.ready.then(fit);
  const watchWords = new ResizeObserver(fit);
  words.forEach((e) => watchWords.observe(e));
  if (!canvas || !ctx || calm.matches) return;

  const pause = section.querySelector<HTMLButtonElement>("[data-pause]");
  const count = Number(section.dataset.frames ?? 96), end = count - 1;
  const loopFrom = pause ? Number(section.dataset.loop ?? end) : end;
  const steps = (section.dataset.steps ?? "0").split(",").map(Number);

  // Which folder: by the pixels the frame really covers, not by the width of the screen. `-s` is 720 px on the short side.
  const still = section.querySelector("img");
  const shape = Number(still?.getAttribute("width") || 16) / Number(still?.getAttribute("height") || 9);
  const box = canvas.getBoundingClientRect();
  const across = Math.max(box.height, box.width / shape) * Math.min(1, shape);
  const save = !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  const base = `${section.dataset.film}${!save && across * Math.min(devicePixelRatio || 1, 2) > 880 ? "" : "-s"}`;

  const frames: { img: HTMLImageElement; ok: boolean; done: Promise<void> }[] = [];
  let shown = 0, target = 0, drawn = "", raf = 0, last = 0, rest = 0, scrolled = false;
  let inView = true, stopped = false, phase: number | null = null, started = false;

  const load = (i: number) => (frames[i] ??= (() => {
    const img = new Image();
    const frame = { img, ok: false, done: Promise.resolve() };
    frame.done = new Promise<void>((done) => {
      img.onload = () => img.decode().catch(() => {}).then(() => {
        frame.ok = true;
        done();
        if (Math.abs(i - shown) <= 4) { drawn = ""; draw(); }
      });
      img.onerror = () => done();
    });
    img.src = `${base}/${String(i).padStart(3, "0")}.webp`;
    return frame;
  })()).done;
  const nearest = (i: number) => {
    for (let d = 0; d < count; d++) {
      if (frames[i - d]?.ok) return i - d;
      if (frames[i + d]?.ok) return i + d;
    }
    return -1;
  };
  /** The frame at the shown position, and the next one faded in over it. */
  function draw() {
    if (!canvas!.width || !canvas!.height) return;
    let a = Math.floor(shown), b = Math.min(end, a + 1), t = shown - a;
    if (!frames[a]?.ok || !frames[b]?.ok || t < 0.01 || t > 0.99) {
      a = b = nearest(Math.round(shown));
      t = 0;
    }
    const key = `${a}+${t.toFixed(2)}`;
    if (a < 0 || key === drawn) return;
    drawn = key;
    const [fx, fy] = (canvas!.dataset.focus ?? "0.5 0.5").split(" ").map(Number);
    for (const [i, alpha] of t ? [[a, 1], [b, t]] : [[a, 1]]) {
      const { img } = frames[i];
      const scale = Math.max(canvas!.width / img.naturalWidth, canvas!.height / img.naturalHeight);
      const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
      ctx!.globalAlpha = alpha;
      ctx!.drawImage(img, (canvas!.width - w) * fx, (canvas!.height - h) * fy, w, h);
    }
    ctx!.globalAlpha = 1;
  }

  // ---------- motion ----------
  const run = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };
  function tick(now: number) {
    raf = 0;
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    if (phase !== null) { // the living loop: one way and back, soft at both turns
      // there and back at the speed of a 24 fps video
      phase += (dt / ((end - loopFrom) * 2 * 1000 / 24)) * 2 * Math.PI;
      const half = (end - loopFrom) / 2;
      shown = target = loopFrom + half + half * Math.cos(phase);
    } else {
      shown += (target - shown) * (1 - Math.exp(-dt / 90));
      if (Math.abs(target - shown) < 0.03) shown = target;
    }
    draw();
    if (phase !== null || shown !== target) raf = requestAnimationFrame(tick);
  }
  const atEnd = () => loopFrom < end && scrolled && target >= loopFrom && inView && !("stack" in section.dataset);
  function button() {
    if (!pause) return;
    pause.hidden = !atEnd();
    pause.textContent = stopped ? pause.dataset.go ?? "Bewegung starten" : pause.dataset.stop ?? "Bewegung anhalten";
  }
  function live() {
    button();
    if (phase !== null || stopped || document.hidden || calm.matches || !atEnd()) return;
    loadAll();
    for (let i = Math.floor(loopFrom); i <= end; i++) if (!frames[i]?.ok) { rest = window.setTimeout(live, 400); return; }
    const half = (end - loopFrom) / 2;
    phase = Math.acos(Math.min(1, Math.max(-1, (shown - loopFrom - half) / half))); // starts where the picture is
    section.dataset.living = "";
    run();
  }
  function halt() {
    clearTimeout(rest);
    phase = null;
    delete section.dataset.living;
  }
  /** Scrolling has stopped: come to rest on a whole frame (no double image), then start the loop. */
  function settle() {
    target = Math.round(target);
    run();
    rest = window.setTimeout(live, 900);
  }
  function move(jump = false) {
    const box = section.getBoundingClientRect();
    const from = parseFloat(getComputedStyle(stage!).top) || 0;
    const p = Math.min(1, Math.max(0, (from - box.top) / (box.height - stage!.offsetHeight || 1)));
    section.style.setProperty("--p", p.toFixed(3));
    section.dataset.step = String(steps.reduce((now, at, i) => (p >= at ? i : now), 0));
    halt();
    scrolled ||= scrollY > 0;
    target = p * end;
    if (jump) shown = target;
    button();
    run();
    rest = window.setTimeout(settle, 160);
  }
  function size() {
    const box = canvas!.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(box.width * k), h = Math.round(box.height * k);
    if (w === canvas!.width && h === canvas!.height) return;
    canvas!.width = w;
    canvas!.height = h;
    drawn = "";
    draw();
  }
  async function loadAll() {
    if (started || "stack" in section.dataset) return;
    started = true;
    for (const skip of [8, 4, 2, 1]) await batch(skip); // coarse first, so that a fast scroll already has something close
  }
  async function batch(skip: number) {
    const todo = Array.from({ length: count }, (_, i) => i).filter((i) => (i % skip === 0 || i === end) && !frames[i]);
    for (let n = 0; n < todo.length; n += 6) await Promise.all(todo.slice(n, n + 6).map(load));
  }

  let queued = false;
  addEventListener("scroll", () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; move(); });
  }, { passive: true });
  new ResizeObserver(() => { size(); move(); }).observe(canvas); // also when fonts or captions change the box
  new IntersectionObserver(([e]) => {
    inView = e.isIntersecting;
    halt();
    button();
    if (inView) rest = window.setTimeout(settle, 160);
  }, { threshold: 0.15 }).observe(canvas);
  document.addEventListener("visibilitychange", () => {
    halt();
    if (!document.hidden) rest = window.setTimeout(settle, 160);
  });
  calm.addEventListener("change", () => { halt(); if (!calm.matches) settle(); });
  pause?.addEventListener("click", () => {
    stopped = !stopped;
    halt();
    if (stopped) button(); else live();
  });
  // The <img> is the first picture. A few frames once the page is there, the rest when the visitor moves.
  if (scrollY > 0) loadAll();
  else {
    for (const type of ["scroll", "pointerdown", "keydown", "wheel", "touchstart"]) addEventListener(type, loadAll, { once: true, passive: true });
    const first = () => { if (!started && !("stack" in section.dataset)) { load(0); batch(16); } };
    if (document.readyState === "complete") first(); else addEventListener("load", first, { once: true });
  }
  size();
  scrolled = scrollY > 0;
  move(true);
}
