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
  belly: number;
  fin: number;
  highlight: number;
  eye: number;
}

interface FishSpec {
  lane: number;
  size: number;
  frac: number;
  speed: number;
  phase: number;
  alpha: number;
  threshold: number;
  palette: KoiPalette;
}

const FISH_SPECS: FishSpec[] = [
  {
    // Foreground warm Nord terracotta koi
    lane: -0.26,
    size: 0.82,
    frac: 0.48,
    speed: 0.68,
    phase: 1.1,
    alpha: 0.88,
    threshold: 0.08,
    palette: {
      body: 0xd98a6c,
      belly: 0xf7e3d4,
      fin: 0xebb096,
      highlight: 0xfbeee4,
      eye: 0x3b4252,
    },
  },
  {
    // Gentle gilded cream-amber koi
    lane: 0.32,
    size: 0.7,
    frac: 0.68,
    speed: 0.82,
    phase: 3.7,
    alpha: 0.78,
    threshold: 0.25,
    palette: {
      body: 0xe6b87a,
      belly: 0xfaf0dc,
      fin: 0xf2d1a0,
      highlight: 0xfff7e8,
      eye: 0x3b4252,
    },
  },
  {
    // Soft peach-coral koi
    lane: -0.08,
    size: 0.74,
    frac: 0.34,
    speed: 0.76,
    phase: 2.3,
    alpha: 0.82,
    threshold: 0.5,
    palette: {
      body: 0xe39b7e,
      belly: 0xfae9de,
      fin: 0xf2bfa8,
      highlight: 0xfff3eb,
      eye: 0x3b4252,
    },
  },
  {
    // Deeper calm coral koi
    lane: 0.2,
    size: 0.62,
    frac: 0.82,
    speed: 0.92,
    phase: 5.2,
    alpha: 0.62,
    threshold: 0.74,
    palette: {
      body: 0xc87f68,
      belly: 0xebd1c3,
      fin: 0xdca08c,
      highlight: 0xf4dfd4,
      eye: 0x3b4252,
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
  facing: number; // smoothly eases between -1 (left) and +1 (right) — always upright!
  pitch: number; // gentle side-view climb/dive tilt
  swimPhase: number;
  turnTargetDir: number;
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
 * Draws a calm, friendly, upright side-profile koi facing +X around (0, 0),
 * with a plump rounded silhouette, soft arched dorsal fin, flowing silk veil tail,
 * warm cream belly, and gentle eye with a tiny catchlight.
 */
function drawSideKoi(
  g: Graphics,
  len: number,
  swimPhase: number,
  palette: KoiPalette,
  reduced: boolean,
): void {
  g.clear();

  const sway = reduced ? 0 : Math.sin(swimPhase);
  const tailLag = reduced ? 0 : Math.sin(swimPhase - 1.15);
  const finFlutter = reduced ? 0 : Math.sin(swimPhase - 0.5);

  const noseX = len * 0.36;
  const tailX = -len * 0.28;
  const bodyH = len * 0.21;
  const tailSway = sway * len * 0.055;
  const tipSway = tailLag * len * 0.1;

  // 1. Soft translucent dorsal fin (top back curve only — never spiky)
  g.moveTo(len * 0.1, -bodyH * 0.88)
    .bezierCurveTo(
      len * 0.02,
      -bodyH * 1.62 + finFlutter * len * 0.025,
      -len * 0.16,
      -bodyH * 1.48 + tailSway * 0.4,
      -len * 0.22,
      -bodyH * 0.5 + tailSway * 0.5,
    )
    .quadraticCurveTo(-len * 0.06, -bodyH * 0.72, len * 0.1, -bodyH * 0.88)
    .closePath()
    .fill({ color: palette.fin, alpha: 0.58 });

  // 2. Small delicate ventral fin under the lower rear belly
  g.moveTo(-len * 0.04, bodyH * 0.8)
    .quadraticCurveTo(
      -len * 0.14,
      bodyH * 1.28 + finFlutter * len * 0.02,
      -len * 0.22,
      bodyH * 0.82 + tailSway * 0.4,
    )
    .quadraticCurveTo(-len * 0.14, bodyH * 0.62, -len * 0.04, bodyH * 0.8)
    .closePath()
    .fill({ color: palette.fin, alpha: 0.45 });

  // 3. Flowing, rounded silk veil tail (two soft curved ribbon lobes)
  const tailEndX = tailX - len * 0.34;
  // Upper veil lobe
  g.moveTo(tailX, tailSway * 0.5 - bodyH * 0.24)
    .bezierCurveTo(
      tailX - len * 0.14,
      tailSway * 0.8 - bodyH * 1.15,
      tailEndX + len * 0.02,
      tipSway - bodyH * 1.32,
      tailEndX,
      tipSway - bodyH * 0.38,
    )
    .quadraticCurveTo(tailX - len * 0.18, tipSway * 0.7, tailX, tailSway * 0.5)
    .closePath()
    .fill({ color: palette.fin, alpha: 0.62 });

  // Lower veil lobe
  g.moveTo(tailX, tailSway * 0.5 + bodyH * 0.24)
    .bezierCurveTo(
      tailX - len * 0.14,
      tailSway * 0.8 + bodyH * 1.12,
      tailEndX + len * 0.02,
      tipSway + bodyH * 1.28,
      tailEndX,
      tipSway + bodyH * 0.36,
    )
    .quadraticCurveTo(tailX - len * 0.18, tipSway * 0.7, tailX, tailSway * 0.5)
    .closePath()
    .fill({ color: palette.fin, alpha: 0.54 });

  // 4. Plump, friendly side-profile koi body (smooth rounded nose -> graceful taper)
  g.moveTo(noseX, 0)
    // Upper back contour
    .bezierCurveTo(
      noseX,
      -bodyH * 0.92,
      len * 0.06,
      -bodyH * 1.08,
      tailX,
      tailSway * 0.5 - bodyH * 0.22,
    )
    // Soft tail peduncle join
    .quadraticCurveTo(tailX - len * 0.03, tailSway * 0.5, tailX, tailSway * 0.5 + bodyH * 0.22)
    // Lower gentle belly contour
    .bezierCurveTo(
      len * 0.06,
      bodyH * 1.06,
      noseX,
      bodyH * 0.92,
      noseX,
      0,
    )
    .closePath()
    .fill({ color: palette.body, alpha: 0.96 });

  // 5. Soft warm cream belly glow (gives gentle 3D fullness)
  g.moveTo(noseX * 0.82, bodyH * 0.16)
    .bezierCurveTo(
      len * 0.16,
      bodyH * 0.92,
      -len * 0.08,
      bodyH * 0.86,
      tailX * 0.85,
      tailSway * 0.35 + bodyH * 0.16,
    )
    .quadraticCurveTo(len * 0.04, bodyH * 0.42, noseX * 0.82, bodyH * 0.16)
    .closePath()
    .fill({ color: palette.belly, alpha: 0.65 });

  // 6. Soft pearlescent sheen along the upper back
  g.moveTo(len * 0.22, -bodyH * 0.52)
    .quadraticCurveTo(len * 0.02, -bodyH * 0.74, -len * 0.14, -bodyH * 0.36 + tailSway * 0.25)
    .stroke({ color: palette.highlight, width: Math.max(1, len * 0.055), alpha: 0.55, cap: "round" });

  // 7. Gentle tucked side pectoral fin
  g.moveTo(len * 0.09, bodyH * 0.25)
    .quadraticCurveTo(
      len * 0.01,
      bodyH * 0.86 + finFlutter * len * 0.04,
      -len * 0.08,
      bodyH * 0.58 + finFlutter * len * 0.03,
    )
    .quadraticCurveTo(len * 0.01, bodyH * 0.38, len * 0.09, bodyH * 0.25)
    .closePath()
    .fill({ color: palette.highlight, alpha: 0.52 });

  // 8. Single gentle side eye with a tiny friendly white sparkle
  const eyeX = len * 0.22;
  const eyeY = -bodyH * 0.14;
  const eyeR = Math.max(1.05, len * 0.042);
  g.circle(eyeX, eyeY, eyeR).fill({ color: palette.eye, alpha: 0.82 });
  g.circle(eyeX + eyeR * 0.28, eyeY - eyeR * 0.28, eyeR * 0.38).fill({ color: 0xffffff, alpha: 0.9 });
}

function placeFish(s: WaterSim): void {
  for (const f of s.fishes) {
    f.baseSpeed = f.spec.speed * s.w * 0.068;
    if (f.x <= 0 || f.x >= s.w) {
      f.x = s.cx + f.spec.lane * s.R * 0.72;
    }
    const column = Math.max(10, s.cur * s.h);
    if (f.y <= 0 || f.y >= s.h) {
      f.y = s.h - column + f.spec.frac * column;
    }
  }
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
      Math.sin(s.time * 0.58 * motion + spec.phase * 2.1) * Math.min(5.5, column * 0.1) * motion;

    // Respect circular vessel chord at fish's vertical level
    const dyFromCenter = f.y - s.cy;
    const chordHalf = Math.sqrt(Math.max(16, s.R * s.R - dyFromCenter * dyFromCenter));
    const margin = len * 0.56 + 6;
    const minX = Math.max(margin, s.cx - Math.max(10, chordHalf - margin));
    const maxX = Math.min(s.w - margin, s.cx + Math.max(10, chordHalf - margin));

    if (f.x > maxX - len * 0.3) {
      f.turnTargetDir = -1;
    } else if (f.x < minX + len * 0.3) {
      f.turnTargetDir = 1;
    }

    const speedMod = s.snap.running ? 1.0 : s.snap.paused ? 0.42 : 0.68;
    const desiredVx = f.turnTargetDir * f.baseSpeed * speedMod * motion;
    const desiredVy = (targetY - f.y) * 1.05 * motion;

    const steerRate = 1 - Math.exp(-dt * 2.2);
    f.vx += (desiredVx - f.vx) * steerRate;
    f.vy += (desiredVy - f.vy) * (1 - Math.exp(-dt * 1.8));

    f.x += f.vx * dt;
    f.y += f.vy * dt;

    const surfAt = surfaceYAt(s, f.x);
    const minY = surfAt + len * 0.3;
    const maxY = s.h - len * 0.26;
    if (f.y < minY) f.y = minY;
    if (f.y > maxY) f.y = maxY;
    if (f.x < minX) f.x = minX;
    if (f.x > maxX) f.x = maxX;

    // Smoothly turn horizontally (-1 <-> +1) while ALWAYS staying upright!
    const targetFacing = f.turnTargetDir;
    f.facing += (targetFacing - f.facing) * (1 - Math.exp(-dt * 4.5));
    const clampedFacing =
      Math.abs(f.facing) < 0.22 ? (f.facing >= 0 ? 0.22 : -0.22) : f.facing;

    // Subtle gentle climb/dive pitch (+/- 9 deg max)
    const speedMag = Math.hypot(f.vx, f.vy);
    const rawPitch = Math.atan2(f.vy, Math.max(6, Math.abs(f.vx)));
    const targetPitch = Math.max(-0.16, Math.min(0.16, rawPitch));
    f.pitch += (targetPitch - f.pitch) * (1 - Math.exp(-dt * 4.0));

    const strokeRate = (2.5 + (speedMag / Math.max(1, f.baseSpeed)) * 2.0) * motion;
    f.swimPhase += dt * strokeRate;

    drawSideKoi(f.gfx, len, f.swimPhase, spec.palette, s.reduced);
    f.gfx.x = f.x;
    f.gfx.y = f.y;
    f.gfx.scale.set(clampedFacing, 1);
    f.gfx.rotation = f.pitch * Math.sign(clampedFacing);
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
      vx: dir * spec.speed * w * 0.055,
      vy: 0,
      facing: dir,
      pitch: 0,
      swimPhase: spec.phase * 2,
      turnTargetDir: dir,
      baseSpeed: spec.speed * w * 0.068,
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
