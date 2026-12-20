// The pieces of glass (the bar, a post's sheet and its table of contents): each frame, where they are and how they look,
// for the background's last pass to draw (S:1326-1355, S:1508-1530).

export const GK = {
  bevel: 14, // width of the bar's rounded edge, px (each piece may give its own)
  lbevel: 10, // and of a lens's
  thick: 38, // how thick the glass is, px: how far a bent ray travels sideways before it reaches the page
  pow: 2.1, // the shape of the edge: 2 = a quarter circle, more = flatter on top and steeper at the rim
  lstr: 0.85, // a lens is a lower dome than its piece: its slopes are this much of the piece's
  lzoom: 0.88, // a lens shows the page at 1 / this
  veil: 0.42, // how much of the page's dim layer the glass keeps (1 = as dim as beside it, 0 = the bare pattern)
  tint: 0.015, // the glass's own colour (ice), even over the whole piece
  ltint: 0.04, // a lens adds this much
  rim: 0.5, // the rim's strength where it faces the light
  lrim: 0.6, // a lens's rim, as a part of that
  base: 0.14, // the rim where it faces neither towards the light nor away (as a part of its strength)
  back: 0.36, // ... and where it faces straight away from it
  disp: 0.03, // how far red and blue part (the index is 1.5 -/+ this)
  sdim: 0.74, // the post's sheet: how much of what is behind it the smoke takes
  tdim: 0.5, // the table of contents
};

export interface Piece {
  el: HTMLElement;
  lens?: HTMLElement;
  rad: number;
  bevel?: number;
  thick?: number;
  dim?: 'sdim' | 'tdim';
  rim?: number;
  /** drawing order, back to front (the bar is in front of a post's pieces) */
  z?: number;
  /** how much of it is there (0..1), given how far the intro is */
  alpha(m: number): number;
}

type V4 = [number, number, number, number];
export interface PieceUniforms { box: V4; rect: V4; lens: V4; R: V4; A: V4; B: V4; C: V4 }
export interface GlassFrame {
  m: number;
  hk: number;
  narrow: 0 | 1;
  shade2: number;
  light: V4;
  lstr: number;
  pieces: PieceUniforms[];
}

const pieces: Piece[] = [];

/** Adds a piece, in front of those with the same or a lower z; returns its removal. */
export function addPiece(p: Piece): () => void {
  const i = pieces.findIndex((q) => (q.z ?? 0) > (p.z ?? 0));
  pieces.splice(i < 0 ? pieces.length : i, 0, p);
  return () => { const i = pieces.indexOf(p); if (i >= 0) pieces.splice(i, 1); };
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** whiff: where an element is on the canvas, wherever the browser has put the canvas. */
export function within(el: HTMLElement, on: DOMRect): DOMRect {
  const r = el.getBoundingClientRect();
  return new DOMRect(r.left - on.left, r.top - on.top, r.width, r.height);
}

/** This frame's glass: m = how far the intro is, hk = how much Home is open, shade2 = the inner pages' dim layer, on = the
 * canvas's own box: every piece is measured from its corner. */
export function collect(m: number, hk: number, shade2: number, on: DOMRect): GlassFrame {
  const vw = on.width, vh = on.height;
  const out: GlassFrame = { m, hk, narrow: vw < 900 ? 1 : 0, shade2, light: [-0.3 * vw, -0.6 * vh, GK.base, GK.back], lstr: GK.lstr, pieces: [] };
  for (const P of pieces) {
    const a = clamp(P.alpha(m), 0, 1);
    if (a < 0.004 || !P.el.isConnected) continue;
    const r = within(P.el, on);
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
    // a lens shows only once something has placed it (its own opacity is set then)
    const lo = P.lens?.style.opacity;
    const l = P.lens && lo !== '0' && lo !== '' ? within(P.lens, on) : null;
    out.pieces.push({
      box: [r.left, r.top, r.right, r.bottom],
      rect: [r.left, r.top, r.width, r.height],
      lens: [l ? l.left : 0, l ? l.top : 0, l ? l.width : 0, l ? l.height : 1],
      R: [Math.min(P.rad, r.height / 2, r.width / 2), l ? Math.min(l.height, l.width) / 2 : 1, a, m],
      A: [P.bevel || GK.bevel, GK.lbevel, P.thick || GK.thick, GK.pow],
      B: [GK.lzoom, GK.veil, GK.disp, P.dim ? GK[P.dim] : 0],
      C: [GK.tint, GK.ltint, GK.rim * (P.rim || 1), GK.lrim],
    });
  }
  return out;
}

/** How much of the page's text and of its glass is there, given how far the arrival is (0..1): one reveal, so the
 * pieces' alpha and the content's opacity both come from here. */
export function reveal(m: number): number {
  return clamp(m, 0, 1);
}

let waker: (() => void) | null = null;

/** The scene's way to be woken when a piece moves while nothing else is (a still pattern, a sliding lens). */
export function setWaker(fn: (() => void) | null): void {
  waker = fn;
}

/** Something under the glass moved: keep drawing for a moment. */
export function nudge(): void {
  waker?.();
}
