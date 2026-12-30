/**
 * The meadow: thousands of grass blades in the wind and one flower per habit,
 * drawn with plain WebGL2 so it adds no library to the app.
 *
 * Space: x to the right, y up, w away from the viewer. The camera sits low in
 * the grass and never turns, so projection is a few multiplications.
 */
const LENS = 1.55;
const EYE = 0.86;
const FAR = 30;
const MIN_FRAME = 1000 / 62;

const MOODS = {
  day: { top: [0.07, 0.36, 0.72], mid: [0.33, 0.66, 0.93], low: [0.84, 0.94, 0.98], sun: [1, 0.97, 0.86], root: [0.03, 0.22, 0.13], tip: [0.6, 0.8, 0.27], haze: [0.62, 0.84, 0.72], warm: 0 },
  evening: { top: [0.14, 0.2, 0.47], mid: [0.62, 0.42, 0.62], low: [1, 0.78, 0.55], sun: [1, 0.8, 0.52], root: [0.04, 0.16, 0.13], tip: [0.66, 0.74, 0.3], haze: [0.93, 0.67, 0.5], warm: 1 }
};
export const moodNow = (hour = new Date().getHours()) => (hour >= 6 && hour < 17 ? 'day' : 'evening');

/** A repeatable stream of numbers from 0 to 1, so the meadow looks the same on every visit. */
function random(seed) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const COMMON = `#version 300 es
precision highp float;
uniform float uTime, uAspect, uHorizon, uTouch;
uniform vec2 uTouchAt;
float ground(vec2 p) { // p = (x, w)
  float hill = smoothstep(7.0, 26.0, p.y);
  return 0.1 * sin(p.x * 0.8 + 1.0) * cos(p.y * 0.55) + hill * (1.05 + 0.75 * sin(p.x * 0.16 + 0.9) + 0.25 * sin(p.x * 0.41));
}
vec4 project(vec3 p) { // p = (x, y, w)
  float w = p.z;
  return vec4(p.x * ${LENS.toFixed(3)} / uAspect, (p.y - ${EYE.toFixed(3)}) * ${LENS.toFixed(3)} + uHorizon * w, w * 1.02 - 0.4, w);
}
float gust(vec2 p) { float g = sin(uTime * 0.9 + p.x * 0.7 - p.y * 0.3) * 0.5 + 0.5; return g * g; }
float bend(vec2 p, float phase) {
  return gust(p) * 0.34 + 0.07 * sin(uTime * 2.3 + phase * 6.3) + 0.04 * sin(uTime * 4.1 + phase * 17.0);
}
vec2 press(vec2 p) { // away from a finger
  vec2 d = p - uTouchAt;
  float k = exp(-dot(d, d) * 2.4) * uTouch;
  return vec2(sign(d.x + 0.001) * k, k);
}
`;
const PAINT = `#version 300 es
precision highp float;
in vec3 vColor;
out vec4 color;
void main() { color = vec4(vColor, 1.0); }`;

const BLADE = `${COMMON}
layout(location = 0) in vec2 aAt;      // side, height along the blade
layout(location = 1) in vec4 aBlade;   // x, w, height, phase
layout(location = 2) in vec3 aShape;   // lean, tone, width
uniform vec3 uRoot, uTip, uHaze, uSun;
uniform float uTaper;
out vec3 vColor;
void main() {
  vec2 p = aBlade.xy;
  float t = aAt.y, b = aShape.x + bend(p, aBlade.w);
  vec2 hand = press(p);
  float wide = max(aShape.z, p.y * 0.0021) * mix(1.0 - pow(t, 1.7), 1.0, uTaper);
  vec3 at = vec3(p.x + b * t * t * aBlade.z + hand.x * t * 0.45 + aAt.x * wide, ground(p) + aBlade.z * t * (1.0 - 0.22 * b * b) * (1.0 - hand.y * 0.5), p.y);
  gl_Position = project(at);
  vec3 tip = mix(uTip, uTip * vec3(0.5, 0.88, 0.95), aShape.y) + vec3(0.13, 0.05, 0.0) * step(0.9, fract(aShape.y * 7.0));
  vec3 c = mix(uRoot, tip, pow(t, 0.85));
  c += uSun * 0.2 * gust(p) * t * t;                      // light running over the field
  c *= 0.93 + 0.12 * aAt.x;                               // one side catches the sun
  vColor = mix(c, uHaze, smoothstep(5.0, 27.0, p.y) * 0.72);
}`;

const SOIL = `${COMMON}
layout(location = 0) in vec2 aAt;
uniform vec3 uRoot, uTip, uHaze;
out vec3 vColor;
void main() {
  float w = 0.6 + ${FAR.toFixed(1)} * aAt.y * aAt.y;
  vec2 p = vec2(aAt.x * (uAspect / ${LENS.toFixed(3)} * w * 1.25 + 0.6), w);
  gl_Position = project(vec3(p.x, ground(p), w));
  vColor = mix(mix(uRoot, uTip, smoothstep(2.0, 16.0, w) * 0.62), uHaze, smoothstep(5.0, 27.0, w) * 0.72);
}`;

const HEAD = `
uniform float uUnit, uScale;
vec3 headAt(vec4 f, float open) { // f = x, w, height, phase
  float h = f.z * (1.12 - 0.12 * open), b = bend(f.xy, f.w);
  vec2 hand = press(f.xy);
  return vec3(f.x + b * h + hand.x * 0.45, ground(f.xy) + h * (1.0 - 0.22 * b * b) * (1.0 - hand.y * 0.5), f.y);
}
vec3 facing(vec4 f, float open) { // buds point up, flowers look at you
  vec3 to = vec3(sin(f.w * 40.0) * 0.5, 0.42 + 0.3 * cos(f.w * 23.0), -1.0);
  return normalize(mix(vec3(0.0, 1.0, -0.12), to, smoothstep(0.1, 0.9, open)));
}`;
const PETAL = `${COMMON}${HEAD}
layout(location = 0) in vec2 aAt;      // across, along
layout(location = 1) in vec4 aFlower;
layout(location = 2) in vec4 aPetal;   // angle, length, width, cup
layout(location = 3) in vec4 aTint;    // colour, how open
uniform vec3 uSun, uHaze;
uniform float uWarm;
out vec3 vColor;
void main() {
  float open = aTint.a, v = aAt.y;
  vec3 n = facing(aFlower, open), r = normalize(cross(vec3(0.0, 1.0, 0.0), n)), u = cross(n, r);
  float spin = aPetal.x + aFlower.w * 6.3 + (1.0 - open) * 1.4;
  vec3 d = cos(spin) * r + sin(spin) * u, side = cross(n, d);
  float lift = mix(1.5, aPetal.w, open) - v * v * 0.42 * open;
  float size = mix(0.9, 1.0, open);
  float shape = (0.2 + 0.8 * smoothstep(0.0, 0.62, v)) * sqrt(max(0.0, 1.0 - pow(v, 5.0)));
  vec3 at = headAt(aFlower, open);
  at += (d * cos(lift) + n * sin(lift)) * v * aPetal.y * size * uScale;
  at += side * aAt.x * shape * aPetal.z * mix(0.66, 1.0, open) * uScale + n * aAt.x * aAt.x * shape * 0.03 * uScale;
  gl_Position = project(at);
  vec3 bud = mix(vec3(0.36, 0.6, 0.2), aTint.rgb, smoothstep(0.35, 0.95, v) * 0.85);
  vec3 c = mix(bud, aTint.rgb, smoothstep(0.08, 0.6, open));
  c *= mix(0.66, 1.07, pow(v, 0.55)) * (0.96 + 0.07 * sin(spin * 3.0));
  c = mix(c, vec3(1.0, 0.99, 0.95), 0.2 * v * v * open);
  c += uSun * 0.13 * max(0.0, d.y) * v;
  c = mix(c, c * vec3(1.05, 0.88, 0.8), uWarm);
  vColor = mix(c, uHaze, smoothstep(7.0, 30.0, aFlower.y) * 0.5);
}`;
const HEART = `${COMMON}${HEAD}
layout(location = 0) in vec4 aFlower;
layout(location = 1) in vec3 aHeart;   // radius, dark or light, how open
out float vDark;
void main() {
  vec3 at = headAt(aFlower, aHeart.z) + facing(aFlower, aHeart.z) * 0.035 * uScale;
  gl_Position = project(at);
  gl_PointSize = aHeart.x * uScale * smoothstep(0.3, 1.0, aHeart.z) * uUnit / at.z;
  vDark = aHeart.y;
}`;
const HEART_PAINT = `#version 300 es
precision highp float;
in float vDark;
out vec4 color;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  float seeds = 0.5 + 0.5 * sin(atan(p.y, p.x) * 13.0 + sqrt(d) * 16.0);
  vec3 c = mix(vec3(1.0, 0.78, 0.18), vec3(0.32, 0.17, 0.1), vDark);
  color = vec4(c * (1.08 - 0.42 * d + 0.12 * seeds - 0.16 * p.y), 1.0);
}`;
const MOTE = `${COMMON}
layout(location = 0) in vec4 aMote;    // x, height, w, phase
uniform float uUnit;
out float vFade;
void main() {
  float t = fract(uTime * 0.018 + aMote.w);
  vec3 at = vec3(aMote.x + (t - 0.5) * 3.4 + 0.2 * sin(uTime * 0.7 + aMote.w * 30.0), aMote.y + 0.16 * sin(uTime * 0.5 + aMote.w * 50.0), aMote.z);
  gl_Position = project(at);
  gl_PointSize = 0.024 * uUnit / at.z;
  vFade = sin(t * 3.1416);
}`;
const MOTE_PAINT = `#version 300 es
precision highp float;
in float vFade;
out vec4 color;
void main() {
  float d = length(gl_PointCoord * 2.0 - 1.0);
  float a = (smoothstep(1.0, 0.0, d) * 0.55 + smoothstep(0.4, 0.2, d) * 0.45) * vFade;
  color = vec4(vec3(1.0, 0.99, 0.9) * a, a);
}`;

const SKY = `#version 300 es
layout(location = 0) in vec2 aAt;
out vec2 vAt;
void main() { vAt = aAt * 0.5 + 0.5; gl_Position = vec4(aAt, 0.0, 1.0); }`;
const SKY_PAINT = `#version 300 es
precision highp float;
in vec2 vAt;
uniform float uTime, uAspect, uHorizon;
uniform vec3 uTop, uMid, uLow, uSun;
out vec4 color;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}
float puffs(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; }
  return v;
}
void main() {
  float up = clamp((vAt.y - (uHorizon * 0.5 + 0.5)) / (0.5 - uHorizon * 0.5), 0.0, 1.0);
  vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.42, up));
  c = mix(c, uTop, smoothstep(0.35, 1.0, up));
  vec2 sunAt = vec2(0.8, 0.5);
  float glow = length((vec2(vAt.x, up) - sunAt) * vec2(uAspect, 0.75));
  c = mix(c, uSun, 0.62 * exp(-glow * 3.4) + 0.38 * smoothstep(0.16, 0.05, glow));
  vec2 p = vec2((vAt.x - 0.5) * uAspect * 2.4 / (0.55 + up * 0.5) + 4.3, up * 3.4 + 1.7) + vec2(uTime * 0.011, 0.0);
  float d = puffs(p + 0.35 * puffs(p * 1.7 + uTime * 0.006));
  float shade = puffs(p + vec2(0.13, 0.2) + 0.35 * puffs(p * 1.7));
  float cloud = smoothstep(0.47, 0.62, d) * smoothstep(0.0, 0.08, up) * (1.0 - 0.94 * smoothstep(0.34, 0.66, up)); // the greeting sits higher up
  vec3 lit = mix(uMid * 0.55 + 0.42, vec3(1.0) * mix(vec3(1), uSun, 0.35), clamp(0.72 + (d - shade) * 3.4, 0.0, 1.0));
  color = vec4(mix(c, lit, cloud * 0.93), 1.0);
}`;

/** Hands the work to the graphics driver. Nothing may be asked about it until `built` says so, or the page freezes. */
function compile(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  const places = {};
  return { program, set(name, ...v) { places[name] ??= gl.getUniformLocation(program, name); gl[`uniform${v.length}f`](places[name], ...v); } };
}

/** Waits for programs to be ready without blocking, where the browser can tell. */
async function built(gl, programs) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  for (const { program } of programs) {
    while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 20));
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'The drawing program did not link');
  }
}

/** A mesh, drawn once per instance. attributes: [size, isPerInstance, data] in location order. */
function mesh(gl, attributes) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buffers = attributes.map(([size, each, data], i) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0);
    if (each) gl.vertexAttribDivisor(i, 1);
    return buffer;
  });
  return {
    vao,
    update(i, data) { gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i]); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); },
    free() { buffers.forEach(b => gl.deleteBuffer(b)); gl.deleteVertexArray(vao); }
  };
}

const strip = (steps) => new Float32Array(Array.from({ length: steps + 1 }, (_, i) => [-1, i / steps, 1, i / steps]).flat());

// Petal rings: how many, length, width, cup (0 = flat, 1.5 = closed)
const KINDS = [
  { rings: [[15, 0.17, 0.026, 0.16]], heart: [0.062, 0] },                       // daisy
  { rings: [[8, 0.18, 0.062, 0.2]], heart: [0.046, 0] },                         // cosmos
  { rings: [[3, 0.2, 0.1, 0.92], [3, 0.19, 0.095, 1.08]], heart: [0, 1] },       // tulip
  { rings: [[5, 0.19, 0.105, 0.38]], heart: [0.05, 1] },                         // poppy
  { rings: [[13, 0.18, 0.036, 0.1], [9, 0.12, 0.034, 0.6]], heart: [0.03, 0] }   // dahlia
];
const hex = (c) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);

/**
 * back and front are canvases: the sky, and the grass with a clear background,
 * so the page can put words between them.
 */
export async function createMeadow(back, front, { onFail } = {}) {
  const options = { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' };
  const gl = front.getContext('webgl2', options);
  const skyGl = back.getContext('webgl2', { ...options, antialias: false });
  if (!gl || !skyGl) throw new Error('WebGL2 is not available');

  const programs = { blade: compile(gl, BLADE, PAINT), soil: compile(gl, SOIL, PAINT), petal: compile(gl, PETAL, PAINT), heart: compile(gl, HEART, HEART_PAINT), mote: compile(gl, MOTE, MOTE_PAINT) };
  const sky = compile(skyGl, SKY, SKY_PAINT);
  await Promise.all([built(gl, Object.values(programs)), built(skyGl, [sky])]);
  const skyMesh = mesh(skyGl, [[2, false, new Float32Array([-1, -1, 3, -1, -1, 3])]]);
  gl.enable(gl.DEPTH_TEST);

  const COLUMNS = 24;
  const ROWS = 40;
  const soilPoints = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLUMNS; c++) {
      const [x0, x1, y0, y1] = [c / COLUMNS * 2 - 1, (c + 1) / COLUMNS * 2 - 1, r / ROWS, (r + 1) / ROWS];
      soilPoints.push(x0, y0, x1, y0, x0, y1, x1, y0, x1, y1, x0, y1);
    }
  }
  const soil = mesh(gl, [[2, false, new Float32Array(soilPoints)]]);

  let mood = MOODS[moodNow()];
  let width = 0;
  let height = 0;
  let aspect = 0;
  let horizon = 0.12; // -1 bottom of the screen, 1 top
  let scale = 1;      // flowers are smaller on a narrow screen, so they do not hide the score
  let grass = null;
  let bladeCount = 0;
  let shown = 1;      // share of blades drawn; lowered on slow devices
  let sharpness = 1;
  let motes = null;
  let flowers = [];
  let stems = null;
  let petals = null;
  let hearts = null;
  let live = false;
  let frame = 0;
  let count = 0;
  let last = 0;
  let clock = 12;
  let slow = 0;
  const touch = { x: 0, w: 3, strength: 0, goal: 0 };

  const spread = (w) => aspect / LENS * w;

  function sow() {
    const next = random(7);
    bladeCount = Math.round(Math.min(17000, 7000 + aspect * 6200));
    const blades = new Float32Array(bladeCount * 4);
    const shapes = new Float32Array(bladeCount * 3);
    for (let i = 0; i < bladeCount; i++) {
      const w = 1.15 + (FAR - 6) * next() ** 1.9;
      blades.set([(next() * 2 - 1) * (spread(w) * 1.12 + 0.4), w, (0.34 + 0.36 * next() ** 1.5) * (1 + w * 0.012), next()], i * 4);
      shapes.set([(next() - 0.5) * 0.75, next(), 0.009 + next() * 0.009], i * 3);
    }
    grass?.free();
    grass = mesh(gl, [[2, false, strip(5)], [4, true, blades], [3, true, shapes]]);
    motes?.free();
    motes = mesh(gl, [[4, false, new Float32Array(Array.from({ length: 34 }, () => [(next() * 2 - 1) * spread(5), 0.7 + next() * 1.5, 2 + next() * 6, next()]).flat())]]);
  }

  /** Where each flower stands and what kind it is. Follows from its place in the list and its seed. */
  function plant() {
    const n = flowers.length;
    const order = flowers.map((_, i) => i);
    const next = random(91);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    flowers.forEach((f, i) => {
      const r = random(f.seed + 11);
      r();
      // Even columns across the view with rows of different depth, so they never pile up
      const across = n === 1 ? 0.35 : ((order[i] + 0.5) / n * 2 - 1) * 0.9 + (r() - 0.5) * 0.9 / n;
      f.w = 2.3 + ((order[i] * 0.618 + 0.2) % 1) * 3;
      f.x = across * (spread(f.w) - 0.12);
      f.height = aspect < 0.8 ? 0.52 + r() * 0.24 + (f.w - 2.3) * 0.05 : 0.56 + r() * 0.44 + (f.w - 2.3) * 0.05;
      f.phase = r();
      f.kind = KINDS[f.seed % KINDS.length];
    });
    // Tiny white clovers keep an untouched meadow friendly
    const small = Array.from({ length: Math.round(16 + aspect * 16) }, () => {
      const w = 2.4 + next() * 8;
      return { x: (next() * 2 - 1) * spread(w), w, height: 0.36 + next() * 0.24, phase: next(), rgb: [0.98, 0.97, 0.92], open: 1, goal: 1, kind: { rings: [[7, 0.05, 0.016, 0.2]], heart: [0.02, 0] } };
    });
    all = [...flowers, ...small];
    const flowerData = [];
    const petalData = [];
    for (const f of all) {
      for (const [ring, [number, length, wide, cup]] of f.kind.rings.entries()) {
        for (let k = 0; k < number; k++) {
          flowerData.push(f.x, f.w, f.height, f.phase);
          petalData.push((k + ring * 0.5) / number * Math.PI * 2, length, wide, cup);
        }
      }
    }
    petalCount = petalData.length / 4;
    petals?.free();
    petals = mesh(gl, [[2, false, strip(11)], [4, true, new Float32Array(flowerData)], [4, true, new Float32Array(petalData)], [4, true, new Float32Array(petalCount * 4)]]);
    hearts?.free();
    hearts = mesh(gl, [[4, false, new Float32Array(all.flatMap(f => [f.x, f.w, f.height, f.phase]))], [3, false, new Float32Array(all.length * 3)]]);
    stems?.free();
    stems = mesh(gl, [[2, false, strip(7)], [4, true, new Float32Array(all.length * 4)], [3, true, new Float32Array(all.flatMap(() => [0, 0.6, 0.0085]))]]);
    refresh();
  }
  let all = [];
  let petalCount = 0;

  /** Sends how open each flower is. */
  function refresh() {
    const tint = new Float32Array(petalCount * 4);
    let i = 0;
    for (const f of all) {
      const each = f.kind.rings.reduce((sum, [number]) => sum + number, 0);
      for (let k = 0; k < each; k++, i++) tint.set([...f.rgb, f.open], i * 4);
    }
    petals.update(3, tint);
    hearts.update(1, new Float32Array(all.flatMap(f => [f.kind.heart[0] * 2, f.kind.heart[1], f.open])));
    stems.update(1, new Float32Array(all.flatMap(f => [f.x, f.w, f.height * (1.12 - 0.12 * f.open), f.phase])));
  }

  function resize() {
    const box = front.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, box.width < 700 ? 1.75 : 1.4) * sharpness;
    width = front.width = Math.round(front.clientWidth * dpr);
    height = front.height = Math.round(front.clientHeight * dpr);
    back.width = Math.round(width / 2.2);
    back.height = Math.round(height / 2.2);
    const before = aspect;
    aspect = width / height;
    scale = Math.min(1, 0.36 + aspect * 0.52);
    horizon = aspect < 0.8 ? 0.17 : 0.12;
    if (Math.abs(before - aspect) > 0.04) { sow(); plant(); }
  }

  function paintWith({ program, set }, target = gl) {
    target.useProgram(program);
    set('uTime', clock);
    set('uAspect', aspect);
    set('uHorizon', horizon);
    return set;
  }
  function light(set, ...names) {
    const colours = { uRoot: mood.root, uTip: mood.tip, uHaze: mood.haze, uSun: mood.sun };
    set('uTouch', touch.strength);
    set('uTouchAt', touch.x, touch.w);
    names.forEach(n => set(n, ...colours[n]));
  }

  function draw() {
    if (!width) return;
    if (!live || count % 4 === 0) {
      skyGl.viewport(0, 0, back.width, back.height);
      const set = paintWith(sky, skyGl);
      set('uTop', ...mood.top); set('uMid', ...mood.mid); set('uLow', ...mood.low); set('uSun', ...mood.sun);
      skyGl.bindVertexArray(skyMesh.vao);
      skyGl.drawArrays(skyGl.TRIANGLES, 0, 3);
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const unit = height * 0.5 * LENS;

    light(paintWith(programs.soil), 'uRoot', 'uTip', 'uHaze');
    gl.bindVertexArray(soil.vao);
    gl.drawArrays(gl.TRIANGLES, 0, COLUMNS * ROWS * 6);

    const blade = paintWith(programs.blade);
    light(blade, 'uRoot', 'uTip', 'uHaze', 'uSun');
    blade('uTaper', 0);
    gl.bindVertexArray(grass.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 12, Math.round(bladeCount * shown));
    blade('uTaper', 0.8);
    gl.bindVertexArray(stems.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 16, all.length);

    const petal = paintWith(programs.petal);
    light(petal, 'uHaze', 'uSun');
    petal('uWarm', mood.warm);
    petal('uScale', scale);
    gl.bindVertexArray(petals.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 24, petalCount);

    const heart = paintWith(programs.heart);
    light(heart);
    heart('uUnit', unit);
    heart('uScale', scale);
    gl.bindVertexArray(hearts.vao);
    gl.drawArrays(gl.POINTS, 0, all.length);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    paintWith(programs.mote)('uUnit', unit);
    gl.bindVertexArray(motes.vao);
    gl.drawArrays(gl.POINTS, 0, 34);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  function step(now) {
    frame = requestAnimationFrame(step);
    if (now - last < MIN_FRAME - 4) return;
    const passed = Math.min(0.05, (now - last) / 1000);
    // A phone that cannot keep up gets less grass, then a softer picture
    slow = slow * 0.95 + (now - last > 27 ? 0.05 : 0);
    if (slow > 0.6 && count > 50) {
      slow = 0;
      count = 0;
      if (shown > 0.5) shown -= 0.25;
      else if (sharpness > 0.6) { sharpness -= 0.2; resize(); }
    }
    last = now;
    count++;
    clock += passed;
    touch.strength += (touch.goal - touch.strength) * Math.min(1, passed * 7);
    let moving = false;
    for (const f of flowers) {
      if (f.open === f.goal) continue;
      moving = true;
      f.speed = (f.speed || 0) + ((f.goal - f.open) * 26 - (f.speed || 0) * 6.4) * passed; // a soft spring
      f.open = Math.max(0, f.open + f.speed * passed);
      if (Math.abs(f.goal - f.open) < 0.002 && Math.abs(f.speed) < 0.02) { f.open = f.goal; f.speed = 0; }
    }
    if (moving) refresh();
    draw();
  }

  const lost = (e) => { e.preventDefault(); cancelAnimationFrame(frame); onFail?.(); };
  front.addEventListener('webglcontextlost', lost);
  back.addEventListener('webglcontextlost', lost);
  const observer = new ResizeObserver(() => { resize(); if (!live) draw(); });
  observer.observe(front);
  resize();

  return {
    /** list: [{ id, seed, color, open }], open from 0 (bud) to 1 (flower) */
    setFlowers(list) {
      const known = new Map(flowers.map(f => [f.id, f]));
      const same = list.length === flowers.length && list.every(f => known.has(f.id));
      flowers = list.map(f => {
        const old = known.get(f.id);
        return Object.assign(old || {}, { id: f.id, seed: f.seed, rgb: hex(f.color), goal: f.open, open: old && live ? old.open : f.open });
      });
      if (!aspect) return;
      if (same) refresh(); else plant();
      if (!live) draw();
    },
    /** Runs the wind, or holds one still picture. */
    setLive(on) {
      if (on === live) return;
      live = on;
      cancelAnimationFrame(frame);
      if (on) { last = performance.now(); frame = requestAnimationFrame(step); } else draw();
    },
    setMood(name) { mood = MOODS[name]; if (!live) draw(); },
    /** The grass parts under a finger or the pointer. Give screen fractions, or null to let go. */
    touch(x, y) {
      if (x === null) { touch.goal = 0; return; }
      const below = (horizon - (1 - 2 * y)) / LENS;
      const w = Math.min(9, Math.max(1.4, EYE * 0.72 / Math.max(0.05, below)));
      Object.assign(touch, { goal: below > -0.05 ? 1 : 0, x: (x * 2 - 1) * spread(w), w });
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      front.removeEventListener('webglcontextlost', lost);
      back.removeEventListener('webglcontextlost', lost);
    }
  };
}
