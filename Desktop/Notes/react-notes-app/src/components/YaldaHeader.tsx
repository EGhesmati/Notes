import { useEffect, useState, useCallback, useId } from "react";
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from "framer-motion";

/**
 * One-night Yalda (Shab-e Yalda) banner for Atiye Baghban.
 * Visible only from the evening of Dec 21, 2026 until dawn on Dec 22, 2026 (device local time).
 */
const YALDA_USER_ID = 56;
const YALDA_START = new Date(2026, 11, 21, 16, 0, 0); // Dec 21, 16:00
const YALDA_END = new Date(2026, 11, 22, 6, 0, 0); // Dec 22, 06:00 — the longest night ends at dawn

function isYaldaBannerActive(
  userId: number | string | null | undefined,
  isOffline: boolean,
  now: Date = new Date(),
): boolean {
  if (isOffline) return false;
  if (userId === null || userId === undefined || userId === "") return false;
  if (Number(userId) !== YALDA_USER_ID) return false;
  const t = now.getTime();
  return t >= YALDA_START.getTime() && t < YALDA_END.getTime();
}

/* ---------- Night sky ---------- */

const STARS = Array.from({ length: 26 }, (_, i) => {
  const r = Math.sin(i * 12.9898) * 43758.5453;
  const frac = r - Math.floor(r);
  return {
    id: i,
    left: 2 + ((i * 37) % 96),
    top: 12 + Math.round(frac * 72),
    size: i % 5 === 0 ? 2.5 : i % 3 === 0 ? 1.75 : 1.25,
    delay: (i % 7) * 0.45,
    duration: 2.4 + (i % 4) * 0.7,
  };
});

function StarField({ reducedMotion }: { reducedMotion: boolean | null }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {STARS.map((s) => (
        <motion.span
          key={s.id}
          className="absolute rounded-full bg-[#f6e7c8]"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: s.size,
            height: s.size,
            opacity: 0.55,
          }}
          animate={reducedMotion ? undefined : { opacity: [0.2, 0.85, 0.2] }}
          transition={{
            duration: s.duration,
            delay: s.delay,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

/* ---------- Emblems ---------- */

/** Hand-drawn split pomegranate with ruby arils and a little crown. */
function PomegranateEmblem({ reducedMotion }: { reducedMotion: boolean | null }) {
  const uid = useId().replace(/:/g, "");
  const skin = `yalda-skin-${uid}`;
  const pith = `yalda-pith-${uid}`;

  const arils = [
    [15.2, 18.4], [18.6, 17.2], [21.8, 18.6], [13.8, 21.8], [17.2, 21], [20.6, 21.6],
    [23.4, 21.4], [15.4, 25], [18.8, 24.6], [22, 24.8], [17.4, 28], [20.6, 27.8],
  ];

  return (
    <svg viewBox="0 0 36 36" aria-hidden="true" className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" fill="none">
      <defs>
        <radialGradient id={skin} cx="13" cy="12" r="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#e2574c" />
          <stop offset="0.6" stopColor="#a8202b" />
          <stop offset="1" stopColor="#6c1020" />
        </radialGradient>
        <radialGradient id={pith} cx="18.5" cy="22" r="10" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fbe9d2" />
          <stop offset="1" stopColor="#f1cfae" />
        </radialGradient>
      </defs>

      {/* Crown (calyx) */}
      <path
        d="M14.6 7.8 L15.6 4.6 L17.2 6.8 L18.4 3.8 L19.6 6.8 L21.2 4.6 L22 7.8 Z"
        fill="#8d1a26"
        stroke="#5a0d18"
        strokeWidth="0.6"
        strokeLinejoin="round"
      />

      {/* Fruit body */}
      <path
        d="M18.3 7.4 C26.6 7.4, 31.6 13.4, 31.6 20.6 C31.6 27.8, 25.6 32.6, 18.3 32.6 C11 32.6, 5 27.8, 5 20.6 C5 13.4, 10 7.4, 18.3 7.4 Z"
        fill={`url(#${skin})`}
      />

      {/* Opened wedge revealing the pith */}
      <path
        d="M11 16.2 C13.6 14.4, 23.4 14.4, 26 16.2 C28.2 20.4, 26.6 28.6, 18.5 30.4 C10.4 28.6, 8.8 20.4, 11 16.2 Z"
        fill={`url(#${pith})`}
      />

      {/* Ruby arils */}
      {arils.map(([cx, cy], i) => (
        <motion.ellipse
          key={i}
          cx={cx}
          cy={cy}
          rx="1.55"
          ry="1.75"
          fill={i % 3 === 0 ? "#c21f35" : i % 3 === 1 ? "#d8344a" : "#a3172b"}
          animate={reducedMotion ? undefined : { opacity: [0.85, 1, 0.85] }}
          transition={{ duration: 2.6, delay: i * 0.18, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
      {arils.map(([cx, cy], i) => (
        <circle key={`h-${i}`} cx={cx - 0.5} cy={cy - 0.6} r="0.42" fill="#ffd9dc" opacity="0.85" />
      ))}

      {/* Skin highlight */}
      <path
        d="M9.2 13.4 C10.4 11.2, 12.6 9.8, 14.8 9.4"
        stroke="#f6a196"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}

/** Small watermelon wedge — the other Yalda table staple. */
function WatermelonWedge() {
  return (
    <svg viewBox="0 0 32 20" aria-hidden="true" className="hidden h-4 w-7 shrink-0 md:block" fill="none">
      <path d="M2 3 H30 C30 11, 23.8 17.4, 16 17.4 C8.2 17.4, 2 11, 2 3 Z" fill="#2f6b3c" />
      <path d="M3.6 3 H28.4 C28.2 10, 22.6 15.6, 16 15.6 C9.4 15.6, 3.8 10, 3.6 3 Z" fill="#cfe3b0" />
      <path d="M5 3 H27 C26.6 9.2, 21.8 14, 16 14 C10.2 14, 5.4 9.2, 5 3 Z" fill="#e0475a" />
      {[[10, 6], [16, 8.6], [22, 6], [13, 10.6], [19, 10.6]].map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx="0.8" ry="1.2" fill="#2a1418" />
      ))}
    </svg>
  );
}

/** Crescent moon with a soft glow — the longest night. */
function Crescent() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="hidden h-4 w-4 shrink-0 md:block" fill="none">
      <path
        d="M13.6 2.6 C9.4 3.4, 6.6 7.2, 7.2 11.4 C7.8 15.4, 11.4 18.2, 15.4 17.6 C13.2 19.2, 10.2 19.6, 7.6 18.4 C3.6 16.6, 1.6 12, 3.2 7.8 C4.6 4.2, 8.8 1.8, 13.6 2.6 Z"
        fill="#f3d9a4"
      />
    </svg>
  );
}

/* ---------- Pomegranate-seed shower ---------- */

const SEED_COLORS = ["#c21f35", "#d8344a", "#e2574c", "#a3172b", "#f3d9a4"];

const SEEDS = Array.from({ length: 24 }, (_, i) => {
  const ratio = i / 23;
  const wave = Math.sin(i * 2.3);
  return {
    id: i,
    xStart: 5 + ratio * 90,
    driftX: Math.round(wave * 28),
    fallY: 48 + (i % 4) * 16,
    rotate: (i % 2 === 0 ? 1 : -1) * (60 + (i % 5) * 30),
    delay: (i % 6) * 0.06,
    duration: 1.3 + (i % 4) * 0.2,
    color: SEED_COLORS[i % SEED_COLORS.length],
    scale: 0.8 + (i % 3) * 0.2,
  };
});

function SeedShower({ burstKey }: { burstKey: number }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-28 overflow-hidden">
      <AnimatePresence>
        {SEEDS.map((p) => (
          <motion.span
            key={`${burstKey}-${p.id}`}
            initial={{ opacity: 0, y: -6, x: 0, rotate: 0, scale: 0.5 }}
            animate={{
              opacity: [0, 1, 1, 0],
              y: [0, p.fallY * 0.55, p.fallY],
              x: [0, p.driftX * 0.6, p.driftX],
              rotate: p.rotate,
              scale: p.scale,
            }}
            transition={{ duration: p.duration, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
            style={{ left: `${p.xStart}%` }}
            className="absolute top-2"
          >
            <svg viewBox="0 0 8 10" className="h-2.5 w-2" fill="none">
              <path d="M4 0.6 C6.4 2.4, 7.4 4.6, 7.4 6.4 C7.4 8.2, 5.9 9.4, 4 9.4 C2.1 9.4, 0.6 8.2, 0.6 6.4 C0.6 4.6, 1.6 2.4, 4 0.6 Z" fill={p.color} />
              <circle cx="3" cy="4.6" r="0.8" fill="#ffd9dc" opacity="0.8" />
            </svg>
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}

/* ---------- Banner ---------- */

export function YaldaHeader({
  userId,
  isOffline = false,
}: {
  userId?: number | null;
  isOffline?: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [active, setActive] = useState<boolean>(() => isYaldaBannerActive(userId, isOffline));
  const [burstId, setBurstId] = useState(0);
  const [burstVisible, setBurstVisible] = useState(false);

  const scatterSeeds = useCallback(() => {
    if (prefersReducedMotion) return;
    setBurstId((n) => n + 1);
    setBurstVisible(true);
  }, [prefersReducedMotion]);

  useEffect(() => {
    if (!burstVisible) return;
    const timer = window.setTimeout(() => setBurstVisible(false), 2200);
    return () => window.clearTimeout(timer);
  }, [burstVisible, burstId]);

  // Re-check at the window's start/end boundaries and whenever the tab regains focus.
  useEffect(() => {
    let boundaryTimer: number | null = null;

    const sync = () => {
      setActive(isYaldaBannerActive(userId, isOffline));
      const now = Date.now();
      const next = [YALDA_START.getTime(), YALDA_END.getTime()].find((t) => t > now);
      if (boundaryTimer !== null) window.clearTimeout(boundaryTimer);
      boundaryTimer = null;
      if (next !== undefined) {
        // Cap the delay to avoid setTimeout overflow for far-away boundaries.
        const delay = Math.min(Math.max(1000, next - now + 500), 6 * 60 * 60 * 1000);
        boundaryTimer = window.setTimeout(sync, delay);
      }
    };

    sync();
    const onVisibility = () => {
      if (document.visibilityState === "visible") sync();
    };
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (boundaryTimer !== null) window.clearTimeout(boundaryTimer);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [userId, isOffline]);

  // One gentle seed shower when the banner first appears.
  useEffect(() => {
    if (!active || prefersReducedMotion) return;
    const timer = window.setTimeout(() => {
      setBurstId((n) => n + 1);
      setBurstVisible(true);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [active, prefersReducedMotion]);

  if (!active) return null;

  return (
    <MotionConfig reducedMotion="user">
      <div
        role="region"
        aria-label="Happy Yalda Night, Atiye"
        className="relative overflow-x-clip border-b border-[#f3d9a4]/15 bg-[linear-gradient(100deg,#1a1226_0%,#3a1228_48%,#1a2036_100%)] text-[#f6ead6]"
      >
        <StarField reducedMotion={prefersReducedMotion} />
        {burstVisible && <SeedShower burstKey={burstId} />}

        <div className="relative mx-auto flex min-h-12 max-w-6xl items-center justify-between gap-2 px-3 py-1.5 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center justify-center gap-2 sm:gap-3">
            <PomegranateEmblem reducedMotion={prefersReducedMotion} />

            <Crescent />

            <p className="flex min-w-0 items-baseline gap-2 truncate text-xs leading-snug sm:text-sm">
              <span
                lang="fa"
                dir="rtl"
                className="shrink-0 text-[0.95rem] font-semibold text-[#f3d9a4] sm:text-base"
              >
                شب یلدا مبارک
              </span>
              <span className="hidden text-[#f6ead6]/45 sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="truncate">
                <span className="hidden font-medium text-[#f6ead6]/85 sm:inline">Happy Yalda, </span>
                <span className="font-semibold tracking-tight text-[#ffb3b8]">Atiye</span>
              </span>
            </p>

            <WatermelonWedge />

            <span className="hidden shrink-0 rounded-full border border-[#f3d9a4]/25 bg-[#f3d9a4]/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#f3d9a4] lg:inline-flex">
              The longest night · Dec 21
            </span>
          </div>

          {!prefersReducedMotion && (
            <button
              type="button"
              onClick={scatterSeeds}
              aria-label="Scatter pomegranate seeds"
              title="Scatter pomegranate seeds"
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#f3d9a4]/30 bg-[#f6ead6]/8 px-2.5 text-[11px] font-semibold text-[#f6ead6] transition-colors hover:bg-[#c21f35]/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3d9a4]/70 sm:h-7"
            >
              <svg viewBox="0 0 8 10" aria-hidden="true" className="h-3 w-2.5" fill="none">
                <path d="M4 0.6 C6.4 2.4, 7.4 4.6, 7.4 6.4 C7.4 8.2, 5.9 9.4, 4 9.4 C2.1 9.4, 0.6 8.2, 0.6 6.4 C0.6 4.6, 1.6 2.4, 4 0.6 Z" fill="#e2574c" />
                <circle cx="3" cy="4.6" r="0.8" fill="#ffd9dc" />
              </svg>
              <span className="hidden sm:inline">Scatter seeds</span>
            </button>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}
