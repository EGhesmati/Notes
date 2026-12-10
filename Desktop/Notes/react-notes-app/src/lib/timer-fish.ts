export const FISH_PER_POM = 2;
export const MAX_VESSEL_FISH = 64;

/**
 * Computes continuous pomodoro progress for the current timer cycle.
 * Once a focus session completes and increments completedPoints, avoids double-counting pomodoroProgress.
 */
export function computeTimerVisualPoints({
  phase,
  secondsLeft,
  running,
  completedPoints,
  pomodoroProgress,
}: {
  phase: "focus" | "short-break" | "long-break";
  secondsLeft: number;
  running: boolean;
  completedPoints: number;
  pomodoroProgress: number;
}): number {
  const isFocus = phase === "focus";
  const isFocusComplete = isFocus && secondsLeft <= 0 && !running;
  const inFlightProgress =
    isFocus && !(isFocusComplete && completedPoints > 0)
      ? Math.min(1, Math.max(0, pomodoroProgress))
      : 0;
  return Math.max(0, completedPoints) + inFlightProgress;
}

/**
 * Returns the number of koi swimming in the focus vessel for the given progress:
 * 0 min -> 0 fish, 0.5 pom -> 1 fish, 1 pom -> 2 fish, scaling +2 per pom.
 */
export function fishCountForProgress(visualPoints: number): number {
  if (!Number.isFinite(visualPoints) || visualPoints <= 0) return 0;
  return Math.min(MAX_VESSEL_FISH, Math.floor(visualPoints * FISH_PER_POM + 1e-9));
}

/**
 * Water fill level [0..1] for the focus vessel: starts empty at 0 progress,
 * builds a comfortable starter basin across the first pom for the first two koi,
 * then climbs smoothly to 100% across the cycle target.
 */
export function computeVesselWaterLevel(visualPoints: number, totalPoints: number): number {
  const safeVisual = Math.max(0, visualPoints);
  const rawLevel = Math.min(1, safeVisual / Math.max(1, totalPoints));
  const introBasin = Math.min(1, safeVisual) * 0.2;
  return Math.min(1, introBasin + rawLevel * 0.8);
}
