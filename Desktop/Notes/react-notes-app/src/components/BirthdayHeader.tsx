import { useEffect, useState, useCallback, useId } from "react";
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from "framer-motion";
import { Sparkles } from "lucide-react";

const BIRTHDAY_USER_ID = 56;
const BIRTHDAY_MONTH = 11; // December (0-indexed)
const BIRTHDAY_DAY = 8;

function isBirthdayBannerActive(
  userId: number | string | null | undefined,
  isOffline: boolean,
  now: Date = new Date(),
): boolean {
  if (isOffline) return false;
  if (userId === null || userId === undefined || userId === "") return false;
  return (
    Number(userId) === BIRTHDAY_USER_ID &&
    now.getMonth() === BIRTHDAY_MONTH &&
    now.getDate() === BIRTHDAY_DAY
  );
}

interface ConfettiPiece {
  id: number;
  xStart: number; // percentage 8..92
  driftX: number; // px
  fallY: number; // px
  rotate: number;
  delay: number;
  duration: number;
  color: string;
  shape: "curl" | "dot" | "diamond";
  scale: number;
}

const CONFETTI_COLORS = [
  "#d98a6c", // koi terracotta
  "#e6b87a", // gilded amber
  "#88c0d0", // nord frost
  "#e39b7e", // peach coral
  "#c8684b", // deep terracotta
  "#a3be8c", // aurora sage
];

// Deterministic gentle spread across the header width so bursts feel balanced every time.
const CONFETTI_PIECES: ConfettiPiece[] = Array.from({ length: 22 }, (_, i) => {
  const ratio = i / 21;
  const xStart = 6 + ratio * 88;
  const wave = Math.sin(i * 1.9);
  const shapes: ConfettiPiece["shape"][] = ["curl", "dot", "diamond"];
  return {
    id: i,
    xStart,
    driftX: Math.round(wave * 34),
    fallY: 54 + (i % 4) * 18,
    rotate: (i % 2 === 0 ? 1 : -1) * (120 + (i % 5) * 45),
    delay: (i % 6) * 0.055,
    duration: 1.35 + (i % 4) * 0.18,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    shape: shapes[i % shapes.length],
    scale: 0.85 + (i % 3) * 0.2,
  };
});

/** Hand-crafted Nord-palette birthday cake & candle emblem with subtle curly flourish. */
function BirthdayEmblem({ reducedMotion }: { reducedMotion: boolean | null }) {
  const uid = useId().replace(/:/g, "");
  const flameGrad = `bday-flame-${uid}`;
  const cakeGrad = `bday-cake-${uid}`;

  return (
    <svg
      viewBox="0 0 36 36"
      aria-hidden="true"
      className="h-7 w-7 shrink-0 sm:h-8 sm:w-8"
      fill="none"
    >
      <defs>
        <linearGradient id={flameGrad} x1="18" y1="4" x2="18" y2="12" gradientUnits="userSpaceOnUse">
          <stop stopColor="#faf0dc" />
          <stop offset="0.55" stopColor="#e6b87a" />
          <stop offset="1" stopColor="#d98a6c" />
        </linearGradient>
        <linearGradient id={cakeGrad} x1="8" y1="18" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#eba27e" />
          <stop offset="1" stopColor="#c8684b" />
        </linearGradient>
      </defs>

      {/* Soft round badge backing */}
      <circle
        cx="18"
        cy="18"
        r="16.5"
        className="fill-card stroke-[#c8684b]/30 dark:stroke-[#e6b87a]/35"
        strokeWidth="1.25"
      />

      {/* Playful tiny curly ribbon wisps (ferferi nod) */}
      <path
        d="M7.5 14.5 C6.2 13, 7.6 11, 9.2 11.8 C10.4 12.4, 9.6 13.9, 8.6 13.6"
        stroke="#88c0d0"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M28.5 14.5 C29.8 13, 28.4 11, 26.8 11.8 C25.6 12.4, 26.4 13.9, 27.4 13.6"
        stroke="#e6b87a"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* Candle flame */}
      <motion.path
        d="M18 5.2 C19.9 7.6, 20.4 9.5, 19.6 10.9 C19.1 11.7, 16.9 11.7, 16.4 10.9 C15.6 9.5, 16.1 7.6, 18 5.2 Z"
        fill={`url(#${flameGrad})`}
        style={{ transformOrigin: "18px 11.5px" }}
        animate={
          reducedMotion
            ? undefined
            : {
                scaleY: [1, 1.12, 0.96, 1.06, 1],
                scaleX: [1, 0.94, 1.04, 0.97, 1],
                opacity: [0.95, 1, 0.88, 1, 0.95],
              }
        }
        transition={{
          duration: 2.2,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      />

      {/* Candle stem */}
      <rect x="16.8" y="12.2" width="2.4" height="5.2" rx="1" fill="#88c0d0" />

      {/* Cake base */}
      <rect x="9.5" y="17.2" width="17" height="10.2" rx="3" fill={`url(#${cakeGrad})`} />

      {/* Frosting scallop wave */}
      <path
        d="M9.5 20.4 C11.2 22.1, 13.2 22.1, 14.8 20.4 C16.4 22.1, 19.6 22.1, 21.2 20.4 C22.8 22.1, 24.8 22.1, 26.5 20.4 L26.5 18.8 C26.5 17.9, 25.8 17.2, 24.9 17.2 L11.1 17.2 C10.2 17.2, 9.5 17.9, 9.5 18.8 Z"
        fill="#faf0dc"
      />

      {/* Plate rule */}
      <path
        d="M7.8 27.6 H28.2"
        className="stroke-foreground/25 dark:stroke-[#eceff4]/30"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Delicate curled flourish SVG flanking the greeting on wider viewports. */
function CurlyFlourish({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 40 16"
      aria-hidden="true"
      className={`hidden h-3.5 w-9 shrink-0 opacity-75 md:block ${flip ? "-scale-x-100" : ""}`}
      fill="none"
    >
      <path
        d="M2 11 C7 11, 10 4, 15 4.5 C19 4.9, 19.5 9.5, 16.2 9.8 C13.8 10, 13.5 6.8, 16.5 6.2 C22 5.1, 27 11.5, 38 8"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <circle cx="32.5" cy="4.2" r="1.2" fill="#e6b87a" />
    </svg>
  );
}

function ConfettiBurst({ burstKey }: { burstKey: number }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 z-20 h-28 overflow-hidden"
    >
      <AnimatePresence>
        {CONFETTI_PIECES.map((p) => (
          <motion.span
            key={`${burstKey}-${p.id}`}
            initial={{
              opacity: 0,
              y: -6,
              x: 0,
              rotate: 0,
              scale: 0.5,
            }}
            animate={{
              opacity: [0, 1, 1, 0],
              y: [0, p.fallY * 0.55, p.fallY],
              x: [0, p.driftX * 0.6, p.driftX],
              rotate: p.rotate,
              scale: p.scale,
            }}
            transition={{
              duration: p.duration,
              delay: p.delay,
              ease: [0.16, 1, 0.3, 1],
            }}
            style={{ left: `${p.xStart}%` }}
            className="absolute top-2"
          >
            {p.shape === "curl" ? (
              <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none">
                <path
                  d="M2 9 C2.5 5, 5.5 2.5, 8 4 C10 5.2, 8.8 8.2, 6.8 7.4 C5.4 6.8, 6.4 4.5, 10 2.5"
                  stroke={p.color}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            ) : p.shape === "diamond" ? (
              <span
                className="block h-1.5 w-1.5 rotate-45 rounded-[1px]"
                style={{ backgroundColor: p.color }}
              />
            ) : (
              <span
                className="block h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: p.color }}
              />
            )}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function BirthdayHeader({
  userId,
  isOffline = false,
}: {
  userId?: number | null;
  isOffline?: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [active, setActive] = useState<boolean>(() =>
    isBirthdayBannerActive(userId, isOffline),
  );
  const [burstId, setBurstId] = useState<number>(0);
  const [burstVisible, setBurstVisible] = useState<boolean>(false);

  const triggerCelebration = useCallback(() => {
    if (prefersReducedMotion) return;
    setBurstId((n) => n + 1);
    setBurstVisible(true);
  }, [prefersReducedMotion]);

  // Clear confetti DOM nodes after the burst finishes so no idle layers linger.
  useEffect(() => {
    if (!burstVisible) return;
    const timer = window.setTimeout(() => setBurstVisible(false), 2200);
    return () => window.clearTimeout(timer);
  }, [burstVisible, burstId]);

  // Keep active state synchronized across midnight rollovers and tab focus.
  useEffect(() => {
    let midnightTimer: number | null = null;

    const syncDate = () => {
      const nextActive = isBirthdayBannerActive(userId, isOffline);
      setActive(nextActive);

      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
      );
      const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime());
      if (midnightTimer !== null) window.clearTimeout(midnightTimer);
      midnightTimer = window.setTimeout(syncDate, msUntilMidnight);
    };

    syncDate();

    const onVisibility = () => {
      if (document.visibilityState === "visible") syncDate();
    };
    window.addEventListener("focus", syncDate);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (midnightTimer !== null) window.clearTimeout(midnightTimer);
      window.removeEventListener("focus", syncDate);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [userId, isOffline]);

  // Gentle opening burst once when the birthday header appears.
  useEffect(() => {
    if (!active || prefersReducedMotion) return;
    const timer = window.setTimeout(() => {
      setBurstId((n) => n + 1);
      setBurstVisible(true);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [active, prefersReducedMotion]);

  if (!active) return null;

  return (
    <MotionConfig reducedMotion="user">
      <div
        role="region"
        aria-label="Happy Birthday gogol ferferi"
        className="relative overflow-x-clip border-b border-[#c8684b]/22 bg-[linear-gradient(90deg,#fbf2ea_0%,#fdf8f2_52%,#eef5f9_100%)] dark:border-[#e6b87a]/22 dark:bg-[linear-gradient(90deg,#2c2326_0%,#29262f_52%,#212c36_100%)]"
      >
        {burstVisible && <ConfettiBurst burstKey={burstId} />}

        <div className="relative mx-auto flex min-h-11 max-w-6xl items-center justify-between gap-2 px-3 py-1.5 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center justify-center gap-2 sm:gap-2.5">
            <BirthdayEmblem reducedMotion={prefersReducedMotion} />

            <span className="text-[#c8684b] dark:text-[#e6b87a]">
              <CurlyFlourish />
            </span>

            <p className="min-w-0 truncate text-xs sm:text-sm leading-snug text-foreground">
              <span className="font-medium text-foreground/85">Happy Birthday, </span>
              <span className="font-semibold tracking-tight text-[#9e4429] dark:text-[#f2b396]">
                gogol ferferi
              </span>
            </p>

            <span className="text-[#2f6f8f] dark:text-[#88c0d0]">
              <CurlyFlourish flip />
            </span>

            <span className="tabular-nums hidden shrink-0 rounded-full border border-[#c8684b]/25 bg-[#d98a6c]/12 px-2 py-0.5 text-[11px] font-semibold text-[#8a3c24] dark:border-[#e6b87a]/25 dark:bg-[#e6b87a]/12 dark:text-[#f2cfa0] sm:inline-flex">
              Dec 8
            </span>
          </div>

          {!prefersReducedMotion && (
            <button
              type="button"
              onClick={triggerCelebration}
              aria-label="Celebrate with confetti"
              title="Celebrate"
              className="inline-flex h-8 sm:h-7 shrink-0 items-center gap-1.5 rounded-full border border-[#c8684b]/30 bg-card/85 px-2.5 text-[11px] font-semibold text-[#8a3c24] shadow-2xs transition-colors hover:bg-[#d98a6c]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-[#e6b87a]/30 dark:bg-card/65 dark:text-[#f2cfa0] dark:hover:bg-[#e6b87a]/15"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Celebrate</span>
            </button>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}
