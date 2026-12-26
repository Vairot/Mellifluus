// Scroll motion: section reveals and the "Lichtlinie", a glowing line like the
// LED strip on the café wall that is drawn down the page as the visitor scrolls.
// Without the script everything is simply visible; with "reduce motion" the line
// is shown complete and nothing moves.

const DARK_SECTIONS = '.hero, .gallery-section';
const CORE_ON_DARK = '#fff1c9';
const CORE_ON_LIGHT = '#b9842a';

// Smooth curve through the points (Catmull-Rom converted to cubic Béziers)
export const smoothPath = (pts) => {
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
};

// A gently wavy vertical run, so the line feels hand-laid like the one on the wall
const wavyRun = (x, y0, y1, amp, pts) => {
  const steps = Math.floor((y1 - y0) / 280);
  for (let i = 1; i <= steps; i++) {
    pts.push([x + (i % 2 ? amp : -amp), y0 + ((y1 - y0) * i) / (steps + 1)]);
  }
};

const initReveals = () => {
  const targets = document.querySelectorAll(
    'main .section-head, .menu-panels, .special-panel, .location-info, .location-map, .reservation-card, .gallery-item'
  );
  targets.forEach((el) => { if (!el.classList.contains('gallery-item')) el.classList.add('reveal'); });
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      io.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -10% 0px' });
  targets.forEach((el) => io.observe(el));
};

const initLightLine = (reduceMotion) => {
  const svg = document.getElementById('lightLine');
  if (!svg) return;
  const main = svg.parentElement;
  const paths = svg.querySelectorAll('path');
  const core = svg.querySelector('.light-line-core');
  const spark = svg.querySelector('.light-line-spark');
  const tint = svg.querySelector('linearGradient');

  let total = 0;
  let samples = []; // points along the path, so the spark needs no DOM call per frame
  let maxY = []; // running maximum of y along the path, for "how far to draw" lookups
  let current = 0;
  let target = 0;
  let raf = 0;

  const layout = () => {
    const W = main.clientWidth;
    const H = main.scrollHeight;
    const mainTop = main.getBoundingClientRect().top + window.scrollY;
    const topOf = (el) => el.getBoundingClientRect().top + window.scrollY - mainTop;
    const sections = [...main.querySelectorAll(':scope > section:not([hidden])')];
    const hero = sections[0];
    const container = sections[1] && sections[1].querySelector('.container');
    if (!hero || !container) return;

    const phone = W < 640;
    const edge = Math.max(8, container.getBoundingClientRect().left - 28);
    const L = edge;
    const R = W - edge;
    const amp = phone ? 2 : 7;
    const hH = hero.offsetHeight;

    // Hero: enters from the left like the ceiling strip, rises, then runs down the right
    const pts = [[-30, hH * 0.22], [W * 0.3, hH * 0.11], [W * 0.68, hH * 0.13], [R, hH * 0.3]];
    let side = R;
    let y = hH * 0.3;

    for (let i = 1; i < sections.length; i++) {
      const prev = sections[i - 1];
      const sec = sections[i];
      const b = topOf(sec);
      // Cross to the other side inside the empty padding between two sections
      const y0 = b - Math.min(90, 0.7 * (parseFloat(getComputedStyle(prev).paddingBottom) || 0));
      const y1 = b + Math.min(90, 0.7 * (parseFloat(getComputedStyle(sec).paddingTop) || 0));
      wavyRun(side, y, y0, amp, pts);
      const other = side === R ? L : R;
      pts.push([side, y0], [(side + other) / 2, (y0 + y1) / 2], [other, y1]);
      side = other;
      y = y1;
    }

    // End: plug into the reservation card
    const card = main.querySelector('.reservation-card');
    if (card) {
      const cTop = topOf(card);
      const rect = card.getBoundingClientRect();
      const endY = cTop + Math.min(140, rect.height * 0.25);
      wavyRun(side, y, endY - 40, amp, pts);
      const inward = side === R ? rect.right - 24 : rect.left + 24;
      pts.push([side, endY - 40], [inward, endY + 10]);
    }

    // Reads above, writes from here on (keeps layout to one pass)
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.height = `${H}px`;
    tint.setAttribute('y2', H);
    const d = smoothPath(pts);
    paths.forEach((p) => p.setAttribute('d', d));
    total = core.getTotalLength();
    paths.forEach((p) => { p.style.strokeDasharray = `${total} ${total}`; });

    const N = 400;
    maxY = new Array(N + 1);
    samples = new Array(N + 1);
    let m = -Infinity;
    for (let i = 0; i <= N; i++) {
      samples[i] = core.getPointAtLength((total * i) / N);
      m = Math.max(m, samples[i].y);
      maxY[i] = m;
    }

    // Light cream core on dark sections, deeper gold on cream ones
    tint.replaceChildren();
    const addStop = (offset, color) => {
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
      s.setAttribute('offset', Math.min(1, Math.max(0, offset)));
      s.setAttribute('stop-color', color);
      tint.appendChild(s);
    };
    sections.forEach((sec) => {
      const color = sec.matches(DARK_SECTIONS) ? CORE_ON_DARK : CORE_ON_LIGHT;
      addStop(topOf(sec) / H, color);
      addStop((topOf(sec) + sec.offsetHeight) / H, color);
    });

    if (reduceMotion) current = total;
    update();
  };

  // Length of path whose highest point is still above the given y
  const lengthAtY = (yy) => {
    let lo = 0;
    let hi = maxY.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (maxY[mid] < yy) lo = mid + 1; else hi = mid;
    }
    return (total * lo) / (maxY.length - 1);
  };

  const render = () => {
    const offset = Math.max(0, total - current);
    paths.forEach((p) => { p.style.strokeDashoffset = offset; });
    if (!reduceMotion && current > 1 && current < total - 1) {
      const pt = samples[Math.round((current / total) * (samples.length - 1))];
      spark.setAttribute('cx', pt.x);
      spark.setAttribute('cy', pt.y);
      svg.classList.add('is-drawing');
    } else {
      svg.classList.remove('is-drawing');
    }
  };

  const tick = () => {
    current += (target - current) * 0.12;
    if (Math.abs(target - current) < 0.5) current = target;
    render();
    raf = current === target ? 0 : requestAnimationFrame(tick);
  };

  const update = () => {
    if (!total) return;
    if (reduceMotion) { current = total; render(); return; }
    const mainTop = main.getBoundingClientRect().top;
    target = lengthAtY(window.innerHeight * 0.78 - mainTop);
    if (!raf) raf = requestAnimationFrame(tick);
  };

  let layoutQueued = false;
  const queueLayout = () => {
    if (layoutQueued) return;
    layoutQueued = true;
    requestAnimationFrame(() => { layoutQueued = false; layout(); });
  };

  new ResizeObserver(queueLayout).observe(main);
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', queueLayout);
  queueLayout();
};

export const initMotion = () => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!('IntersectionObserver' in window)) return;
  if (!reduceMotion) {
    document.documentElement.classList.add('js-motion');
    initReveals();
  }
  initLightLine(reduceMotion);
};
