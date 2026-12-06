import { useEffect, useRef } from "react";
import {
  Application,
  Container,
  Graphics,
  Mesh,
  MeshGeometry,
  Shader,
  Texture,
  UniformGroup,
} from "pixi.js";
import type { Buffer } from "pixi.js";

const SURFACE_SEGMENTS = 96;
const TAU = Math.PI * 2;

interface WaveComponent {
  cycles: number;
  speed: number;
  weight: number;
  phase: number;
}

const WAVE_COMPONENTS: WaveComponent[] = [
  { cycles: 1.35, speed: 0.62, weight: 0.48, phase: 0.5 },
  { cycles: 0.62, speed: -0.31, weight: 0.3, phase: 1.9 },
  { cycles: 2.4, speed: 0.95, weight: 0.22, phase: 3.1 },
];

const VERT_SRC = `
attribute vec2 aPosition;
attribute vec2 aUV;
uniform mat3 uProjectionMatrix;
varying vec2 vUv;
void main() {
  vUv = aUV;
  gl_Position = vec4(uProjectionMatrix * vec3(aPosition, 1.0), 1.0);
}`;

const FRAG_SRC = `
precision mediump float;
varying vec2 vUv;
uniform vec4 uColorA;
uniform vec4 uColorB;
uniform float uTime;

void main() {
  float depth = clamp(vUv.y, 0.0, 1.0);
  vec4 c = mix(uColorB, uColorA, pow(1.0 - depth, 0.88));
  float crest = smoothstep(0.075, 0.0, depth);
  c.rgb += vec3(0.68, 0.85, 0.92) * crest * 0.2;
  float glint = smoothstep(0.55, 0.0, depth) * (0.5 + 0.5 * sin(vUv.x * 40.0 + uTime * 0.85));
  c.a += glint * 0.032;
  gl_FragColor = vec4(c.rgb * c.a, c.a);
}`;

interface KoiPalette {
  body: number;
  highlight: number;
  fin: number;
  spot: number;
  eye: number;
}

interface FishSpec {
  lane: number; // initial horizontal offset -1..1
  size: number; // relative length multiplier
  frac: number; // depth fraction inside water column
  speed: number;
  phase: number;
  alpha: number;
  threshold: number;
  palette: KoiPalette;
}

const FISH_SPECS: FishSpec[] = [
  {
    // Foreground Kohaku koi — Nord Aurora terracotta + warm pearl highlight
    lane: -0.28,
    size: 0.86,
    frac: 0.46,
    speed: 0.78,
    phase: 1.1,
    alpha: 0.86,
    threshold: 0.08,
    palette: {
      body: 0xd48367,
      highlight: 0xf4dfd2,
      fin: 0xe6a68c,
      spot: 0xb85d45,
      eye: 0x2b303b,
    },
  },
  {
    // Mid-depth gilded koi — warm Nord amber-gold
    lane: 0.34,
    size: 0.72,
    frac: 0.68,
    speed: 0.96,
    phase: 3.7,
    alpha: 0.72,
    threshold: 0.25,
    palette: {
      body: 0xe2b174,
      highlight: 0xf8ead2,
      fin: 0xedc896,
      spot: 0xc97b52,
      eye: 0x2b303b,
    },
  },
  {
    // Upper-mid sunset koi — coral apricot
    lane: -0.1,
    size: 0.78,
    frac: 0.34,
    speed: 0.88,
    phase: 2.3,
    alpha: 0.78,
    threshold: 0.5,
    palette: {
      body: 0xde9172,
      highlight: 0xf7e4d8,
      fin: 0xebb198,
      spot: 0xc4694e,
      eye: 0x2b303b,
    },
  },
  {
    // Deep submerged koi — soft smoked terracotta for atmospheric depth
    lane: 0.18,
    size: 0.64,
    frac: 0.82,
    speed: 1.12,
    phase: 5.2,
    alpha: 0.56,
    threshold: 0.74,
    palette: {
      body: 0xbe745e,
      highlight: 0xe0aa94,
      fin: 0xd18e78,
      spot: 0x995342,
      eye: 0x2b303b,
    },
  },
];

interface FishSim {
  gfx: Graphics;
  spec: FishSpec;
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number; // smoothed swimming angle in radians
  swimPhase: number;
  turnTargetDir: number; // +1 right, -1 left
  baseSpeed: number;
}

interface Snap {
  waterLevel: number;
  running: boolean;
  paused: boolean;
  completedPoints: number;
}

interface WaterSim {
  app: Application;
  host: HTMLDivElement;
  circleMask: Graphics;
  water: Mesh<MeshGeometry, Shader>;
  pos: Float32Array;
  posBuf: Buffer;
  uniforms: UniformGroup;
  fishLayer: Container;
  fishes: FishSim[];
  w: number;
  h: number;
  R: number;
  cx: number;
  cy: number;
  time: number;
  cur: number;
  vel: number;
  amp: number;
  rippleE: number;
  rippleT: number;
  lastCompleted: number;
  reduced: boolean;
  snap: Snap;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function surfaceYAt(s: WaterSim, x: number): number {
  const base = s.h - s.cur * s.h;
  let y = base;
  if (s.amp > 0.0005) {
    for (const c of WAVE_COMPONENTS) {
      y +=
        s.amp *
        c.weight *
        Math.sin((c.cycles * TAU * x) / Math.max(1, s.w) + c.speed * s.time + c.phase);
    }
  }
  if (s.rippleE > 0.0005) {
    const d = (x - s.cx) / Math.max(1, s.R);
    const env = Math.exp(-(d * d) / 0.28);
    y += s.rippleE * 4.5 * env * Math.sin(9 * s.rippleT - 6 * d);
  }
  return Math.max(-8, Math.min(s.h - 1.5, y));
}

function buildGeometry(s: WaterSim): void {
  const n = SURFACE_SEGMENTS;
  const vertexCount = (n + 1) * 2;
  const pos = new Float32Array(vertexCount * 2);
  const uvs = new Float32Array(vertexCount * 2);
  const idx = new Uint32Array(n * 6);

  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const top = i * 2;
    const bottom = (n + 1 + i) * 2;
    uvs[top] = u;
    uvs[top + 1] = 0;
    uvs[bottom] = u;
    uvs[bottom + 1] = 1;
  }
  for (let i = 0; i < n; i++) {
    const o = i * 6;
    const t0 = i;
    const b0 = n + 1 + i;
    const t1 = i + 1;
    const b1 = n + 2 + i;
    idx[o] = t0;
    idx[o + 1] = b0;
    idx[o + 2] = t1;
    idx[o + 3] = t1;
    idx[o + 4] = b0;
    idx[o + 5] = b1;
  }

  const geometry = new MeshGeometry({ positions: pos, uvs, indices: idx });
  s.pos = pos;
  s.posBuf = geometry.getAttribute("aPosition").buffer;

  const shader = Shader.from({
    gl: { vertex: VERT_SRC, fragment: FRAG_SRC },
    resources: { uniforms: s.uniforms },
  });

  const water = new Mesh({ geometry, shader, texture: Texture.WHITE });
  water.blendMode = "normal";
  s.water = water;
}

function applyCircleMask(s: WaterSim): void {
  s.circleMask.clear().circle(s.cx, s.cy, s.R).fill(0xffffff);
}

/**
 * Draws a sleek, spine-articulated Japanese koi facing +X around origin (0, 0),
 * with traveling sinusoidal body wave, translucent veil tail, and feathering pectoral fins.
 */
function drawKoi(
  g: Graphics,
  len: number,
  swimPhase: number,
  palette: KoiPalette,
  reduced: boolean,
): void {
  g.clear();

  // Spine segments from nose (t=0) to tail base (t=1)
  const segCount = 7;
  const halfLen = len * 0.42;
  const spineX: number[] = [];
  const spineY: number[] = [];
  const widths: number[] = [];

  // Elegant koi width profile (broad rounded shoulders, sleek tapering tail)
  const profile = [0.02, 0.145, 0.185, 0.16, 0.115, 0.068, 0.032, 0.018];
  const waveAmp = reduced ? 0 : len * 0.075;

  for (let i = 0; i <= segCount; i++) {
    const t = i / segCount;
    const x = halfLen - t * (len * 0.72);
    // Traveling wave grows smoothly toward the tail
    const sway = Math.sin(swimPhase - t * 2.55) * waveAmp * (0.12 + t * t * 1.15);
    spineX.push(x);
    spineY.push(sway);
    widths.push(profile[i] * len);
  }

  // Compute left/right contour points along the curved spine
  const leftX: number[] = [];
  const leftY: number[] = [];
  const rightX: number[] = [];
  const rightY: number[] = [];

  for (let i = 0; i <= segCount; i++) {
    const prev = Math.max(0, i - 1);
    const next = Math.min(segCount, i + 1);
    const dx = spineX[prev] - spineX[next];
    const dy = spineY[prev] - spineY[next];
    const mag = Math.hypot(dx, dy) || 1;
    const nx = -dy / mag;
    const ny = dx / mag;
    const w = widths[i];
    leftX.push(spineX[i] + nx * w);
    leftY.push(spineY[i] + ny * w);
    rightX.push(spineX[i] - nx * w);
    rightY.push(spineY[i] - ny * w);
  }

  // 1. Translucent sweeping pectoral fins (fluttering gently with swimPhase)
  const finAnchor = 2;
  const finFlutter = reduced ? 0 : Math.sin(swimPhase - 0.6) * 0.18;
  const finLen = len * 0.25;
  const finSpread = len * 0.22;

  // Upper pectoral fin
  g.moveTo(leftX[finAnchor] + len * 0.03, leftY[finAnchor])
    .quadraticCurveTo(
      leftX[finAnchor] - finLen * 0.25,
      leftY[finAnchor] + finSpread * (1.05 + finFlutter),
      leftX[finAnchor] - finLen,
      leftY[finAnchor] + finSpread * (0.72 + finFlutter),
    )
    .quadraticCurveTo(
      leftX[finAnchor] - finLen * 0.55,
      leftY[finAnchor] + finSpread * 0.25,
      leftX[finAnchor + 1],
      leftY[finAnchor + 1],
    )
    .closePath()
    .fill({ color: palette.fin, alpha: 0.42 });

  // Lower pectoral fin
  g.moveTo(rightX[finAnchor] + len * 0.03, rightY[finAnchor])
    .quadraticCurveTo(
      rightX[finAnchor] - finLen * 0.25,
      rightY[finAnchor] - finSpread * (1.05 - finFlutter),
      rightX[finAnchor] - finLen,
      rightY[finAnchor] - finSpread * (0.72 - finFlutter),
    )
    .quadraticCurveTo(
      rightX[finAnchor] - finLen * 0.55,
      rightY[finAnchor] - finSpread * 0.25,
      rightX[finAnchor + 1],
      rightY[finAnchor + 1],
    )
    .closePath()
    .fill({ color: palette.fin, alpha: 0.42 });

  // 2. Flowing silk butterfly veil tail (trails with phase lag behind peduncle)
  const tailBaseX = spineX[segCount];
  const tailBaseY = spineY[segCount];
  const tailMidWave = reduced ? 0 : Math.sin(swimPhase - 3.35) * waveAmp * 1.55;
  const tailTipWave = reduced ? 0 : Math.sin(swimPhase - 4.15) * waveAmp * 1.95;
  const tailLen = len * 0.36;
  const tailFork = len * 0.19;

  // Sheer outer veil tail
  g.moveTo(tailBaseX, tailBaseY)
    .quadraticCurveTo(
      tailBaseX - tailLen * 0.48,
      tailBaseY + tailMidWave + tailFork * 0.85,
      tailBaseX - tailLen,
      tailBaseY + tailTipWave + tailFork,
    )
    .quadraticCurveTo(
      tailBaseX - tailLen * 0.62,
      tailBaseY + tailMidWave * 0.9,
      tailBaseX - tailLen * 0.7,
      tailBaseY + tailMidWave,
    )
    .quadraticCurveTo(
      tailBaseX - tailLen * 0.62,
      tailBaseY + tailMidWave * 0.9,
      tailBaseX - tailLen,
      tailBaseY + tailTipWave - tailFork,
    )
    .quadraticCurveTo(
      tailBaseX - tailLen * 0.48,
      tailBaseY + tailMidWave - tailFork * 0.85,
      tailBaseX,
      tailBaseY,
    )
    .closePath()
    .fill({ color: palette.fin, alpha: 0.56 });

  // 3. Sleek koi body contour
  g.moveTo(spineX[0] + len * 0.03, spineY[0]);
  for (let i = 1; i <= segCount; i++) {
    const prevX = i === 1 ? spineX[0] + len * 0.02 : leftX[i - 1];
    const prevY = i === 1 ? spineY[0] : leftY[i - 1];
    const midX = (prevX + leftX[i]) * 0.5;
    const midY = (prevY + leftY[i]) * 0.5;
    g.quadraticCurveTo(prevX, prevY, midX, midY);
  }
  g.lineTo(tailBaseX, tailBaseY);
  for (let i = segCount; i >= 1; i--) {
    const nextX = i === 1 ? spineX[0] + len * 0.02 : rightX[i - 1];
    const nextY = i === 1 ? spineY[0] : rightY[i - 1];
    const midX = (rightX[i] + nextX) * 0.5;
    const midY = (rightY[i] + nextY) * 0.5;
    g.quadraticCurveTo(rightX[i], rightY[i], midX, midY);
  }
  g.closePath().fill({ color: palette.body, alpha: 0.96 });

  // 4. Subtle Kohaku organic saddle marking on the back
  g.ellipse(spineX[2] - len * 0.01, spineY[2], len * 0.11, widths[2] * 0.58)
    .fill({ color: palette.spot, alpha: 0.42 });

  // 5. Pearlescent dorsal highlight ribbon along the curving spine
  g.moveTo(spineX[1], spineY[1]);
  for (let i = 2; i <= segCount - 1; i++) {
    g.lineTo(spineX[i], spineY[i]);
  }
  g.stroke({ color: palette.highlight, width: Math.max(1, len * 0.065), alpha: 0.55, cap: "round" });

  // 6. Delicate translucent dorsal fin shimmer
  g.moveTo(spineX[2], spineY[2])
    .quadraticCurveTo(
      spineX[4],
      spineY[4] + (reduced ? 0 : Math.sin(swimPhase - 1.6) * waveAmp * 0.9),
      spineX[5],
      spineY[5],
    )
    .stroke({ color: palette.highlight, width: Math.max(0.8, len * 0.045), alpha: 0.48, cap: "round" });

  // 7. Subtle refined eyes near the rounded nose
  const eyeR = Math.max(0.75, len * 0.026);
  const eyeOffset = widths[1] * 0.52;
  g.circle(spineX[1] + len * 0.015, spineY[1] + eyeOffset, eyeR)
    .fill({ color: palette.eye, alpha: 0.65 });
  g.circle(spineX[1] + len * 0.015, spineY[1] - eyeOffset, eyeR)
    .fill({ color: palette.eye, alpha: 0.65 });
}

function placeFish(s: WaterSim): void {
  for (const f of s.fishes) {
    f.baseSpeed = f.spec.speed * s.w * 0.075;
    if (f.x <= 0 || f.x >= s.w) {
      f.x = s.cx + f.spec.lane * s.R * 0.72;
    }
    const column = Math.max(10, s.cur * s.h);
    if (f.y <= 0 || f.y >= s.h) {
      f.y = s.h - column + f.spec.frac * column;
    }
  }
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= TAU;
  while (r < -Math.PI) r += TAU;
  return r;
}

function updateFish(s: WaterSim, dt: number): void {
  const column = s.cur * s.h;
  const motion = s.reduced ? 0.1 : 1;

  for (const f of s.fishes) {
    const spec = f.spec;
    const fade = smoothstep(spec.threshold - 0.08, spec.threshold + 0.05, s.cur);
    if (fade <= 0.003 || column < 6) {
      f.gfx.visible = false;
      continue;
    }

    const len = spec.size * s.w * 0.135;
    f.gfx.visible = true;
    f.gfx.alpha = spec.alpha * fade;

    const surfMean = s.h - column;
    const targetY =
      surfMean +
      spec.frac * column +
      Math.sin(s.time * 0.65 * motion + spec.phase * 2.1) * Math.min(6, column * 0.12) * motion;

    // Respect the circular vessel chord at the fish's current vertical position
    const dyFromCenter = f.y - s.cy;
    const chordHalf = Math.sqrt(Math.max(16, s.R * s.R - dyFromCenter * dyFromCenter));
    const margin = len * 0.58 + 6;
    const minX = Math.max(margin, s.cx - Math.max(10, chordHalf - margin));
    const maxX = Math.min(s.w - margin, s.cx + Math.max(10, chordHalf - margin));

    // Gently steer away from the curved glass wall instead of snapping 180 deg
    if (f.x > maxX - len * 0.35) {
      f.turnTargetDir = -1;
    } else if (f.x < minX + len * 0.35) {
      f.turnTargetDir = 1;
    }

    const speedMod = s.snap.running ? 1.05 : s.snap.paused ? 0.45 : 0.72;
    const desiredVx = f.turnTargetDir * f.baseSpeed * speedMod * motion;
    const desiredVy = (targetY - f.y) * 1.15 * motion;

    // Smooth steering acceleration for graceful curved turns
    const steerRate = 1 - Math.exp(-dt * 2.4);
    f.vx += (desiredVx - f.vx) * steerRate;
    f.vy += (desiredVy - f.vy) * (1 - Math.exp(-dt * 2.0));

    f.x += f.vx * dt;
    f.y += f.vy * dt;

    // Keep safely inside the water surface and circular floor
    const surfAt = surfaceYAt(s, f.x);
    const minY = surfAt + len * 0.28;
    const maxY = s.h - len * 0.24;
    if (f.y < minY) f.y = minY;
    if (f.y > maxY) f.y = maxY;
    if (f.x < minX) f.x = minX;
    if (f.x > maxX) f.x = maxX;

    // Smoothly align heading to velocity vector (curves cleanly through turns!)
    const speedMag = Math.hypot(f.vx, f.vy);
    if (speedMag > 0.25) {
      const targetAngle = Math.atan2(f.vy, f.vx);
      const diff = normalizeAngle(targetAngle - f.heading);
      f.heading = normalizeAngle(f.heading + diff * (1 - Math.exp(-dt * 5.2)));
    }

    // Tail undulation speeds up naturally when accelerating/turning
    const strokeRate = (2.8 + (speedMag / Math.max(1, f.baseSpeed)) * 2.4) * motion;
    f.swimPhase += dt * strokeRate;

    drawKoi(f.gfx, len, f.swimPhase, spec.palette, s.reduced);
    f.gfx.x = f.x;
    f.gfx.y = f.y;
    f.gfx.rotation = f.heading;
  }
}

function fireRipple(s: WaterSim): void {
  s.rippleE = 1;
  s.rippleT = 0;
  const delta = Math.abs(s.snap.waterLevel - s.cur);
  const dir = Math.sign(s.snap.waterLevel - s.cur) || 1;
  s.vel += Math.min(0.6, delta * 3.2) * dir;
}

function updateWater(s: WaterSim): void {
  const { w, h } = s;
  const n = SURFACE_SEGMENTS;
  const step = w / n;
  for (let i = 0; i <= n; i++) {
    const x = i * step;
    const y = surfaceYAt(s, x);
    const top = i * 2;
    const bottom = (n + 1 + i) * 2;
    s.pos[top] = x;
    s.pos[top + 1] = y;
    s.pos[bottom] = x;
    s.pos[bottom + 1] = h;
  }
  s.posBuf.update();
}

function tick(s: WaterSim, dt: number): void {
  s.time += dt;
  const snap = s.snap;

  if (snap.completedPoints > s.lastCompleted) {
    s.lastCompleted = snap.completedPoints;
    fireRipple(s);
  }

  if (s.reduced) {
    s.cur = snap.waterLevel;
    s.vel = 0;
    s.amp = 0;
    s.rippleE = 0;
  } else {
    if (s.cur > 1) {
      s.cur = 1;
      if (s.vel > 0) s.vel = 0;
    }
    if (s.cur < 0) {
      s.cur = 0;
      if (s.vel < 0) s.vel = 0;
    }
    const k = 34;
    const c = 2 * 0.72 * Math.sqrt(k);
    const acc = k * (snap.waterLevel - s.cur) - c * s.vel;
    s.vel += acc * dt;
    s.cur += s.vel * dt;
    s.cur = Math.max(0, Math.min(1, s.cur));

    const ampTarget = snap.running ? 2.4 : snap.paused ? 0.5 : 0.22;
    s.amp += (ampTarget - s.amp) * (1 - Math.exp(-dt * 1.6));

    if (s.rippleE > 0.001) {
      s.rippleE *= Math.exp(-dt * 2.0);
      s.rippleT += dt;
    } else {
      s.rippleE = 0;
    }
  }

  s.water.visible = s.cur > 0.002;
  updateWater(s);
  updateFish(s, dt);
  s.uniforms.uniforms.uTime = s.time;
  s.uniforms.update();
}

function destroySim(s: WaterSim): void {
  try {
    s.app.destroy(true, { children: true });
  } catch {
    s.app.destroy();
  }
}

async function createWaterSim(host: HTMLDivElement, snap: Snap): Promise<WaterSim> {
  const size = Math.max(1, host.clientWidth || 1);
  const app = new Application();
  await app.init({
    width: size,
    height: size,
    backgroundAlpha: 0,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
    powerPreference: "high-performance",
    preference: "webgl",
  });

  const canvas = app.canvas;
  canvas.style.position = "absolute";
  canvas.style.top = "0";
  canvas.style.left = "0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  host.appendChild(canvas);

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const w = size;
  const h = size;
  const R = size / 2;
  const cx = size / 2;
  const cy = size / 2;

  // Nord frost water gradient (#88c0d0 surface -> #476e91 deep)
  const uniforms = new UniformGroup({
    uColorA: { value: new Float32Array([0.53, 0.75, 0.82, 0.34]), type: "vec4<f32>" },
    uColorB: { value: new Float32Array([0.28, 0.43, 0.57, 0.5]), type: "vec4<f32>" },
    uTime: { value: 0, type: "f32" },
  });

  const circleMask = new Graphics();
  const root = new Container();
  const fishLayer = new Container();

  const s: WaterSim = {
    app,
    host,
    circleMask,
    water: null as unknown as Mesh,
    pos: new Float32Array(0),
    posBuf: null as unknown as Buffer,
    uniforms,
    fishLayer,
    fishes: [],
    w,
    h,
    R,
    cx,
    cy,
    time: 0,
    cur: snap.waterLevel,
    vel: 0,
    amp: reduced ? 0 : 0.22,
    rippleE: 0,
    rippleT: 0,
    lastCompleted: snap.completedPoints,
    reduced,
    snap,
  };

  buildGeometry(s);

  root.addChild(circleMask);
  root.addChild(fishLayer);
  root.addChild(s.water);
  root.mask = circleMask;

  for (let i = 0; i < FISH_SPECS.length; i++) {
    const spec = FISH_SPECS[i];
    const gfx = new Graphics();
    const dir = i % 2 === 0 ? 1 : -1;
    const f: FishSim = {
      gfx,
      spec,
      x: cx + spec.lane * R * 0.72,
      y: h - Math.max(12, snap.waterLevel * h) * (1 - spec.frac),
      vx: dir * spec.speed * w * 0.06,
      vy: 0,
      heading: dir === 1 ? 0 : Math.PI,
      swimPhase: spec.phase * 2,
      turnTargetDir: dir,
      baseSpeed: spec.speed * w * 0.075,
    };
    s.fishes.push(f);
    fishLayer.addChild(gfx);
  }

  applyCircleMask(s);
  placeFish(s);
  updateWater(s);
  updateFish(s, 0);

  app.stage.addChild(root);
  app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS / 1000, 0.05);
    tick(s, dt);
  });

  let destroyed = false;
  const observer = new ResizeObserver(() => {
    if (destroyed || !app.renderer) return;
    const width = Math.max(1, host.clientWidth || 1);
    if (width === s.w) return;
    app.renderer.resize(width, width);
    s.w = width;
    s.h = width;
    s.R = width / 2;
    s.cx = width / 2;
    s.cy = width / 2;
    applyCircleMask(s);
    placeFish(s);
  });

  observer.observe(host);

  (s as unknown as { destroyExtra: () => void }).destroyExtra = () => {
    destroyed = true;
    observer.disconnect();
  };
  return s;
}

export function PixiWater({
  waterLevel,
  running,
  paused,
  completedPoints,
}: {
  waterLevel: number;
  running: boolean;
  paused: boolean;
  completedPoints: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<WaterSim | null>(null);
  const snapRef = useRef<Snap>({ waterLevel, running, paused, completedPoints });

  useEffect(() => {
    snapRef.current = { waterLevel, running, paused, completedPoints };
    const store = simRef.current;
    if (store) Object.assign(store.snap, snapRef.current);
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    if (simRef.current) return;
    void createWaterSim(host, { ...snapRef.current }).then((value) => {
      if (disposed) {
        const destroyExtra = (value as unknown as { destroyExtra?: () => void }).destroyExtra;
        destroyExtra?.();
        destroySim(value);
      } else {
        simRef.current = value;
      }
    });
    return () => {
      disposed = true;
      if (simRef.current) {
        const value = simRef.current;
        simRef.current = null;
        const destroyExtra = (value as unknown as { destroyExtra?: () => void }).destroyExtra;
        destroyExtra?.();
        destroySim(value);
      }
    };
  }, []);

  return <div ref={hostRef} className="pointer-events-none absolute inset-0" aria-hidden />;
}
