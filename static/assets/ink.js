// the ink water behind the main page. ported to plain JS from InkFieldBg.tsx of the blood
// website (MIT, Copyright (c) 2026 Anomaly). without WebGL2 the page shows its plain ground
(function () {
  const FEEL = { gain: 0.08, couple: 9, radius: 0.1, visc: 9, drag: 2.2, relax: 0.5, kick: 0.16, reach: 0.18, press: 0.5 };
  const GRID = 48;
  const PRESS_SLOTS = 4;
  const PULSE_SLOTS = 6;
  const PULSE_SECONDS = 2.5;
  const EMERGE_DELAY = 0.4;
  const EMERGE_SECONDS = 14;
  const PIXEL_BUDGET = 1.1e6;
  const DROP_KICK = 2.4;
  const PAGE_KICK = 1.55;

  const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

  const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uRes;      // canvas px
uniform float uScale;   // canvas px per CSS px
uniform float uTime, uEmerge, uStir;
uniform vec4 uPulses[6]; // xy = CSS px origin, z = age in seconds (< 0 inactive), w = strength
uniform vec2 uDrop;      // CSS px, where the hero drop sits
uniform sampler2D uNoise, uField;
out vec4 o;

const vec3 BG = vec3(19., 18., 17.) / 255.; // the ground of the panel, --secondary
const vec3 WINE = vec3(28., 7., 11.) / 255.; // ink.js's wine: barely there until the eye adjusts
const float UNIT = 900.;                     // CSS px per noise unit: ink.js's scale on a desktop screen
const float PULSE = 2.5;                     // seconds each click pulse takes to roll through the ink clouds

float fbm(vec2 p) {
  return texture(uNoise, p).r * .5
    + texture(uNoise, p * 2.07 + vec2(.31, .67)).g * .3
    + texture(uNoise, p * 4.13 + vec2(.83, .19)).b * .2;
}

void main() {
  vec2 view = uRes / uScale;
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;
  float U = min(view.x, view.y);
  float t = uTime;

  // The viscous field: zw is how far the ink here has been carried (U), xy how fast it moves.
  vec4 f = texture(uField, p / view);
  vec2 D = f.zw * U / (1. + length(f.zw) / .11);
  float crest = clamp(length(f.xy) / .28, 0., 1.) * .34;
  vec2 s = p / UNIT;
  // Printed: the murk's edges wobble a pixel or two, fixed to the page like #bs-ink on the type.
  vec2 wob = (vec2(texture(uNoise, s * 2.4).r, texture(uNoise, s * 2.4 + .5).g) - .5) * 3.8;

  // Stacking click & copy pulses anywhere in the hero: each wave physically warps/swirls the ink
  // plumes outward AND opens a lush organic fbm-fringed wine bloom right where the ink lands.
  vec2 pulseDisp = vec2(0.);
  float rawSwell = 0.;
  float dropBloom = 0.;
  for (int i = 0; i < 6; i++) {
    float age = uPulses[i].z;
    if (age < 0. || age >= PULSE) continue;
    float k = age / PULSE;
    vec2 dp = p - uPulses[i].xy;
    float dist = length(dp);
    vec2 dir = dp / max(dist, 1.0);
    float reach = (.015 + .66 * (1. - pow(1. - k, 2.0))) * UNIT;
    float band = (.09 + .18 * k) * UNIT;
    float warpN = (fbm(s * .85 + vec2(float(i) * .19, t * .018)) - .5) * 92.;
    float off = (dist + warpN - reach) / band;
    float w = exp(-off * off) * pow(1. - k, 1.35) * smoothstep(0., .08, k) * uPulses[i].w;
    vec2 tang = vec2(-dir.y, dir.x);
    pulseDisp += (dir * 54.0 + tang * (warpN * 0.24)) * w;
    rawSwell += w;
    // Localized organic ink-in-water drop right at the origin (strongest for COPIED strikes, w > 1).
    float bloomStr = max(0., uPulses[i].w - 0.95);
    if (bloomStr > 0.) {
      float rad = 36. + 175. * (1. - pow(1. - k, 2.4));
      float fringe = (fbm(s * 2.1 + vec2(float(i) * .37, -t * .025)) - .5) * 68.;
      float core = exp(-pow(max(0., dist + fringe) / rad, 2.0));
      dropBloom += core * smoothstep(0., .05, k) * pow(1. - k, 1.45) * bloomStr;
    }
  }
  // Soft saturation so rapid stacked clicks build luminous depth cleanly without clipping.
  float swell = 1. - exp(-rawSwell * 1.15);
  float bloom = 1. - exp(-dropBloom * 1.9);

  vec2 sq = (p - D - pulseDisp + wob) / UNIT;

  // Each region arrives on its own time (ink.js), then everything drifts on one slow flow.
  float a = clamp((texture(uNoise, s * .3 + vec2(.17, .53)).a * .75 + texture(uNoise, s * .7 + vec2(.6, .2)).r * .25 - .25) / .5, 0., 1.);
  float lc = smoothstep(a * .6, a * .6 + .4, uEmerge);
  vec2 flow = vec2(fbm(sq * .45 + vec2(t * .011, 0.)), fbm(sq * .45 + vec2(.5, .9) - vec2(0., t * .009))) - .5;

  // A few tall, soft plumes, the way ink sinks through still water, and silt in the water
  // between them. Large slow forms with swirled shores, never marbling.
  vec2 sp = sq * vec2(.3, .16);
  float m = texture(uNoise, sp + flow * .16 + vec2(t * .0009, -t * .0013)).r * .66
    + texture(uNoise, sp * 2.07 + flow * .22 + vec2(.31, .67 - t * .0021)).g * .26
    + texture(uNoise, sp * 4.13 + flow * .2 + vec2(.83, .19)).b * .08;
  // The drop is where the ink comes from: the water under and beside it is the most stained.
  vec2 sd = (p - uDrop - vec2(150., 190.)) / vec2(520., 430.);
  m += .17 * exp(-dot(sd, sd));
  float pool = smoothstep(.45, .75, m);
  float body = .8 + .2 * fbm(sq * 1.1 + flow * .4 + vec2(0., t * .004));
  float silt = .035 + .085 * smoothstep(.35, .8, fbm(sq * .35 + flow * .6 + vec2(-t * .003, t * .002)));
  float dens = (pool * body + silt) * pow(lc, .7);

  // The drop is the only light in the room; stirring the water or pulsing it lifts the clouds.
  vec2 rd = p - uDrop;
  float near = exp(-dot(rd, rd) / (.11 * UNIT * UNIT));
  float stir = clamp(length(D + pulseDisp * .5) / (.025 * U), 0., 1.);

  dens *= .62 + .58 * near + .34 * stir + crest * .5 + .2 * uStir * near + .68 * swell;
  dens = clamp(dens + crest * .05 + bloom * .58, 0., 1.);
  vec3 col = mix(BG, WINE, dens);
  // Subtle crimson warmth inside the fluid plumes and the organic COPIED ink bloom.
  col += vec3(28., 4., 8.) / 255. * swell * smoothstep(.05, .48, dens);
  col += vec3(72., 10., 20.) / 255. * bloom * (.35 + .65 * smoothstep(.08, .62, dens));

  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  col += (ign - .5) / 255. * smoothstep(0., .04, dens);
  o = vec4(col, 1.);
}`;

  // seeded tileable value noise in four channels: each visit is identical
  function noise(size, cells) {
    const out = new Uint8Array(size * size * 4);
    let seed = 0x9e3779b9;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    for (let c = 0; c < 4; c++) {
      const lattice = Array.from({ length: cells * cells }, random);
      const at = (x, y) => lattice[(y % cells) * cells + (x % cells)];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const gx = (x / size) * cells, gy = (y / size) * cells;
          const ix = Math.floor(gx), iy = Math.floor(gy);
          const fx = ease(gx - ix), fy = ease(gy - iy);
          const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
          const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
          out[(y * size + x) * 4 + c] = Math.round((top + (bottom - top) * fy) * 255);
        }
      }
    }
    return out;
  }

  // a 48x48 grid of a thick fluid. each cell holds: vx, vy (U/s), dx, dy (U), rows from the top
  const state = new Float32Array(GRID * GRID * 4);
  const prev = new Float32Array(GRID * GRID * 4);
  const pushes = new Float32Array(PRESS_SLOTS * 4);
  const here = [0, 0, 0, 0], near = [0, 0, 0, 0], mean = [0, 0, 0, 0];
  const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function sample(x, y, out) {
    x = Math.min(Math.max(x, 0), GRID - 1);
    y = Math.min(Math.max(y, 0), GRID - 1);
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const x1 = Math.min(x0 + 1, GRID - 1), y1 = Math.min(y0 + 1, GRID - 1);
    const fx = x - x0, fy = y - y0;
    const a = (y0 * GRID + x0) * 4, b = (y0 * GRID + x1) * 4, c = (y1 * GRID + x0) * 4, d = (y1 * GRID + x1) * 4;
    for (let k = 0; k < 4; k++) {
      const top = prev[a + k] + (prev[b + k] - prev[a + k]) * fx;
      const bot = prev[c + k] + (prev[d + k] - prev[c + k]) * fx;
      out[k] = top + (bot - top) * fy;
    }
  }

  function step(dt, vw, vh, seg, hand, count) {
    prev.set(state);
    const U = Math.min(vw, vh), cw = vw / GRID, ch = vh / GRID;
    const visc = 1 - Math.exp(-dt * FEEL.visc), drag = Math.exp(-dt * FEEL.drag), relax = Math.exp(-dt * FEEL.relax);
    const abx = seg[2] - seg[0], aby = seg[3] - seg[1], ab2 = Math.max(abx * abx + aby * aby, 1e-4);
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const o = (j * GRID + i) * 4;
        const px = (i + 0.5) * cw, py = (j + 0.5) * ch;
        // go back one step along the flow, then blur toward the neighbours
        const bx = i - ((prev[o] * U) / cw) * dt, by = j - ((prev[o + 1] * U) / ch) * dt;
        sample(bx, by, here);
        mean.fill(0);
        for (const [dx, dy] of SIDES) {
          sample(bx + dx, by + dy, near);
          for (let k = 0; k < 4; k++) mean[k] += near[k] * 0.25;
        }
        let vx = (here[0] + (mean[0] - here[0]) * visc) * drag;
        let vy = (here[1] + (mean[1] - here[1]) * visc) * drag;
        const ddx = here[2] + (mean[2] - here[2]) * visc * 0.5;
        const ddy = here[3] + (mean[3] - here[3]) * visc * 0.5;
        // the hand pulls what it touches along the path it moved
        if (hand[3] > 0) {
          const apx = px - seg[0], apy = py - seg[1];
          const tt = Math.min(Math.max((apx * abx + apy * aby) / ab2, 0), 1);
          const cx = (apx - abx * tt) / U, cy = (apy - aby * tt) / U;
          const w = Math.exp(-(cx * cx + cy * cy) / (hand[2] * hand[2])) * hand[3];
          vx += (hand[0] - vx) * w;
          vy += (hand[1] - vy) * w;
        }
        // a press pushes outward
        for (let p = 0; p < count; p++) {
          const q = p * 4;
          const rx = (px - pushes[q]) / U, ry = (py - pushes[q + 1]) / U;
          const r = Math.hypot(rx, ry), x = r / pushes[q + 2];
          const g = (x * Math.exp(-x * x) * 2.33 * pushes[q + 3]) / Math.max(r, 1e-4);
          vx += rx * g;
          vy += ry * g;
        }
        state[o] = vx;
        state[o + 1] = vy;
        state[o + 2] = (ddx + vx * dt) * relax;
        state[o + 3] = (ddy + vy * dt) * relax;
      }
    }
  }

  const box = document.querySelector(".ink-field");
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!box || !gl) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  box.appendChild(canvas);
  const u = (n) => gl.getUniformLocation(prog, n);
  const loc = { res: u("uRes"), scale: u("uScale"), time: u("uTime"), emerge: u("uEmerge"), drop: u("uDrop"), pulses: u("uPulses[0]") };

  function texture(unit, wrap) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  }
  texture(0, gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 128, 128, 0, gl.RGBA, gl.UNSIGNED_BYTE, noise(128, 8));
  // the field stays the active texture, so upload() needs no bind
  texture(1, gl.CLAMP_TO_EDGE);
  const upload = () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, GRID, GRID, 0, gl.RGBA, gl.FLOAT, state);
  upload();
  gl.uniform1i(u("uNoise"), 0);
  gl.uniform1i(u("uField"), 1);

  const icon = document.querySelector(".lockup-drop");
  let cssW = 1, cssH = 1, scale = 1, drop = [0, 0], clock = 0;
  function fit() {
    cssW = Math.max(1, box.clientWidth);
    cssH = Math.max(1, box.clientHeight);
    scale = Math.min(Math.min(devicePixelRatio || 1, 2) * 0.5, Math.sqrt(PIXEL_BUDGET / (cssW * cssH)));
    canvas.width = Math.round(cssW * scale);
    canvas.height = Math.round(cssH * scale);
    const b = box.getBoundingClientRect(), r = icon.getBoundingClientRect();
    drop = [r.left - b.left + r.width / 2, r.top - b.top + r.height * 0.62];
  }

  const pulses = Array.from({ length: PULSE_SLOTS }, () => ({ x: 0, y: 0, at: -99, strength: 0 }));
  const pulseData = new Float32Array(PULSE_SLOTS * 4);
  let cursor = 0;

  function draw() {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(loc.res, canvas.width, canvas.height);
    gl.uniform1f(loc.scale, scale);
    gl.uniform1f(loc.time, clock);
    const x = Math.min(Math.max((clock - EMERGE_DELAY) / EMERGE_SECONDS, 0), 1);
    gl.uniform1f(loc.emerge, 1 - (1 - x) ** 2.4);
    gl.uniform2f(loc.drop, drop[0], drop[1]);
    pulses.forEach((p, i) => {
      const age = clock - p.at, live = p.at >= 0 && age < PULSE_SECONDS;
      pulseData.set([p.x, p.y, live ? age : -1, live ? p.strength : 0], i * 4);
    });
    gl.uniform4fv(loc.pulses, pulseData);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  fit();
  new ResizeObserver(() => { fit(); draw(); }).observe(box);
  if (reduce) {
    clock = 40;
    draw();
    canvas.dataset.shown = "";
    return;
  }

  const pointer = { tx: 0, ty: 0, live: false, fresh: false, presence: 0 };
  const hand = { x: 0, y: 0, vx: 0, vy: 0 };
  const presses = [];
  const local = (e) => {
    const b = box.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  addEventListener("pointermove", (e) => {
    [pointer.tx, pointer.ty] = local(e);
    if (!pointer.live) pointer.live = pointer.fresh = true;
  }, { passive: true });
  addEventListener("pointerdown", (e) => {
    const [x, y] = local(e);
    if (y < 0 || y > cssH) return;
    const onDrop = e.target instanceof Element && e.target.closest(".lockup-drop");
    const [px, py] = onDrop ? drop : [x, y];
    pulses[cursor] = { x: px, y: py, at: clock, strength: onDrop ? 1 : 0.85 };
    cursor = (cursor + 1) % PULSE_SLOTS;
    presses.push({ x: px, y: py, at: clock, rate: (FEEL.kick * (onDrop ? DROP_KICK : PAGE_KICK) * Math.PI) / (2 * FEEL.press) });
    if (presses.length > PRESS_SLOTS) presses.shift();
    Object.assign(pointer, { tx: x, ty: y, live: true, fresh: true });
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { pointer.live = false; });

  const seg = [0, 0, 0, 0], pull = [0, 0, FEEL.radius, 0];
  function stir(dt) {
    pointer.presence += ((pointer.live ? 1 : 0) - pointer.presence) * (1 - Math.exp(-dt * 2.5));
    const U = Math.min(cssW, cssH);
    if (pointer.fresh) {
      Object.assign(hand, { x: pointer.tx, y: pointer.ty, vx: 0, vy: 0 });
      pointer.fresh = false;
    }
    const k = 1 - Math.exp(-dt / 0.06);
    hand.vx += ((pointer.tx - hand.x) / dt / U - hand.vx) * k;
    hand.vy += ((pointer.ty - hand.y) / dt / U - hand.vy) * k;
    const cap = Math.min(1, 3 / Math.max(Math.hypot(hand.vx, hand.vy), 1e-6));
    seg[0] = hand.x; seg[1] = hand.y; seg[2] = pointer.tx; seg[3] = pointer.ty;
    hand.x = pointer.tx;
    hand.y = pointer.ty;
    pull[0] = hand.vx * cap * FEEL.gain;
    pull[1] = hand.vy * cap * FEEL.gain;
    pull[3] = pointer.presence * (1 - Math.exp(-dt * FEEL.couple));
    while (presses.length && clock - presses[0].at > FEEL.press) presses.shift();
    presses.forEach((p, i) => pushes.set([p.x, p.y, FEEL.reach, p.rate * Math.sin((Math.PI * (clock - p.at)) / FEEL.press) * dt], i * 4));
    step(dt, cssW, cssH, seg, pull, presses.length);
    upload();
  }

  let raf = 0, last = 0, visible = true;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(Math.max((now - last) / 1000, 0), 1 / 20) : 0;
    last = now;
    clock += dt;
    if (dt > 0) stir(dt);
    draw();
  }
  function run() {
    cancelAnimationFrame(raf);
    last = 0;
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; run(); }).observe(box);
  document.addEventListener("visibilitychange", run);
  requestAnimationFrame(() => { canvas.dataset.shown = ""; });
})();
