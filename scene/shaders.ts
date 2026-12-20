/*! Adapted from React Bits PatternWaves (github.com/DavidHDev/react-bits @106f45b), (c) David Haz, MIT + Commons Clause */
// The scene's shaders: PatternWaves' field and mark passes cut to the "terminal" preset, and the asteria.cat glass.

export const PASS = "#version 300 es\nin vec2 position;\nvoid main(){gl_Position=vec4(position,0.0,1.0);}";

export const FIELD = `#version 300 es
// React Bits PatternWaves' field pass (MIT + Commons Clause), cut to what the "terminal" preset uses: the "ripple" wave, a
// light mark on a dark ground (no ink), the "edges" fade, no pointer ripple, no intro. One texel per mark: its level, its
// alpha, its shine, its lift. The arithmetic is the original's, line for line.
precision highp float;
precision highp int;
uniform vec2 uSize;
uniform float uDpr;
uniform vec2 uOrigin;
uniform vec2 uPitch;
uniform float uTime;
uniform float uUnit;
uniform vec2 uHeading;
uniform float uAmp;
uniform float uDepth;
uniform vec3 uLight;
uniform float uShine;
uniform float uContrast;
uniform float uOpacity;
uniform float uFadeSize;
// whiff: a figure standing in the wave, drawn with the same marks (red: its tone times its mask, green: its mask)
uniform sampler2D tFigure;
uniform vec4 uFigure;   // left, top, width, height, CSS px in the window; width 0 = none
uniform vec3 uFrame;    // its frame in the picture: left, width (0..1); how much it glows
uniform float uOnly;    // 0 = the wave, with the figure left out; 1 = the figure alone, on its own finer grid
out vec4 fragColor;

uvec3 scramble(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  return v;
}

vec3 lattice(vec3 corner) {
  uvec3 h = scramble(uvec3(ivec3(corner) + 4096));
  return vec3(h & 65535u) / 32767.5 - 1.0;
}

float gradientNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = p - i;
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float n000 = dot(lattice(i), f);
  float n100 = dot(lattice(i + vec3(1.0, 0.0, 0.0)), f - vec3(1.0, 0.0, 0.0));
  float n010 = dot(lattice(i + vec3(0.0, 1.0, 0.0)), f - vec3(0.0, 1.0, 0.0));
  float n110 = dot(lattice(i + vec3(1.0, 1.0, 0.0)), f - vec3(1.0, 1.0, 0.0));
  float n001 = dot(lattice(i + vec3(0.0, 0.0, 1.0)), f - vec3(0.0, 0.0, 1.0));
  float n101 = dot(lattice(i + vec3(1.0, 0.0, 1.0)), f - vec3(1.0, 0.0, 1.0));
  float n011 = dot(lattice(i + vec3(0.0, 1.0, 1.0)), f - vec3(0.0, 1.0, 1.0));
  float n111 = dot(lattice(i + vec3(1.0, 1.0, 1.0)), f - vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z
  );
}

// the "ripple" wave
float surface(vec2 p, float t) {
  float r = length(p + uHeading * 1.2);
  float bend = gradientNoise(vec3(p * 1.2, t * 0.05)) * 0.1;
  return sin((r + bend) * 9.0 - t * 1.8) * (0.45 + 0.55 * exp(-(r - 0.6) * 0.8));
}

float heightAt(vec2 css) {
  return surface((css - 0.5 * uSize) / uUnit, uTime) * uAmp;
}

void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  vec2 center = uOrigin + (cell + 0.5) * uPitch;
  vec2 css = center / uDpr;
  vec2 uv = css / uSize;
  float e = max(uPitch.y / uDpr, 4.0);
  float h = heightAt(css);
  float hx = (heightAt(css + vec2(e, 0.0)) - heightAt(css - vec2(e, 0.0))) / (2.0 * e);
  float hy = (heightAt(css + vec2(0.0, e)) - heightAt(css - vec2(0.0, e))) / (2.0 * e);
  vec2 grad = vec2(hx, hy) * uUnit * uDepth * 0.4;
  vec3 n = normalize(vec3(-grad, 1.0));

  float diffuse = clamp(dot(n, uLight), 0.0, 1.0);
  vec3 halfway = normalize(uLight + vec3(0.0, 0.0, 1.0));
  float spec = pow(clamp(dot(n, halfway), 0.0, 1.0), 160.0) * uShine * 1.15;
  float hollow = 0.7 + 0.3 * clamp(h * 0.5 + 0.5, 0.0, 1.0);
  float tone = clamp(diffuse * hollow * 0.78 + spec, 0.0, 1.0);
  tone = clamp((tone - 0.42) * uContrast + 0.42, 0.0, 1.0);

  float level = pow(tone, 2.2);
  float emphasis = clamp(spec * 1.6, 0.0, 1.0);

  vec2 c = uv * 2.0 - 1.0;
  float fade = 1.0 - smoothstep(1.0 - uFadeSize, 1.18, length(c));

  float alpha = uOpacity * fade * (0.22 + 0.78 * level);
  float lift = clamp(h * uDepth * 0.42, -0.48, 0.48);

  if (uFigure.z > 0.0) {
    vec2 f = (vec2(css.x, uSize.y - css.y) - uFigure.xy) / uFigure.zw;
    vec2 t = texture(tFigure, vec2(uFrame.x + clamp(f.x, 0.0, 1.0) * uFrame.y, clamp(f.y, 0.0, 1.0)), -0.5).rg;
    float on = smoothstep(0.4, 0.6, t.g) * step(0.0, min(min(f.x, f.y), min(1.0 - f.x, 1.0 - f.y)));
    float shape = clamp(t.r / max(t.g, 0.01), 0.0, 1.0);
    if (uOnly > 0.5) {
      level = clamp(shape + h * 0.06, 0.0, 0.999);
      alpha = on * (0.22 + 0.78 * shape);
      emphasis = clamp(0.1 + 0.75 * shape + spec + uFrame.z, 0.0, 1.0);
      lift *= 0.3;
    } else alpha *= 1.0 - on;
  }
  fragColor = vec4(level, alpha, emphasis, lift + 0.5);
}
`;

export const MARK = `#version 300 es
// React Bits PatternWaves' mark pass (MIT + Commons Clause), cut to the "glyph" pattern: each cell draws the character
// its level picks from the atlas, from the field texel of its own row and the rows either side (a lifted mark can reach
// into the next row).
precision highp float;
precision highp int;
uniform sampler2D tField;
uniform sampler2D tAtlas;
uniform vec2 uOrigin;
uniform vec2 uPitch;
uniform vec2 uGrid;
uniform float uMarkSize;
uniform vec3 uColor;
uniform vec3 uAccent;
uniform vec4 uBackground;
uniform vec3 uAtlas;
out vec4 fragColor;

float coverage(vec2 local, float level) {
  float span = uPitch.y * uMarkSize;
  if (uAtlas.z < 1.0) return 0.0;
  vec2 g = local / span + 0.5;
  if (g.x < 0.0 || g.y < 0.0 || g.x > 1.0 || g.y > 1.0) return 0.0;
  float index = min(floor(level * uAtlas.z), uAtlas.z - 1.0);
  vec2 tile = vec2(mod(index, uAtlas.x), floor(index / uAtlas.x));
  vec2 atlasUv = (tile + vec2(g.x, 1.0 - g.y)) / uAtlas.xy;
  vec2 texel = 1.0 / (span * uAtlas.xy);
  return textureGrad(tAtlas, atlasUv, vec2(texel.x, 0.0), vec2(0.0, texel.y)).a;
}

void main() {
  vec2 rel = gl_FragCoord.xy - uOrigin;
  vec4 background = vec4(uBackground.rgb * uBackground.a, uBackground.a);
  vec4 ink = vec4(0.0);
  float cx = floor(rel.x / uPitch.x);
  float row = floor(rel.y / uPitch.y);
  if (cx >= 0.0 && cx < uGrid.x) {
    for (int k = -1; k <= 1; k++) {
      float cy = row + float(k);
      if (cy < 0.0 || cy >= uGrid.y) continue;
      vec4 f = texelFetch(tField, ivec2(int(cx), int(cy)), 0);
      if (f.g < 0.002) continue;
      vec2 center = (vec2(cx, cy) + 0.5) * uPitch + vec2(0.0, (f.a - 0.5) * uPitch.y);
      float alpha = coverage(rel - center, f.r) * f.g;
      if (alpha > ink.a) ink = vec4(mix(uColor, uAccent, f.b) * alpha, alpha);
    }
  }
  fragColor = ink + background * (1.0 - ink.a);
}
`;

export const GLASS = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform float uEnvLod, uMode;   // the background as it is now; the same, small and soft
uniform vec2 uView;             // the window, CSS px
uniform vec4 uBg;               // where the background's canvas lies in the window
uniform vec3 uPx;               // device px per CSS px, the canvas's height in its own px, 1 = smooth the edges by drawing them four times
uniform vec4 uRect, uLens;      // the piece and its lens (width 0 = none): left, top, width, height, CSS px in the window
uniform vec4 uR;                // the piece's radius, the lens's, how much of the piece is there (0..1), how far the intro is (0..1)
uniform vec4 uA;                // bevel, lens bevel, thickness, edge shape
uniform vec4 uB;                // lens zoom, veil kept, dispersion, smoke
uniform vec4 uC;                // tint, lens tint, rim, the lens's rim as a part of it
uniform vec4 uV;                // the page's dim layer: 1 at Home .. 0 elsewhere, 1 in a narrow window, the other pages' shade, lens strength
uniform sampler2D tFigure; uniform vec4 uFigure; uniform vec3 uFrame;   // whiff: the figure in the wave, as the field pass has it
uniform vec4 uL;                // the light: x, y in the window; the rim facing neither way; the rim facing away
out vec4 outColor;

const vec3 ICE = vec3(0.722, 0.773, 0.831);
const vec3 PAGE = vec3(0.0824);

float sdBox(vec2 p, vec2 c, vec2 hf, float r) {
  vec2 q = abs(p - c) - hf + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float sdP(vec2 p) { return sdBox(p, uRect.xy + uRect.zw * 0.5, uRect.zw * 0.5, uR.x); }
float sdL(vec2 p) { return sdBox(p, uLens.xy + uLens.zw * 0.5, uLens.zw * 0.5, uR.y); }
// the page's dim layer at window x (the .veil rules in the CSS): Home's side-to-side shade, the other pages' even one
// whiff: how much of the page's dim layer is left over the figure
float bare(vec2 q) {
  if (uFigure.z <= 0.0) return 1.0;
  vec2 f = (q - uFigure.xy) / uFigure.zw;
  if (min(min(f.x, f.y), min(1.0 - f.x, 1.0 - f.y)) < 0.0) return 1.0;
  return 1.0 - 0.72 * smoothstep(0.3, 0.6, textureLod(tFigure, vec2(uFrame.x + f.x * uFrame.y, f.y), 0.0).g);
}
vec3 veil(vec3 c, float x, float shade) {
  float X = clamp(x / uView.x, 0.0, 1.0);
  float a1 = X < 0.34 ? mix(0.80, 0.74, X / 0.34) : mix(0.74, 0.0, clamp((X - 0.34) / 0.28, 0.0, 1.0));
  a1 = mix(a1, 0.6, uV.y) * uV.x;
  c = mix(c, PAGE, a1 * uB.y * uR.w);
  return mix(c, PAGE, uV.z * shade * uB.y * uR.w);
}
vec3 look(vec2 q) {
  vec2 uv = clamp((q - uBg.xy) / uBg.zw, 0.0, 1.0);
  vec4 t = textureLod(uTex, vec2(uv.x, 1.0 - uv.y), 0.0);
  vec3 c = mix(PAGE, t.rgb + PAGE * (1.0 - t.a), uR.w);   // the background fades in with the intro
  return veil(c, q.x, bare(q));
}
// how steeply the surface falls, 'inside' px in from the rim of an edge b wide: 0 on the flat top, steeper and steeper to the rim
float slope(float inside, float b, float n) {
  float k = 1.0 - clamp(inside / b, 0.0, 1.0);
  return min(pow(k, n - 1.0) / pow(max(1.0 - pow(k, n), 1e-4), (n - 1.0) / n), 5.0);
}
// a ray looking straight in meets a surface of that slope: how far sideways it lands, per px of glass under it
float shift(float s, float n) {
  float sinT = s / sqrt(1.0 + s * s);
  return tan(atan(s) - asin(sinT / n));
}
// the rim's line across the edge: up from nothing at the very rim to its peak just under a px in, then a soft tail inwards
float band(float d) { return smoothstep(0.0, 0.85, d) * exp(-max(d - 0.85, 0.0) / 1.25); }
// ... and along it: how the edge faces the light (g: out of the piece, l: towards the light)
float lit(vec2 g, vec2 l) {
  float s = dot(g, l);
  return uL.z + (1.0 - uL.z) * pow(max(s, 0.0), 1.6) + (uL.w - uL.z) * pow(max(-s, 0.0), 1.6);
}

vec4 shade(vec2 p) {
  float sd = sdP(p), sl = sdL(p);
  float cover = clamp(0.5 - sd * uPx.x, 0.0, 1.0);
  if (cover <= 0.0) return vec4(0.0);
  float inLens = clamp(0.5 - sl * uPx.x, 0.0, 1.0) * step(1.0, uLens.z);
  const vec2 e = vec2(1.0, 0.0);
  vec2 g = normalize(vec2(sdP(p + e.xy) - sdP(p - e.xy), sdP(p + e.yx) - sdP(p - e.yx)) + 1e-6);    // out of the piece
  vec2 g2 = normalize(vec2(sdL(p + e.xy) - sdL(p - e.xy), sdL(p + e.yx) - sdL(p - e.yx)) + 1e-6);   // out of the lens

  // the surface here: the piece's edge, and the lens's edge on top of it
  vec2 grad = g * slope(-sd, uA.x, uA.w) + g2 * slope(-sl, uA.y, uA.w) * uV.w * inLens;
  float S = min(length(grad), 5.0);
  vec2 dir = grad / max(length(grad), 1e-5);

  // through it: (magnified a little under the lens,) pulled inwards by the edge
  vec2 c1 = uLens.xy + uLens.zw * 0.5;
  vec2 q = mix(p, c1 + (p - c1) * uB.x, inLens);
  vec3 col = vec3(
    look(q - dir * uA.z * shift(S, 1.5 - uB.z)).r,
    look(q - dir * uA.z * shift(S, 1.5)).g,
    look(q - dir * uA.z * shift(S, 1.5 + uB.z)).b);
  // smoke in the body (for the text on it), thinning to nothing where the edge curves away
  float k = 1.0 - clamp(-sd / uA.x, 0.0, 1.0);
  col = mix(col, PAGE * 0.93, uB.w * (1.0 - k * k));
  col = mix(col, ICE, uC.x + uC.y * inLens);   // the glass's own colour

  // off it: the steeper the surface, the more it mirrors (Fresnel): whatever is brighter than the page, a good way off in the
  // direction that part of the edge faces, out of focus. Added, never taken away: a dark page leaves no dark line.
  float nz = 1.0 / sqrt(1.0 + S * S);
  float fres = 0.04 + 0.96 * pow(1.0 - nz, 5.0);
  vec2 away = p + dir * (60.0 + 90.0 * S);
  vec2 auv = clamp(away / uView, 0.0, 1.0);
  vec4 et = textureLod(uTex, vec2(auv.x, 1.0 - auv.y), uEnvLod);
  vec3 env = veil(mix(PAGE, et.rgb + PAGE * (1.0 - et.a), uR.w), away.x, 1.0);
  col += max(env - PAGE, 0.0) * fres * 1.5 * step(0.02, S);

  // the rim
  vec2 l = normalize(uL.xy - p);
  col += ICE * uC.z * lit(g, l) * band(-sd);
  col += ICE * uC.z * uC.w * lit(g2, l) * band(-sl) * inLens;

  return vec4(max(col, 0.0), 1.0) * cover;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uPx.y - gl_FragCoord.y) / uPx.x;
  if (uMode < 0.5) { outColor = vec4(look(p), 1.0); return; }   // the page itself: the pattern under its dim layer
  vec4 c;
  float d = -sdP(p);
  bool edge = d < max(uA.x * 0.5, 4.0) || (uLens.z >= 1.0 && abs(sdL(p)) < 4.0);
  if (uPx.z > 0.5 && edge) {   // on a 1x screen the rim is about a pixel wide: four looks per pixel there, so it does not stair-step
    float o = 0.25 / uPx.x;
    c = (shade(p + vec2(-o, -o * 0.33)) + shade(p + vec2(o * 0.33, -o)) + shade(p + vec2(o, o * 0.33)) + shade(p + vec2(-o * 0.33, o))) * 0.25;
  } else c = shade(p);
  outColor = c * uR.z;
}
`;
