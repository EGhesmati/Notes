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
import {
  KOI_UNLOCKS,
  getKoiGrowthStage,
  getPondThemeById,
  type KoiMarkingStyle,
  type KoiUnlockDefinition,
} from "@/lib/awards";
import { MAX_VESSEL_FISH } from "@/lib/timer-fish";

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

export type CompanionKoiStyle = "erfan-frost-gold" | "atiye-pearl-butterfly";

interface KoiPalette {
  body: number;
  belly: number;
  fin: number;
  highlight: number;
  eye: number;
  spot?: number;
}

const COMPANION_KOI_SPECS: Record<
  CompanionKoiStyle,
  {
    palette: KoiPalette;
    markings: KoiMarkingStyle;
    auraColor: number;
    rippleColor: number;
    size: number;
    speed: number;
    tailBoost: number;
    butterflyWing: boolean;
  }
> = {
  "atiye-pearl-butterfly": {
    palette: {
      body: 0xf7ebe7,
      belly: 0xfff8f5,
      fin: 0xe7a7bc,
      highlight: 0xfff2f7,
      spot: 0xd98aa7,
      eye: 0x2b2232,
    },
    markings: "butterfly",
    auraColor: 0xf2b5c8,
    rippleColor: 0xf2b5c8,
    size: 1.16,
    speed: 0.72,
    tailBoost: 1.46,
    butterflyWing: true,
  },
  "erfan-frost-gold": {
    palette: {
      body: 0x4c809e,
      belly: 0xfaf0dc,
      fin: 0xe8bd74,
      highlight: 0xfff2cf,
      spot: 0xe6b87a,
      eye: 0x1a2430,
    },
    markings: "shimmer",
    auraColor: 0xe8be78,
    rippleColor: 0xe8be78,
    size: 1.16,
    speed: 0.76,
    tailBoost: 1.32,
    butterflyWing: false,
  },
};

interface FishSpec {
  id: string;
  markings: KoiMarkingStyle;
  lane: number;
  size: number;
  frac: number;
  speed: number;
  phase: number;
  alpha: number;
  palette: KoiPalette;
}

const KOI_SPECIES_MAP = new Map<string, FishSpec>(
  KOI_UNLOCKS.map((k: KoiUnlockDefinition) => [
    k.id,
    {
      id: k.id,
      markings: k.markings,
      lane: k.lane,
      size: k.size,
      frac: k.frac,
      speed: k.speed,
      phase: k.phase,
      alpha: k.alpha,
      palette: k.palette,
    },
  ]),
);

const DEFAULT_KOI_SPEC =
  KOI_SPECIES_MAP.get("terracotta-koi") ?? Array.from(KOI_SPECIES_MAP.values())[0];

interface FishSlotLayout {
  lane: number;
  frac: number;
  phase: number;
  speedJitter: number;
  sizeJitter: number;
  initialDir: 1 | -1;
}

function getSlotLayout(slotIndex: number): FishSlotLayout {
  // Low-discrepancy golden/plastic-ratio offsets keep any prefix of N fish
  // evenly distributed across depth and horizontal lanes without clumping.
  const frac = 0.22 + (((slotIndex * 0.61803398875 + 0.38) % 1) * 0.58);
  const lane = ((slotIndex * 0.7548776662 + 0.21) % 1) * 1.24 - 0.62;
  const phase = (slotIndex * 1.61803398875 * TAU) % TAU;
  const speedJitter = 0.86 + ((slotIndex * 0.41421356) % 1) * 0.28;
  const sizeJitter = 0.9 + ((slotIndex * 0.31830988) % 1) * 0.18;
  const initialDir: 1 | -1 = slotIndex % 2 === 0 ? 1 : -1;
  return { lane, frac, phase, speedJitter, sizeJitter, initialDir };
}

interface FishSim {
  gfx: Graphics;
  slotIndex: number;
  layout: FishSlotLayout;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number; // smoothly eases between -1 (left) and +1 (right) — always upright!
  pitch: number; // gentle side-view climb/dive tilt
  swimPhase: number;
  turnTargetDir: number;
  spawnAlpha: number; // 0..1 smooth entrance/exit when fish count changes
}

interface Snap {
  waterLevel: number;
  running: boolean;
  paused: boolean;
  completedPoints: number;
  fishCount: number;
  activeKoiIds: string[];
  pondTheme: string;
  focusMinutes: number;
  focusSessions: number;
  companionActive: boolean;
  companionKoiStyle: CompanionKoiStyle | null;
  companionRippleSeq: number;
  companionRippleTone: CompanionKoiStyle | null;
}

interface CompanionFishSim {
  gfx: Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  pitch: number;
  swimPhase: number;
  turnTargetDir: number;
  spawnAlpha: number;
  initialized: boolean;
}

interface PondRippleRing {
  x: number;
  y: number;
  age: number;
  delay: number;
  duration: number;
  maxRadius: number;
  color: number;
}

interface BubbleSim {
  xFrac: number;
  yFrac: number;
  radius: number;
  speed: number;
  phase: number;
}

interface WaterSim {
  app: Application;
  host: HTMLDivElement;
  circleMask: Graphics;
  pebbles: Graphics;
  bubblesGfx: Graphics;
  bubbles: BubbleSim[];
  water: Mesh<MeshGeometry, Shader>;
  pos: Float32Array;
  posBuf: Buffer;
  uniforms: UniformGroup;
  fishLayer: Container;
  fishes: FishSim[];
  companion: CompanionFishSim;
  rippleRingsGfx: Graphics;
  rippleRings: PondRippleRing[];
  lastCompanionRippleSeq: number;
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
  lastFishCount: number;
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
  tailMod: number,
  markings: KoiMarkingStyle,
  elderShimmer: boolean,
): void {
  g.clear();

  const sway = reduced ? 0 : Math.sin(swimPhase);
  const tailLag = reduced ? 0 : Math.sin(swimPhase - 1.15);
  const finFlutter = reduced ? 0 : Math.sin(swimPhase - 0.5);

  const noseX = len * 0.36;
  const tailX = -len * 0.28;
  const bodyH = len * 0.21;
  const tailSway = sway * len * 0.055;
  const tipSway = tailLag * len * 0.1 * tailMod;

  // Optional soft luminous aura for Elder Spirit stage or shimmer species
  if (elderShimmer || markings === "shimmer") {
    g.ellipse(len * 0.02, 0, len * 0.44, bodyH * 1.42).fill({
      color: palette.highlight,
      alpha: markings === "shimmer" ? 0.16 : 0.1,
    });
  }

  // 1. Soft translucent dorsal fin (top back curve only — never spiky)
  g.moveTo(len * 0.1, -bodyH * 0.88)
    .bezierCurveTo(
      len * 0.02,
      -bodyH * (1.58 * Math.min(1.18, tailMod)) + finFlutter * len * 0.025,
      -len * 0.16,
      -bodyH * (1.44 * Math.min(1.18, tailMod)) + tailSway * 0.4,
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

  // 3. Flowing, rounded silk veil tail (scales smoothly with growth stage & butterfly species)
  const tailLen = len * 0.34 * tailMod;
  const tailEndX = tailX - tailLen;
  const lobeSpread = bodyH * (1.18 + (tailMod - 1) * 0.45);
  // Upper veil lobe
  g.moveTo(tailX, tailSway * 0.5 - bodyH * 0.24)
    .bezierCurveTo(
      tailX - tailLen * 0.42,
      tailSway * 0.8 - lobeSpread,
      tailEndX + len * 0.02,
      tipSway - lobeSpread * 1.12,
      tailEndX,
      tipSway - bodyH * 0.38,
    )
    .quadraticCurveTo(tailX - tailLen * 0.52, tipSway * 0.7, tailX, tailSway * 0.5)
    .closePath()
    .fill({ color: palette.fin, alpha: 0.64 });

  // Lower veil lobe
  g.moveTo(tailX, tailSway * 0.5 + bodyH * 0.24)
    .bezierCurveTo(
      tailX - tailLen * 0.42,
      tailSway * 0.8 + lobeSpread,
      tailEndX + len * 0.02,
      tipSway + lobeSpread * 1.08,
      tailEndX,
      tipSway + bodyH * 0.36,
    )
    .quadraticCurveTo(tailX - tailLen * 0.52, tipSway * 0.7, tailX, tailSway * 0.5)
    .closePath()
    .fill({ color: palette.fin, alpha: 0.56 });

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

  // 4b. Kohaku / Tancho / Spirit markings
  if (palette.spot !== undefined) {
    if (markings === "tancho") {
      g.ellipse(len * 0.19, -bodyH * 0.42, len * 0.08, bodyH * 0.36).fill({
        color: palette.spot,
        alpha: 0.92,
      });
    } else if (markings === "kohaku" || markings === "shimmer") {
      g.ellipse(len * 0.12, -bodyH * 0.34, len * 0.11, bodyH * 0.42).fill({
        color: palette.spot,
        alpha: markings === "kohaku" ? 0.85 : 0.45,
      });
      g.ellipse(-len * 0.09, -bodyH * 0.24 + tailSway * 0.15, len * 0.085, bodyH * 0.34).fill({
        color: palette.spot,
        alpha: markings === "kohaku" ? 0.8 : 0.38,
      });
    }
  }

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

/**
 * Draws the bespoke LDR companion koi (Atiye's pearl-butterfly koi or Erfan's frost-gold koi)
 * with an unmistakable luminous aura, extra silk veil filigree, and soft trailing shimmer motes.
 */
function drawCompanionKoi(
  g: Graphics,
  len: number,
  swimPhase: number,
  style: CompanionKoiStyle,
  reduced: boolean,
  time: number,
): void {
  const spec = COMPANION_KOI_SPECS[style];
  drawSideKoi(g, len, swimPhase, spec.palette, reduced, spec.tailBoost, spec.markings, true);

  const bodyH = len * 0.21;
  const sway = reduced ? 0 : Math.sin(swimPhase);
  const tailLag = reduced ? 0 : Math.sin(swimPhase - 1.15);
  const tailX = -len * 0.28;
  const tailSway = sway * len * 0.055;
  const tipSway = tailLag * len * 0.11 * spec.tailBoost;

  // Soft signature outer glow
  const pulse = reduced ? 1 : 0.88 + 0.12 * Math.sin(time * 2.1);
  g.ellipse(0, 0, len * 0.56, bodyH * 1.75).fill({
    color: spec.auraColor,
    alpha: 0.11 * pulse,
  });

  if (spec.butterflyWing) {
    // Gossamer upper & lower butterfly-wing inner veil accent + pearl-blush crown dot
    const wingLen = len * 0.44;
    g.moveTo(tailX + len * 0.03, tailSway * 0.5 - bodyH * 0.18)
      .bezierCurveTo(
        tailX - wingLen * 0.35,
        tailSway * 0.6 - bodyH * 1.95,
        tailX - wingLen * 0.92,
        tipSway - bodyH * 1.55,
        tailX - wingLen,
        tipSway - bodyH * 0.68,
      )
      .quadraticCurveTo(tailX - wingLen * 0.5, tipSway * 0.6 - bodyH * 0.2, tailX + len * 0.03, tailSway * 0.5 - bodyH * 0.18)
      .closePath()
      .fill({ color: 0xf7d2e0, alpha: 0.42 });

    g.moveTo(tailX + len * 0.03, tailSway * 0.5 + bodyH * 0.18)
      .bezierCurveTo(
        tailX - wingLen * 0.35,
        tailSway * 0.6 + bodyH * 1.85,
        tailX - wingLen * 0.92,
        tipSway + bodyH * 1.48,
        tailX - wingLen,
        tipSway + bodyH * 0.62,
      )
      .quadraticCurveTo(tailX - wingLen * 0.5, tipSway * 0.6 + bodyH * 0.2, tailX + len * 0.03, tailSway * 0.5 + bodyH * 0.18)
      .closePath()
      .fill({ color: 0xdec2dc, alpha: 0.36 });

    // Tiny pearlescent crown drop near the brow
    g.circle(len * 0.17, -bodyH * 0.46, Math.max(1.2, len * 0.048)).fill({
      color: 0xffffff,
      alpha: 0.85,
    });
  } else {
    // Gilded gold ribbon edge along Erfan's frost-gold tail & dorsal crest
    g.moveTo(len * 0.12, -bodyH * 0.72)
      .quadraticCurveTo(-len * 0.05, -bodyH * 1.24, -len * 0.22, -bodyH * 0.54 + tailSway * 0.45)
      .stroke({ color: 0xf6d89c, width: Math.max(1, len * 0.042), alpha: 0.65, cap: "round" });
  }

  // Two tiny gentle trailing shimmer motes behind the silk tail
  if (!reduced) {
    for (let i = 0; i < 2; i++) {
      const mPhase = time * 1.6 + i * 2.1;
      const mx = tailX - len * (0.42 + i * 0.17) - Math.sin(mPhase) * len * 0.03;
      const my = tipSway * (0.65 + i * 0.25) + Math.cos(mPhase * 1.3) * bodyH * 0.45;
      const mr = Math.max(0.85, len * (0.028 - i * 0.006));
      const ma = 0.28 + 0.32 * (0.5 + 0.5 * Math.sin(mPhase * 1.7));
      g.circle(mx, my, mr).fill({ color: spec.auraColor, alpha: ma });
    }
  }
}

function ensureFishPool(s: WaterSim, targetCount: number, instant = false): void {
  const clamped = Math.max(0, Math.min(MAX_VESSEL_FISH, targetCount));
  const column = Math.max(12, s.cur * s.h);
  while (s.fishes.length < clamped) {
    const slotIndex = s.fishes.length;
    const layout = getSlotLayout(slotIndex);
    const gfx = new Graphics();
    const dir = layout.initialDir;
    const f: FishSim = {
      gfx,
      slotIndex,
      layout,
      x: s.cx + layout.lane * s.R * 0.72,
      y: s.h - column + layout.frac * column,
      vx: dir * 0.72 * layout.speedJitter * s.w * 0.055,
      vy: 0,
      facing: dir,
      pitch: 0,
      swimPhase: layout.phase * 2,
      turnTargetDir: dir,
      spawnAlpha: instant || s.reduced ? 1 : 0,
    };
    s.fishes.push(f);
    s.fishLayer.addChild(gfx);
  }
}

function placeFish(s: WaterSim): void {
  const column = Math.max(10, s.cur * s.h);
  for (const f of s.fishes) {
    if (f.x <= 0 || f.x >= s.w) {
      f.x = s.cx + f.layout.lane * s.R * 0.72;
    }
    if (f.y <= 0 || f.y >= s.h) {
      f.y = s.h - column + f.layout.frac * column;
    }
  }
}

function drawPebbles(s: WaterSim): void {
  const g = s.pebbles;
  g.clear();
  if (s.snap.focusSessions < 3) {
    g.visible = false;
    return;
  }
  g.visible = true;
  const stones = [
    { x: -0.26, y: 0.94, rx: 0.075, ry: 0.028, color: 0x4c5d73, alpha: 0.34 },
    { x: -0.1, y: 0.965, rx: 0.06, ry: 0.024, color: 0x627791, alpha: 0.3 },
    { x: 0.09, y: 0.96, rx: 0.082, ry: 0.03, color: 0x475a70, alpha: 0.34 },
    { x: 0.25, y: 0.935, rx: 0.058, ry: 0.022, color: 0x7087a1, alpha: 0.28 },
  ];
  for (const st of stones) {
    g.ellipse(s.cx + st.x * s.R, s.h * st.y, st.rx * s.w, st.ry * s.h).fill({
      color: st.color,
      alpha: st.alpha,
    });
  }
}

function updateBubbles(s: WaterSim, dt: number): void {
  const g = s.bubblesGfx;
  g.clear();
  const column = s.cur * s.h;
  if (s.reduced || !s.snap.running || column < 24) {
    g.visible = false;
    return;
  }
  g.visible = true;
  const surfMean = s.h - column;
  for (const b of s.bubbles) {
    b.yFrac -= b.speed * dt;
    if (b.yFrac <= 0.08) {
      b.yFrac = 0.96;
    }
    const bx = s.cx + (b.xFrac + Math.sin(s.time * 1.4 + b.phase) * 0.04) * s.R * 0.72;
    const by = surfMean + b.yFrac * column;
    if (by > surfaceYAt(s, bx) + 6 && by < s.h - 6) {
      const fade = smoothstep(0.08, 0.28, b.yFrac) * smoothstep(0.98, 0.82, b.yFrac);
      g.circle(bx, by, b.radius).stroke({
        color: 0xeceff4,
        width: 1,
        alpha: 0.35 * fade,
      });
    }
  }
}

function updateFish(s: WaterSim, dt: number): void {
  const column = s.cur * s.h;
  const motion = s.reduced ? 0.1 : 1;
  const { stage } = getKoiGrowthStage(s.snap.focusMinutes);
  const activeList = s.snap.activeKoiIds.length > 0 ? s.snap.activeKoiIds : ["terracotta-koi"];
  const targetCount = Math.max(0, Math.min(MAX_VESSEL_FISH, Math.floor(s.snap.fishCount)));

  if (targetCount > s.fishes.length) {
    ensureFishPool(s, targetCount, false);
  }

  // Gently scale koi slightly smaller as the school grows beyond 4 fish so
  // larger counts across a full cycle stay balanced and readable.
  const crowdScale =
    targetCount <= 4 ? 1 : Math.max(0.58, 1 - Math.log2(targetCount / 4) * 0.13);
  const waterFade = smoothstep(0.03, 0.11, s.cur);

  for (const f of s.fishes) {
    const isActiveSlot = f.slotIndex < targetCount;
    if (s.reduced) {
      f.spawnAlpha = isActiveSlot ? 1 : 0;
    } else if (isActiveSlot) {
      f.spawnAlpha = Math.min(1, f.spawnAlpha + dt / 0.55);
    } else {
      f.spawnAlpha = Math.max(0, f.spawnAlpha - dt / 0.35);
    }

    const fade = waterFade * f.spawnAlpha;
    if (fade <= 0.003 || column < 8) {
      f.gfx.visible = false;
      continue;
    }

    const speciesId = activeList[f.slotIndex % activeList.length];
    const spec = KOI_SPECIES_MAP.get(speciesId) ?? DEFAULT_KOI_SPEC;
    const baseSpeed = spec.speed * f.layout.speedJitter * s.w * 0.068;

    const len = spec.size * f.layout.sizeJitter * stage.scaleMod * crowdScale * s.w * 0.135;
    const tailMod =
      stage.tailMod * (spec.markings === "butterfly" || spec.markings === "tancho" ? 1.28 : 1.0);
    f.gfx.visible = true;
    f.gfx.alpha = spec.alpha * fade;

    const surfMean = s.h - column;
    const targetY =
      surfMean +
      f.layout.frac * column +
      Math.sin(s.time * 0.58 * motion + f.layout.phase * 2.1) *
        Math.min(5.5, column * 0.1) *
        motion;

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
    const desiredVx = f.turnTargetDir * baseSpeed * speedMod * motion;
    const desiredVy = (targetY - f.y) * 1.05 * motion;

    const steerRate = 1 - Math.exp(-dt * 2.2);
    f.vx += (desiredVx - f.vx) * steerRate;
    f.vy += (desiredVy - f.vy) * (1 - Math.exp(-dt * 1.8));

    f.x += f.vx * dt;
    f.y += f.vy * dt;

    const surfAt = surfaceYAt(s, f.x);
    const minY = surfAt + len * 0.28;
    const maxY = s.h - len * 0.26;
    if (minY >= maxY) {
      f.y = (minY + maxY) * 0.5;
    } else {
      if (f.y < minY) f.y = minY;
      if (f.y > maxY) f.y = maxY;
    }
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

    const strokeRate = (2.5 + (speedMag / Math.max(1, baseSpeed)) * 2.0) * motion;
    f.swimPhase += dt * strokeRate;

    const enterScale = 0.78 + 0.22 * f.spawnAlpha;
    drawSideKoi(f.gfx, len, f.swimPhase, spec.palette, s.reduced, tailMod, spec.markings, stage.shimmer);
    f.gfx.x = f.x;
    f.gfx.y = f.y;
    f.gfx.scale.set(clampedFacing * enterScale, enterScale);
    f.gfx.rotation = f.pitch * Math.sign(clampedFacing);
  }
}

function updateCompanionKoi(s: WaterSim, dt: number): void {
  const c = s.companion;
  const style = s.snap.companionKoiStyle;
  const active = s.snap.companionActive && style !== null;
  const column = s.cur * s.h;
  const waterFade = smoothstep(0.03, 0.12, s.cur);

  if (s.reduced) {
    c.spawnAlpha = active ? 1 : 0;
  } else if (active) {
    c.spawnAlpha = Math.min(1, c.spawnAlpha + dt / 1.1);
  } else {
    c.spawnAlpha = Math.max(0, c.spawnAlpha - dt / 0.85);
  }

  const fade = waterFade * c.spawnAlpha;
  if (!style || fade <= 0.003 || column < 10) {
    c.gfx.visible = false;
    if (!active && c.spawnAlpha <= 0.003) {
      c.initialized = false;
    }
    return;
  }

  const spec = COMPANION_KOI_SPECS[style];
  const motion = s.reduced ? 0.1 : 1;
  const len = spec.size * s.w * 0.142;
  const surfMean = s.h - column;

  if (!c.initialized) {
    c.initialized = true;
    c.x = s.cx - s.R * 0.28;
    c.y = surfMean + column * 0.52;
    c.turnTargetDir = 1;
    c.facing = 1;
    c.vx = spec.speed * s.w * 0.045;
    c.vy = 0;
    c.pitch = 0;
    c.swimPhase = 1.2;
  }

  c.gfx.visible = true;
  c.gfx.alpha = 0.96 * fade;

  // Gently keep company near the user's lead koi when present, otherwise glide peacefully
  const lead = s.fishes.find((f) => f.gfx.visible);
  const dyFromCenter = c.y - s.cy;
  const chordHalf = Math.sqrt(Math.max(16, s.R * s.R - dyFromCenter * dyFromCenter));
  const margin = len * 0.62 + 8;
  const minX = Math.max(margin, s.cx - Math.max(12, chordHalf - margin));
  const maxX = Math.min(s.w - margin, s.cx + Math.max(12, chordHalf - margin));

  const baseSpeed = spec.speed * s.w * 0.064;
  let targetY =
    surfMean +
    column * 0.5 +
    Math.sin(s.time * 0.52 * motion + 1.1) * Math.min(7, column * 0.14) * motion;

  let desiredVx: number;

  if (lead) {
    // Drift warmly in tandem with a serene offset so the two koi feel together without clumping
    const preferredX = Math.max(minX, Math.min(maxX, lead.x - lead.facing * len * 0.95));
    const dx = preferredX - c.x;
    if (Math.abs(dx) > len * 0.45) {
      c.turnTargetDir = dx >= 0 ? 1 : -1;
      desiredVx = Math.max(-baseSpeed * 1.12, Math.min(baseSpeed * 1.12, dx * 0.65)) * motion;
    } else {
      c.turnTargetDir = lead.turnTargetDir;
      desiredVx = lead.vx * 0.92;
    }
    const verticalOffset = Math.sin(s.time * 0.45) * Math.min(9, column * 0.12) + len * 0.28;
    targetY = lead.y + verticalOffset;
  } else {
    if (c.x > maxX - len * 0.35) c.turnTargetDir = -1;
    else if (c.x < minX + len * 0.35) c.turnTargetDir = 1;
    desiredVx = c.turnTargetDir * baseSpeed * 0.82 * motion;
  }

  const desiredVy = (targetY - c.y) * 0.95 * motion;
  c.vx += (desiredVx - c.vx) * (1 - Math.exp(-dt * 1.9));
  c.vy += (desiredVy - c.vy) * (1 - Math.exp(-dt * 1.6));

  c.x += c.vx * dt;
  c.y += c.vy * dt;

  const surfAt = surfaceYAt(s, c.x);
  const minY = surfAt + len * 0.3;
  const maxY = s.h - len * 0.28;
  if (minY >= maxY) {
    c.y = (minY + maxY) * 0.5;
  } else {
    if (c.y < minY) c.y = minY;
    if (c.y > maxY) c.y = maxY;
  }
  if (c.x < minX) c.x = minX;
  if (c.x > maxX) c.x = maxX;

  c.facing += (c.turnTargetDir - c.facing) * (1 - Math.exp(-dt * 4.2));
  const clampedFacing =
    Math.abs(c.facing) < 0.22 ? (c.facing >= 0 ? 0.22 : -0.22) : c.facing;

  const speedMag = Math.hypot(c.vx, c.vy);
  const rawPitch = Math.atan2(c.vy, Math.max(6, Math.abs(c.vx)));
  const targetPitch = Math.max(-0.15, Math.min(0.15, rawPitch));
  c.pitch += (targetPitch - c.pitch) * (1 - Math.exp(-dt * 3.8));

  const strokeRate = (2.3 + (speedMag / Math.max(1, baseSpeed)) * 1.8) * motion;
  c.swimPhase += dt * strokeRate;

  const enterScale = 0.8 + 0.2 * c.spawnAlpha;
  drawCompanionKoi(c.gfx, len, c.swimPhase, style, s.reduced, s.time);
  c.gfx.x = c.x;
  c.gfx.y = c.y;
  c.gfx.scale.set(clampedFacing * enterScale, enterScale);
  c.gfx.rotation = c.pitch * Math.sign(clampedFacing);
}

function spawnCompanionRippleRings(s: WaterSim): void {
  const tone = s.snap.companionRippleTone ?? s.snap.companionKoiStyle ?? "erfan-frost-gold";
  const color = COMPANION_KOI_SPECS[tone].rippleColor;
  const column = Math.max(24, s.cur * s.h);
  const originX = s.companion.gfx.visible ? s.companion.x : s.cx;
  const originY = s.companion.gfx.visible ? s.companion.y : s.h - column * 0.52;
  const count = s.reduced ? 1 : 3;
  for (let i = 0; i < count; i++) {
    s.rippleRings.push({
      x: originX,
      y: originY,
      age: 0,
      delay: i * 0.24,
      duration: s.reduced ? 1.4 : 1.75 + i * 0.2,
      maxRadius: s.R * (0.58 + i * 0.16),
      color,
    });
  }
  fireRipple(s);
}

function updateCompanionRipples(s: WaterSim, dt: number): void {
  const g = s.rippleRingsGfx;
  g.clear();
  if (s.rippleRings.length === 0) {
    g.visible = false;
    return;
  }
  g.visible = true;
  const next: PondRippleRing[] = [];
  for (const r of s.rippleRings) {
    r.age += dt;
    const t = (r.age - r.delay) / r.duration;
    if (t < 0) {
      next.push(r);
      continue;
    }
    if (t >= 1) continue;
    const eased = 1 - Math.pow(1 - t, 2.4);
    const radius = s.reduced ? r.maxRadius * 0.55 : 6 + eased * r.maxRadius;
    const alpha = Math.sin(Math.min(1, t) * Math.PI) * (1 - t * 0.45) * 0.68;
    const width = Math.max(0.8, 2.2 * (1 - t * 0.65));
    // Soft elliptical water ring for calm aquatic depth
    g.ellipse(r.x, r.y, radius, radius * 0.72).stroke({
      color: r.color,
      width,
      alpha,
    });
    next.push(r);
  }
  s.rippleRings = next;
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

  const completedIncreased = snap.completedPoints > s.lastCompleted;
  const fishIncreased = snap.fishCount > s.lastFishCount && s.cur > 0.02;
  const companionRippled = snap.companionRippleSeq > s.lastCompanionRippleSeq;
  s.lastCompleted = snap.completedPoints;
  s.lastFishCount = snap.fishCount;
  s.lastCompanionRippleSeq = snap.companionRippleSeq;
  if (completedIncreased || fishIncreased) {
    fireRipple(s);
  }
  if (companionRippled) {
    spawnCompanionRippleRings(s);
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
  updateCompanionKoi(s, dt);
  updateCompanionRipples(s, dt);
  updateBubbles(s, dt);
  drawPebbles(s);

  const theme = getPondThemeById(snap.pondTheme);
  const colA = s.uniforms.uniforms.uColorA as Float32Array;
  const colB = s.uniforms.uniforms.uColorB as Float32Array;
  const blend = s.reduced ? 1 : 1 - Math.exp(-dt * 4.5);
  for (let i = 0; i < 4; i++) {
    colA[i] += (theme.colorA[i] - colA[i]) * blend;
    colB[i] += (theme.colorB[i] - colB[i]) * blend;
  }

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
    powerPreference: "low-power",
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

  // Water shader palette from equipped pond theme
  const initialTheme = getPondThemeById(snap.pondTheme);
  const uniforms = new UniformGroup({
    uColorA: { value: new Float32Array(initialTheme.colorA), type: "vec4<f32>" },
    uColorB: { value: new Float32Array(initialTheme.colorB), type: "vec4<f32>" },
    uTime: { value: 0, type: "f32" },
  });

  const circleMask = new Graphics();
  const pebbles = new Graphics();
  const bubblesGfx = new Graphics();
  const rippleRingsGfx = new Graphics();
  const companionGfx = new Graphics();
  const root = new Container();
  const fishLayer = new Container();
  fishLayer.addChild(companionGfx);

  const companion: CompanionFishSim = {
    gfx: companionGfx,
    x: cx - R * 0.25,
    y: cy + R * 0.1,
    vx: 0,
    vy: 0,
    facing: 1,
    pitch: 0,
    swimPhase: 1.2,
    turnTargetDir: 1,
    spawnAlpha: snap.companionActive && reduced ? 1 : 0,
    initialized: false,
  };

  const bubbles: BubbleSim[] = [
    { xFrac: -0.35, yFrac: 0.9, radius: 1.8, speed: 0.16, phase: 0.4 },
    { xFrac: -0.1, yFrac: 0.55, radius: 1.4, speed: 0.21, phase: 1.9 },
    { xFrac: 0.18, yFrac: 0.78, radius: 2.0, speed: 0.14, phase: 3.1 },
    { xFrac: 0.36, yFrac: 0.42, radius: 1.5, speed: 0.19, phase: 4.6 },
  ];

  const s: WaterSim = {
    app,
    host,
    circleMask,
    pebbles,
    bubblesGfx,
    bubbles,
    water: null as unknown as Mesh,
    pos: new Float32Array(0),
    posBuf: null as unknown as Buffer,
    uniforms,
    fishLayer,
    fishes: [],
    companion,
    rippleRingsGfx,
    rippleRings: [],
    lastCompanionRippleSeq: snap.companionRippleSeq,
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
    lastFishCount: snap.fishCount,
    reduced,
    snap,
  };

  buildGeometry(s);

  root.addChild(circleMask);
  root.addChild(pebbles);
  root.addChild(fishLayer);
  root.addChild(rippleRingsGfx);
  root.addChild(bubblesGfx);
  root.addChild(s.water);
  root.mask = circleMask;

  ensureFishPool(s, snap.fishCount, true);

  applyCircleMask(s);
  drawPebbles(s);
  placeFish(s);
  updateWater(s);
  updateFish(s, 0);

  app.stage.addChild(root);
  app.ticker.maxFPS = 40;
  app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS / 1000, 0.05);
    tick(s, dt);
  });

  const onVisibility = () => {
    if (destroyed) return;
    if (document.hidden) app.ticker.stop();
    else app.ticker.start();
  };
  document.addEventListener("visibilitychange", onVisibility);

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
    drawPebbles(s);
    placeFish(s);
  });

  observer.observe(host);

  (s as unknown as { destroyExtra: () => void }).destroyExtra = () => {
    destroyed = true;
    document.removeEventListener("visibilitychange", onVisibility);
    observer.disconnect();
  };
  return s;
}

export function PixiWater({
  waterLevel,
  running,
  paused,
  completedPoints,
  fishCount = 0,
  activeKoiIds = ["terracotta-koi"],
  pondTheme = "nord-frost",
  focusMinutes = 0,
  focusSessions = 0,
  companionActive = false,
  companionKoiStyle = null,
  companionRippleSeq = 0,
  companionRippleTone = null,
}: {
  waterLevel: number;
  running: boolean;
  paused: boolean;
  completedPoints: number;
  fishCount?: number;
  activeKoiIds?: string[];
  pondTheme?: string;
  focusMinutes?: number;
  focusSessions?: number;
  companionActive?: boolean;
  companionKoiStyle?: CompanionKoiStyle | null;
  companionRippleSeq?: number;
  companionRippleTone?: CompanionKoiStyle | null;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<WaterSim | null>(null);
  const snapRef = useRef<Snap>({
    waterLevel,
    running,
    paused,
    completedPoints,
    fishCount,
    activeKoiIds,
    pondTheme,
    focusMinutes,
    focusSessions,
    companionActive,
    companionKoiStyle,
    companionRippleSeq,
    companionRippleTone,
  });

  useEffect(() => {
    snapRef.current = {
      waterLevel,
      running,
      paused,
      completedPoints,
      fishCount,
      activeKoiIds,
      pondTheme,
      focusMinutes,
      focusSessions,
      companionActive,
      companionKoiStyle,
      companionRippleSeq,
      companionRippleTone,
    };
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
