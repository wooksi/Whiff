/*! Adapted from React Bits PatternWaves (github.com/DavidHDev/react-bits @106f45b), (c) David Haz, MIT + Commons Clause */
// The page's background and its glass, in one WebGL2 context (the asteria.cat renderer): React Bits' PatternWaves with
// its "terminal" preset in the site's colours, taken from the component's source and run without React. It owns no loop:
// the scene calls render() once a frame. Per frame: the field pass (one texel per mark), the marks into a texture, that
// texture's mipmaps (the glass's edge mirrors a soft copy), then the page itself (the pattern under its dim layer) and the
// pieces of glass over it, each in its own scissor box.
import { Mesh, Program, Renderer as OglRenderer, RenderTarget, Texture, Triangle } from 'ogl';
import { FIELD, GLASS, MARK, PASS } from './shaders';
import { within, type GlassFrame } from './glass';

/** whiff: who stands in the wave. The element says where; the dance is one row of frames. */
export interface Figure { el: HTMLElement; still: HTMLImageElement; dance: HTMLImageElement; frames: number; frameMs: number; dancing(): boolean }

export interface Renderer {
  canvas: HTMLCanvasElement;
  resize(w: number, h: number): void;
  /** advances the wave by the time since the last call, then draws */
  render(nowMs: number, f: GlassFrame): void;
  /** draws the wave as it is now (check builds: set time first) */
  draw(f: GlassFrame): void;
  moving(): boolean;
  destroy(): void;
  /** the wave's clock, s */
  time: number;
  gl: WebGL2RenderingContext;
}

// React Bits' "terminal" preset and the component's defaults for the rest (opacity 1, fade "edges" 0.5)
const S = { spacing: 13, markSize: 0.95, depth: 0.75, light: 0, shine: 0.9, contrast: 1.4, speed: 0.3, scale: 1.1, direction: 200, opacity: 1, fadeSize: 0.5 };
const CHARACTERS = '.:-=+*#%@';
const ATLAS_TILE = 128;
const hex = (h: number) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((c) => c / 255);
const COLOR = hex(0x8da3b9); // marks
const BACK = [...hex(0x151515), 1]; // ground
const FIGURE_SPACING = 5; // the figure's marks, px apart
const WAVE_UNIT = 520;
const PIXEL_BUDGET = 4.5e6;
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

// React Bits' buildAtlas: one tile per character, white on clear, for the mark pass to pick from by level
function buildAtlas(font: string) {
  const glyphs = Array.from(CHARACTERS);
  const columns = Math.ceil(Math.sqrt(glyphs.length));
  const lines = Math.ceil(glyphs.length / columns);
  const canvas = document.createElement('canvas');
  canvas.width = columns * ATLAS_TILE;
  canvas.height = lines * ATLAS_TILE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `400 ${Math.round(ATLAS_TILE * 0.86)}px ${font}`;
  glyphs.forEach((glyph, index) => {
    const x = (index % columns) * ATLAS_TILE + ATLAS_TILE / 2;
    const y = Math.floor(index / columns) * ATLAS_TILE + ATLAS_TILE / 2;
    ctx.fillText(glyph, x, y);
  });
  return { canvas, columns, lines, count: glyphs.length };
}

/** font: the glyphs' CSS font family, already loaded. canvas: the one to draw on again once its context is restored (by
 * default a new one, put in host). */
export function createRenderer(host: HTMLElement, opts: { calm: boolean; font: string; figure?: Figure }, canvas?: HTMLCanvasElement): Renderer | null {
  let renderer: OglRenderer;
  try {
    renderer = new OglRenderer({ canvas, alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
  } catch {
    return null;
  }
  const ogl = renderer.gl;
  const gl = ogl as unknown as WebGL2RenderingContext;
  if (!renderer.isWebgl2) {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }
  gl.clearColor(0, 0, 0, 0);
  const el = gl.canvas as HTMLCanvasElement;
  el.setAttribute('aria-hidden', 'true');
  if (el.parentElement !== host) host.appendChild(el);

  const geometry = new Triangle(ogl);
  const dispose = (t: RenderTarget) => { gl.deleteFramebuffer(t.buffer); gl.deleteTexture(t.texture.texture); };
  const fieldTargetFor = (w: number, h: number) => new RenderTarget(ogl, { width: w, height: h, depth: false, minFilter: gl.NEAREST, magFilter: gl.NEAREST });
  const sceneTargetFor = (w: number, h: number) => new RenderTarget(ogl, { width: w, height: h, depth: false, minFilter: gl.LINEAR_MIPMAP_LINEAR, magFilter: gl.LINEAR });
  let fieldTarget = fieldTargetFor(1, 1);
  let sceneTarget = sceneTargetFor(2, 2);
  const atlas = buildAtlas(opts.font);
  if (!atlas) {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }
  const atlasTexture = new Texture(ogl, { image: atlas.canvas, generateMipmaps: true, minFilter: gl.LINEAR_MIPMAP_LINEAR, magFilter: gl.LINEAR, flipY: false });

  const pictureOf = () => new Texture(ogl, { generateMipmaps: true, minFilter: gl.LINEAR_MIPMAP_LINEAR, magFilter: gl.LINEAR, flipY: false, premultiplyAlpha: false });
  const fig = opts.figure;
  const still = pictureOf(), dance = pictureOf();
  let glow = 0;

  const fieldU = {
    tFigure: { value: still }, uFigure: { value: [0, 0, 0, 1] }, uFrame: { value: [0, 1, 0] }, uOnly: { value: 0 },
    uSize: { value: [1, 1] }, uDpr: { value: 1 }, uOrigin: { value: [0, 0] }, uPitch: { value: [1, 1] }, uTime: { value: 0 },
    uUnit: { value: WAVE_UNIT }, uHeading: { value: [1, 0] }, uAmp: { value: 1 }, uDepth: { value: 0.5 }, uLight: { value: [0, 0, 1] },
    uShine: { value: 0.8 }, uContrast: { value: 1 }, uOpacity: { value: 1 }, uFadeSize: { value: 0.5 },
  };
  const fieldMesh = new Mesh(ogl, { geometry, program: new Program(ogl, { vertex: PASS, fragment: FIELD, uniforms: fieldU, depthTest: false, depthWrite: false }) });

  const markU = {
    tField: { value: fieldTarget.texture }, uOrigin: { value: [0, 0] }, uPitch: { value: [1, 1] }, uGrid: { value: [1, 1] },
    uMarkSize: { value: 0.9 }, uColor: { value: COLOR }, uAccent: { value: COLOR.map((c) => c + (1 - c) * 0.55) },
    uBackground: { value: BACK }, tAtlas: { value: atlasTexture }, uAtlas: { value: [atlas.columns, atlas.lines, atlas.count] },
  };
  const markMesh = new Mesh(ogl, { geometry, program: new Program(ogl, { vertex: PASS, fragment: MARK, uniforms: markU, depthTest: false, depthWrite: false }) });

  // the figure's marks, over the wave's
  let figureTarget = fieldTargetFor(1, 1);
  const overU = { ...markU, tField: { value: figureTarget.texture }, uOrigin: { value: [0, 0] }, uPitch: { value: [1, 1] }, uGrid: { value: [1, 1] }, uBackground: { value: [0, 0, 0, 0] } };
  const overProgram = new Program(ogl, { vertex: PASS, fragment: MARK, uniforms: overU, transparent: true, depthTest: false, depthWrite: false });
  overProgram.setBlendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const overMesh = new Mesh(ogl, { geometry, program: overProgram });

  const glassU = {
    uTex: { value: sceneTarget.texture }, uEnvLod: { value: 4 }, uMode: { value: 0 },
    uView: { value: [1, 1] }, uBg: { value: [0, 0, 1, 1] }, uPx: { value: [1, 1, 1] },
    uRect: { value: [0, 0, 1, 1] }, uLens: { value: [0, 0, 0, 1] }, uR: { value: [1, 1, 1, 1] },
    uA: { value: [14, 10, 38, 2.1] }, uB: { value: [0.88, 1, 0.03, 0] }, uC: { value: [0, 0, 0, 0] },
    uV: { value: [0, 0, 0.88, 0.85] }, uL: { value: [0, 0, 0.14, 0.36] },
    tFigure: fieldU.tFigure, uFigure: fieldU.uFigure, uFrame: fieldU.uFrame,
  };
  const glassProgram = new Program(ogl, { vertex: PASS, fragment: GLASS, uniforms: glassU, transparent: true, depthTest: false, depthWrite: false });
  glassProgram.setBlendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const glassMesh = new Mesh(ogl, { geometry, program: glassProgram });

  let width = 1, height = 1, sized = false, last = performance.now();
  const heading = (S.direction * Math.PI) / 180;
  const lightAngle = ((S.direction + 180 + clamp(S.light, -90, 90)) * Math.PI) / 180;

  const bg: Renderer = {
    canvas: el,
    gl,
    time: 0,
    resize(w, h) {
      const W = Math.max(1, w), H = Math.max(1, h);
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(PIXEL_BUDGET / (W * H)));
      // a size it already has is left alone: setting a canvas's width, even to the same number, makes a new drawing buffer
      if (sized && W === width && H === height && dpr === renderer.dpr) return;
      sized = true;
      width = W;
      height = H;
      renderer.dpr = dpr;
      renderer.setSize(width, height);
    },
    moving: () => !opts.calm && S.speed !== 0,
    render(now, f) {
      const dt = Math.min(0.05, Math.max(1 / 240, (now - last) / 1000));
      last = now;
      if (bg.moving()) bg.time += dt * S.speed;
      bg.draw(f);
    },
    draw(f) {
      const canvasW = gl.canvas.width, canvasH = gl.canvas.height;
      const dpr = canvasW / width;
      const pitch = Math.max(4, Math.round(clamp(S.spacing, 4, 120) * dpr));
      const cols = Math.min(4096, Math.ceil(canvasW / pitch) + 1);
      const rows = Math.min(4096, Math.ceil(canvasH / pitch) + 2);
      const origin = [Math.floor((canvasW - cols * pitch) / 2), Math.floor((canvasH - rows * pitch) / 2)];
      if (fieldTarget.width !== cols || fieldTarget.height !== rows) {
        dispose(fieldTarget);
        fieldTarget = fieldTargetFor(cols, rows);
        markU.tField.value = fieldTarget.texture;
      }
      fieldU.uSize.value = [width, height];
      fieldU.uDpr.value = dpr;
      fieldU.uOrigin.value = origin;
      fieldU.uPitch.value = [pitch, pitch];
      fieldU.uTime.value = bg.time;
      fieldU.uUnit.value = WAVE_UNIT * clamp(S.scale, 0.2, 5);
      fieldU.uHeading.value = [Math.cos(heading), Math.sin(heading)];
      fieldU.uDepth.value = clamp(S.depth, 0, 1.5);
      fieldU.uLight.value = [Math.cos(lightAngle) * 0.78, Math.sin(lightAngle) * 0.78, 0.62];
      fieldU.uShine.value = clamp(S.shine, 0, 2);
      fieldU.uContrast.value = clamp(S.contrast, 0.3, 3);
      fieldU.uOpacity.value = clamp(S.opacity, 0, 1);
      fieldU.uFadeSize.value = clamp(S.fadeSize, 0.05, 1);
      const party = !!fig?.dancing();
      const pic = fig && (party ? fig.dance : fig.still);
      fieldU.uFigure.value = [0, 0, 0, 1];
      if (fig && pic?.complete && pic.naturalWidth) {
        // as large as its element allows, standing on its bottom edge
        const b = within(fig.el, host.getBoundingClientRect()), frames = party ? fig.frames : 1;
        const ratio = pic.naturalWidth / frames / pic.naturalHeight, w = Math.min(b.width, b.height * ratio), h = w / ratio;
        fieldU.uFigure.value = [b.left + (b.width - w) / 2, b.bottom - h, w, h];
        glow += ((fig.el.matches(':hover, :focus-visible') ? 0.3 : 0) - glow) * 0.2;
        const frame = party ? Math.floor(performance.now() / fig.frameMs) % frames : 0;
        fieldU.uFrame.value = [frame / frames, 1 / frames, glow];
        const tex = party ? dance : still;
        tex.image = pic; // only once it's there: what is sent empty stays empty
        fieldU.tFigure.value = tex;
      }
      const hue = (performance.now() / 9000) % 1;
      markU.uColor.value = overU.uColor.value = party ? [0, 1 / 3, 2 / 3].map((o) => 0.62 + 0.3 * Math.cos(2 * Math.PI * (hue - o))) : COLOR;
      markU.uAccent.value = overU.uAccent.value = markU.uColor.value.map((c) => c + (1 - c) * (party ? 0.25 : 0.55));
      renderer.render({ scene: fieldMesh, target: fieldTarget });

      markU.uOrigin.value = origin;
      markU.uPitch.value = [pitch, pitch];
      markU.uGrid.value = [cols, rows];
      markU.uMarkSize.value = clamp(S.markSize, 0.05, 1);
      if (sceneTarget.width !== canvasW || sceneTarget.height !== canvasH) {
        dispose(sceneTarget);
        sceneTarget = sceneTargetFor(canvasW, canvasH);
        glassU.uTex.value = sceneTarget.texture;
      }
      renderer.render({ scene: markMesh, target: sceneTarget });
      if (fieldU.uFigure.value[2] > 0) {
        const p = Math.max(4, Math.round(FIGURE_SPACING * dpr));
        const c = Math.ceil(canvasW / p) + 1, l = Math.ceil(canvasH / p) + 1;
        if (figureTarget.width !== c || figureTarget.height !== l) {
          dispose(figureTarget);
          figureTarget = fieldTargetFor(c, l);
          overU.tField.value = figureTarget.texture;
        }
        fieldU.uOnly.value = 1;
        fieldU.uOrigin.value = overU.uOrigin.value = [0, 0];
        fieldU.uPitch.value = overU.uPitch.value = [p, p];
        overU.uGrid.value = [c, l];
        overU.uMarkSize.value = 1;
        renderer.render({ scene: fieldMesh, target: figureTarget });
        fieldU.uOnly.value = 0;
        renderer.render({ scene: overMesh, target: sceneTarget, clear: false });
      }
      // the small soft copies the glass's edge mirrors: made on the graphics card, from the picture that is already there
      gl.activeTexture(gl.TEXTURE0 + 6);
      gl.bindTexture(gl.TEXTURE_2D, sceneTarget.texture.texture);
      gl.generateMipmap(gl.TEXTURE_2D);
      renderer.state.activeTextureUnit = 6;
      renderer.state.textureUnits[6] = -1;

      glassU.uEnvLod.value = Math.max(0, Math.log2(canvasW / 80));
      glassU.uView.value = [width, height];
      glassU.uBg.value = [0, 0, width, height];
      glassU.uPx.value = [dpr, canvasH, dpr < 2 ? 1 : 0];
      glassU.uV.value = [f.hk, f.narrow, f.shade2, f.lstr];
      glassU.uL.value = f.light;
      gl.disable(gl.SCISSOR_TEST);
      glassU.uMode.value = 0;
      glassU.uB.value = [1, 1, 0, 0];
      glassU.uR.value = [1, 1, 1, f.m];
      renderer.render({ scene: glassMesh });
      if (f.pieces.length) {
        glassU.uMode.value = 1;
        gl.enable(gl.SCISSOR_TEST);
        for (const P of f.pieces) {
          const x0 = Math.max(0, Math.floor(P.box[0] * dpr) - 1), x1 = Math.min(canvasW, Math.ceil(P.box[2] * dpr) + 1);
          const y0 = Math.max(0, Math.floor(P.box[1] * dpr) - 1), y1 = Math.min(canvasH, Math.ceil(P.box[3] * dpr) + 1);
          if (x1 <= x0 || y1 <= y0) continue;
          gl.scissor(x0, canvasH - y1, x1 - x0, y1 - y0);
          glassU.uRect.value = P.rect; glassU.uLens.value = P.lens; glassU.uR.value = P.R;
          glassU.uA.value = P.A; glassU.uB.value = P.B; glassU.uC.value = P.C;
          renderer.render({ scene: glassMesh, clear: false });
        }
        gl.disable(gl.SCISSOR_TEST);
      }
    },
    destroy() {
      dispose(fieldTarget);
      dispose(figureTarget);
      dispose(sceneTarget);
      for (const t of [atlasTexture, still, dance]) gl.deleteTexture(t.texture);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      el.remove();
    },
  };
  return bg;
}
