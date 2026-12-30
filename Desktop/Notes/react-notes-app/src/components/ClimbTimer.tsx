import type { TimerPhase } from "./PomodoroTimer";
import { PixiWater, type CompanionKoiStyle } from "./PixiWater";
import {
  computeTimerVisualPoints,
  computeVesselWaterLevel,
  fishCountForProgress,
} from "@/lib/timer-fish";

function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

const PHASE_LABEL: Record<TimerPhase, string> = {
  focus: "Focus",
  "short-break": "Short break",
  "long-break": "Long break",
};

const PHASE_STATUS: Record<TimerPhase, string> = {
  focus: "Deep work",
  "short-break": "Short break",
  "long-break": "Long break",
};

export function ClimbTimer({
  secondsLeft,
  duration,
  phase,
  running,
  pomodoroProgress,
  completedPoints,
  totalPoints,
  activeKoiIds,
  pondTheme,
  focusMinutes = 0,
  focusSessions = 0,
  companionActive = false,
  companionKoiStyle = null,
  companionRippleSeq = 0,
  companionRippleTone = null,
  companionRippleActive = false,
}: {
  secondsLeft: number;
  duration: number;
  phase: TimerPhase;
  running: boolean;
  pomodoroProgress: number;
  completedPoints: number;
  totalPoints: number;
  activeKoiIds?: string[];
  pondTheme?: string;
  focusMinutes?: number;
  focusSessions?: number;
  companionActive?: boolean;
  companionKoiStyle?: CompanionKoiStyle | null;
  companionRippleSeq?: number;
  companionRippleTone?: CompanionKoiStyle | null;
  companionRippleActive?: boolean;
}) {
  const isFocus = phase === "focus";
  const paused = !running && secondsLeft !== duration;
  const visualPoints = computeTimerVisualPoints({
    phase,
    secondsLeft,
    running,
    completedPoints,
    pomodoroProgress,
  });
  const baseWaterLevel = computeVesselWaterLevel(visualPoints, totalPoints);
  // Keep a calm starter basin whenever a companion koi is swimming (or a ripple just arrived)
  // so the partner koi is always visible in serene water even before the user starts focusing.
  const waterLevel =
    companionActive || companionRippleActive
      ? Math.max(baseWaterLevel, companionActive ? 0.28 : 0.22)
      : baseWaterLevel;
  const fishCount = fishCountForProgress(visualPoints);
  const status = isFocus && secondsLeft <= 0 && !running
    ? "Focus complete"
    : running ? PHASE_STATUS[phase] : paused ? "Paused" : "Ready";

  return (
    <div className="relative aspect-square w-[13.5rem] max-w-full sm:w-[14.5rem]">
      <div className="absolute inset-0 overflow-hidden rounded-full border border-primary/35 bg-background shadow-[inset_0_0_0_1px_hsl(var(--foreground)/0.025),inset_0_-10px_24px_hsl(var(--foreground)/0.025)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.32)]">
        <PixiWater
          waterLevel={waterLevel}
          running={running}
          paused={paused}
          completedPoints={Math.floor(visualPoints)}
          fishCount={fishCount}
          activeKoiIds={activeKoiIds}
          pondTheme={pondTheme}
          focusMinutes={focusMinutes}
          focusSessions={focusSessions}
          companionActive={companionActive}
          companionKoiStyle={companionKoiStyle}
          companionRippleSeq={companionRippleSeq}
          companionRippleTone={companionRippleTone}
        />
        <div className="pointer-events-none absolute inset-1 rounded-full border border-white/25" />
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-[9%] z-10 flex justify-center">
        <div className="flex flex-col items-center text-center">
          <span className="text-[10px] font-semibold uppercase tracking-[0.34em] text-muted-foreground">{PHASE_LABEL[phase]}</span>
          <span className="mt-1 font-sans text-[2.75rem] font-extralight tracking-tight tabular-nums text-foreground sm:text-[3rem]">{formatTime(secondsLeft)}</span>
          <span className="mt-3 rounded-full border border-primary/25 bg-background/90 px-2.5 py-0.5 text-[10px] font-medium text-foreground/80 shadow-xs">
            {running && isFocus ? <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-primary" /> : null}
            {status}
          </span>
        </div>
      </div>
      <div className="pointer-events-none absolute bottom-[6%] left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1 text-[10px] font-semibold tabular-nums text-foreground">
        <span className="rounded-full bg-background/80 px-2 py-0.5 shadow-xs">
          {Math.min(totalPoints, Math.max(0, Math.floor(completedPoints)))} / {totalPoints}
        </span>
        <div className="h-0.5 w-10 overflow-hidden rounded-full bg-foreground/15">
          <div className="h-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, (completedPoints / Math.max(1, totalPoints)) * 100))}%` }} />
        </div>
      </div>
    </div>
  );
}