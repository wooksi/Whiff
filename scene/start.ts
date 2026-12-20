// The scene: the background and its glass on one canvas, started once the page has painted (cut down from asteria.cat's
// scene.ts). One requestAnimationFrame loop, running while the pattern moves, the glass arrives or a piece was nudged, and
// stopped while the tab is hidden.
import { collect, reveal, setWaker } from './glass';
import { createRenderer, type Figure, type Renderer } from './renderer';

const FONT = '"JetBrains Mono", ui-monospace, monospace';
/** the page's even dim over the pattern: the site's inner pages use .88, but the glyphs are finer than its plus marks */
const DIM = 0.72;
/** how long the page takes to arrive (the pattern, the glass and the text, together), ms */
const ARRIVE_MS = 700;
/** whiff: the wave on its own is slow, so it's drawn about 30 times a second; a start page stays open beside games */
const CALM_MS = 30;

export function start(host: HTMLElement, figure?: Figure): () => void {
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let r: Renderer | null = null;
  let raf = 0;
  let stopped = false;
  let lost = false;
  let gaveUp = false;
  let giveUp = 0;
  let dirty = true;
  let first = -1;
  let awakeUntil = 0;
  let arrived = false;
  let drawn = 0;

  const frame = (ts: number) => {
    raf = 0;
    if (!r || stopped || lost || document.hidden) return;
    if (arrived && !dirty && ts >= awakeUntil && ts - drawn < CALM_MS) {
      raf = requestAnimationFrame(frame);
      return;
    }
    drawn = ts;
    if (dirty) {
      r.resize(innerWidth, innerHeight);
      dirty = false;
    }
    if (first < 0) first = ts;
    const x = calm ? 1 : Math.min(1, (ts - first) / ARRIVE_MS);
    const m = x * x * (3 - 2 * x);
    r.render(ts, collect(m, 0, DIM, innerWidth, innerHeight));
    root.style.setProperty('--a', reveal(m).toFixed(3)); // the text arrives with its glass
    root.classList.add('scene', 'glass');
    if (m >= 1) {
      arrived = true;
      root.classList.add('shown');
    }
    if (r.moving() || m < 1 || ts < awakeUntil) raf = requestAnimationFrame(frame);
  };
  const wake = () => {
    if (!raf && r && !stopped && !lost && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const halt = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  // without a working context: the page at once, in its CSS stand-in, for good
  const plain = () => {
    gaveUp = true;
    halt();
    r?.destroy();
    r = null;
    root.classList.remove('scene', 'glass');
    root.classList.add('noglass', 'shown');
  };

  const watch = (canvas: HTMLCanvasElement) => {
    canvas.addEventListener('webglcontextlost', (e) => {
      if (gaveUp) return;
      e.preventDefault(); // or the browser never gives it back
      lost = true;
      halt();
      root.classList.remove('glass');
      root.classList.add('noglass', 'shown'); // the stand-in until it comes back, and the text all there
      window.clearTimeout(giveUp);
      giveUp = window.setTimeout(plain, 3000);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (gaveUp || stopped) return;
      const time = r?.time ?? 0;
      r = createRenderer(host, { calm, font: FONT, figure }, canvas);
      if (!r) return plain();
      r.time = time;
      lost = false;
      window.clearTimeout(giveUp);
      root.classList.remove('noglass');
      dirty = true;
      wake();
    });
  };

  const onVisibility = () => {
    if (document.hidden) halt();
    else wake();
  };
  // keep drawing every frame for a moment
  const nudged = () => {
    awakeUntil = performance.now() + 600;
    wake();
  };
  const onResize = () => {
    dirty = true;
    wake();
  };

  (async () => {
    await document.fonts.load(`400 110px ${FONT}`).catch(() => null);
    if (stopped) return;
    try {
      r = createRenderer(host, { calm, font: FONT, figure });
    } catch {
      r = null;
    }
    if (!r) return plain();
    watch(r.canvas);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', nudged, { passive: true }); // the pieces scroll with the page; the canvas doesn't
    setWaker(nudged);
    wake();
  })();

  return () => {
    stopped = true;
    halt();
    window.clearTimeout(giveUp);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('scroll', nudged);
    setWaker(null);
    r?.destroy();
    r = null;
    root.classList.remove('scene', 'glass');
  };
}
