import { useState, useEffect, useCallback, useMemo } from "react";

export type Phase = "focus" | "short-break" | "long-break";

export interface PomoStat {
  ts: number;
  duration: number; // seconds
  phase: Phase;
  noteId?: number | null;
}

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

export function statsKey(userId: number): string {
  return `pomodoro_stats_${userId}`;
}

export function loadStats(userId: number): PomoStat[] {
  try {
    const raw = localStorage.getItem(statsKey(userId));
    if (!raw) return [];
    return JSON.parse(raw) as PomoStat[];
  } catch {
    return [];
  }
}

export function saveStats(userId: number, stats: PomoStat[]): void {
  try {
    localStorage.setItem(statsKey(userId), JSON.stringify(stats));
    try {
      window.dispatchEvent(
        new StorageEvent("storage", { key: statsKey(userId), newValue: JSON.stringify(stats) }),
      );
    } catch {
      // dispatch not supported (e.g. some test environments) — local write already done
    }
  } catch {
    // localStorage full or disabled — ignore, stats stay in-memory only
  }
}

// ---- Daily focus goal (per user, stored locally) ----

const DEFAULT_DAILY_GOAL_MIN = 240; // 4h

export function dailyGoalKey(userId: number): string {
  return `pomodoro_daily_goal_${userId}`;
}

export function getDailyGoal(userId: number): number {
  try {
    const raw = localStorage.getItem(dailyGoalKey(userId));
    const n = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(n) && n > 0 ? n : DEFAULT_DAILY_GOAL_MIN;
  } catch {
    return DEFAULT_DAILY_GOAL_MIN;
  }
}

export function setDailyGoal(userId: number, minutes: number): void {
  const safe = Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_DAILY_GOAL_MIN;
  try {
    localStorage.setItem(dailyGoalKey(userId), String(safe));
  } catch {
    // ignore
  }
}

// ---- Focus day boundary (local time) ----
// A focus usage day runs from 04:00 to 03:59:59 the next morning so late-night
// sessions after midnight still count toward the same day for night owls.

export const FOCUS_DAY_START_HOUR = 4;

/** Start of the focus day (04:00 local time) that contains `input`. */
export function getFocusDayStart(input: Date | number = new Date()): Date {
  const d = new Date(input);
  if (d.getHours() < FOCUS_DAY_START_HOUR) {
    d.setDate(d.getDate() - 1);
  }
  d.setHours(FOCUS_DAY_START_HOUR, 0, 0, 0);
  return d;
}

/** Local YYYY-MM-DD key for the focus day containing `input` (day ends at 04:00). */
export function getFocusDayKey(input: Date | number = new Date()): string {
  const d = getFocusDayStart(input);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** DST-safe consecutive-day ordinal for the focus day containing `input`. */
export function getFocusDayOrdinal(input: Date | number): number {
  const d = getFocusDayStart(input);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/** Start of the Monday-anchored focus week (Monday 04:00 local time) containing `input`. */
export function getFocusWeekStart(input: Date | number = new Date()): Date {
  const start = getFocusDayStart(input);
  const diffToMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - diffToMonday);
  start.setHours(FOCUS_DAY_START_HOUR, 0, 0, 0);
  return start;
}

/** Start of the focus month (1st of month at 04:00 local time) containing `input`. */
export function getFocusMonthStart(input: Date | number = new Date()): Date {
  const start = getFocusDayStart(input);
  return new Date(start.getFullYear(), start.getMonth(), 1, FOCUS_DAY_START_HOUR, 0, 0, 0);
}

/** Start of the focus year (Jan 1 at 04:00 local time) containing `input`. */
export function getFocusYearStart(input: Date | number = new Date()): Date {
  const start = getFocusDayStart(input);
  return new Date(start.getFullYear(), 0, 1, FOCUS_DAY_START_HOUR, 0, 0, 0);
}

// ---- Sisyphus ascent (per user, stored locally) ----
// Every completed focus session rolls the boulder one step up the mountain.
// Abandoning a session rolls it back to the last checkpoint (every N steps,
// N is user-configurable with a default of 4).
// The climb resets at the start of each focus day (04:00 local time).

export const DEFAULT_ASCENT_MAX = 16;
export const ASCENT_MAX = DEFAULT_ASCENT_MAX;

export function ascentLimitKey(userId: number): string {
  return `pomodoro_total_points_${userId}`;
}

export function getAscentLimit(userId: number): number {
  try {
    const raw = localStorage.getItem(ascentLimitKey(userId));
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n >= 4 ? Math.min(64, Math.round(n)) : DEFAULT_ASCENT_MAX;
  } catch {
    return DEFAULT_ASCENT_MAX;
  }
}

export function setAscentLimit(userId: number, points: number): void {
  const safe = Number.isFinite(points) && points >= 4 ? Math.min(64, Math.round(points)) : DEFAULT_ASCENT_MAX;
  try {
    localStorage.setItem(ascentLimitKey(userId), String(safe));
  } catch {
    // ignore
  }
}

export function ascentKey(userId: number): string {
  return `pomodoro_ascent_${userId}`;
}

interface AscentState {
  height: number;
  date: string;
}

function todayStr(): string {
  return getFocusDayKey();
}

export function getAscent(userId: number): number {
  try {
    const raw = localStorage.getItem(ascentKey(userId));
    if (!raw) return 0;
    const state = JSON.parse(raw) as AscentState;
    if (state.date !== todayStr() || !Number.isFinite(state.height)) return 0;
    return Math.max(0, Math.floor(state.height));
  } catch {
    return 0;
  }
}

function writeAscent(userId: number, height: number): void {
  const state: AscentState = { height: Math.max(0, Math.floor(height)), date: todayStr() };
  try {
    localStorage.setItem(ascentKey(userId), JSON.stringify(state));
  } catch {
    // ignore
  }
}

/** Roll the boulder one step up after a completed focus session. */
export function incrementAscent(userId: number): number {
  const next = getAscent(userId) + 1;
  writeAscent(userId, next);
  return next;
}

/** Reset the accumulated lighthouse points without changing timer state. */
export function resetAscent(userId: number): void {
  writeAscent(userId, 0);
}

export function setAscent(userId: number, points: number): number {
  const next = Math.max(0, Math.floor(points));
  writeAscent(userId, next);
  return next;
}

/**
 * Abandoned a focus session: the boulder falls back to the last checkpoint
 * (every `step` steps, default 4). At height 1 it falls all the way down.
 */
export function rollbackAscent(userId: number, step: number = 4): number {
  const current = getAscent(userId);
  const limit = getAscentLimit(userId);
  const clamped = Math.max(1, Math.min(limit, Math.round(step)));
  const checkpoint = Math.floor(current / clamped) * clamped;
  writeAscent(userId, checkpoint);
  return checkpoint;
}

// Weekly goal (minutes per week, stored locally).
const DEFAULT_WEEKLY_GOAL_MIN = 1680; // 28h

export function weeklyGoalKey(userId: number): string {
  return `pomodoro_weekly_goal_${userId}`;
}

export function getWeeklyGoal(userId: number): number {
  try {
    const raw = localStorage.getItem(weeklyGoalKey(userId));
    const n = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(n) && n > 0 ? n : DEFAULT_WEEKLY_GOAL_MIN;
  } catch {
    return DEFAULT_WEEKLY_GOAL_MIN;
  }
}

export function setWeeklyGoal(userId: number, minutes: number): void {
  const safe = Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_WEEKLY_GOAL_MIN;
  try {
    localStorage.setItem(weeklyGoalKey(userId), String(safe));
  } catch {
    // ignore
  }
}

// Monthly goal (minutes per month, stored locally).
const DEFAULT_MONTHLY_GOAL_MIN = 7200; // 120h

export function monthlyGoalKey(userId: number): string {
  return `pomodoro_monthly_goal_${userId}`;
}

export function getMonthlyGoal(userId: number): number {
  try {
    const raw = localStorage.getItem(monthlyGoalKey(userId));
    const n = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(n) && n > 0 ? n : DEFAULT_MONTHLY_GOAL_MIN;
  } catch {
    return DEFAULT_MONTHLY_GOAL_MIN;
  }
}

export function setMonthlyGoal(userId: number, minutes: number): void {
  const safe = Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_MONTHLY_GOAL_MIN;
  try {
    localStorage.setItem(monthlyGoalKey(userId), String(safe));
  } catch {
    // ignore
  }
}

// Yearly goal (minutes per year, stored locally).
const DEFAULT_YEARLY_GOAL_MIN = 87600; // 1460h ≈ 60.8d

export function yearlyGoalKey(userId: number): string {
  return `pomodoro_yearly_goal_${userId}`;
}

export function getYearlyGoal(userId: number): number {
  try {
    const raw = localStorage.getItem(yearlyGoalKey(userId));
    const n = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(n) && n > 0 ? n : DEFAULT_YEARLY_GOAL_MIN;
  } catch {
    return DEFAULT_YEARLY_GOAL_MIN;
  }
}

export function setYearlyGoal(userId: number, minutes: number): void {
  const safe = Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_YEARLY_GOAL_MIN;
  try {
    localStorage.setItem(yearlyGoalKey(userId), String(safe));
  } catch {
    // ignore
  }
}

/** Today's focus activity using focus-day boundaries (04:00 to 04:00 local time). */
export function todaysFocus(stats: PomoStat[]): { minutes: number; sessions: number } {
  const startMs = getFocusDayStart().getTime();
  let minutes = 0;
  let sessions = 0;
  for (const s of stats) {
    if (s.phase !== "focus") continue;
    if (s.ts >= startMs) {
      sessions += 1;
      minutes += s.duration / 60;
    }
  }
  return { minutes: Math.round(minutes), sessions };
}

// prevents two consumers (App shell + stats popover) from double-POSTing the
// same queued items to Neon at the same time.
let _syncingUserId: number | null = null;

function statIdentity(stat: PomoStat): string {
  return JSON.stringify([stat.ts, stat.duration, stat.phase, stat.noteId ?? null]);
}

/** Push locally-queued pomodoro stats to the backend (Neon) and drop the ones that succeed. */
export async function syncStats(userId: number): Promise<void> {
  if (_syncingUserId === userId) return;
  _syncingUserId = userId;
  try {
    const token = localStorage.getItem("token");
    if (!token) return; // no auth, can't sync
    const queued = loadStats(userId);
    if (queued.length === 0) return;
    const syncedCounts = new Map<string, number>();
    for (const item of queued) {
      try {
        const res = await fetch(`${API_URL}/api/pomodoros`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            ts: item.ts,
            duration: item.duration,
            phase: item.phase,
            noteId: item.noteId ?? null,
          }),
        });
        if (res.ok) {
          const identity = statIdentity(item);
          syncedCounts.set(identity, (syncedCounts.get(identity) ?? 0) + 1);
        }
      } catch {
        // Keep failed records in the local queue for the next sync attempt.
      }
    }
    if (syncedCounts.size > 0) {
      // Merge against the latest queue so a completion added while requests
      // were in flight is not discarded when successfully synced items clear.
      const current = loadStats(userId);
      const remainingCounts = new Map(syncedCounts);
      const remaining = current.filter((item) => {
        const identity = statIdentity(item);
        const count = remainingCounts.get(identity) ?? 0;
        if (count === 0) return true;
        remainingCounts.set(identity, count - 1);
        return false;
      });
      saveStats(userId, remaining);
    }
  } finally {
    _syncingUserId = null;
  }
}

/** Record a single completed pomodoro to local storage and attempt a background sync. */
export function recordCompletion(
  userId: number,
  phase: Phase,
  duration: number,
  noteId?: number | null,
): void {
  if (phase !== "focus") return;
  const stats = loadStats(userId);
  stats.push({ ts: Date.now(), duration, phase, noteId: noteId ?? null });
  saveStats(userId, stats);
  void syncStats(userId);
}

/** Fetch the synced pomodoro records from the server. */
async function fetchServerStats(): Promise<PomoStat[] | null> {
  const token = localStorage.getItem("token");
  if (!token) return null; // not logged in
  try {
    const res = await fetch(`${API_URL}/api/pomodoros`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null; // transient failure — caller keeps previous data
    return (await res.json()) as PomoStat[];
  } catch {
    return null;
  }
}

/**
 * Reactive accessor for the complete pomodoro dataset — locally queued records
 * merged with the server-synced records. Updates live when any same-tab consumer
 * writes to the localStorage queue or the window regains focus.
 */
export function usePomodoroStats(
  userId: number,
): { stats: PomoStat[]; reload: () => void } {
  const [local, setLocal] = useState<PomoStat[]>(() => loadStats(userId));
  const [server, setServer] = useState<PomoStat[]>([]);

  const reload = useCallback(() => {
    setLocal(loadStats(userId));
  }, [userId]);

  const refreshServer = useCallback(async () => {
    if (!userId) return;
    try {
      await syncStats(userId); // push local queue → Neon
      const data = await fetchServerStats(); // pull everything back
      if (data) setServer(data); // keep previous server data on transient failure
    } catch {
      // best-effort — keep previous server data, will retry on focus
    }
  }, [userId]);

  // reactive local queue + background server refresh on every local change
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
    const onStorage = (e: StorageEvent) => {
      if (e.key === statsKey(userId)) {
        reload();
        void refreshServer();
      }
    };
    window.addEventListener("storage", onStorage);
    void refreshServer(); // initial fetch
    return () => {
      window.removeEventListener("storage", onStorage);
    };
  }, [userId, reload, refreshServer]);

  // recover from transient network failures: re-sync + re-fetch when the tab
  // regains focus. This is why a refresh "magically" fixes missing data.
  useEffect(() => {
    const onFocus = () => void refreshServer();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshServer]);

  const stats = useMemo(() => {
    // merge server + local, de-duplicating by timestamp so a record that has
    // been pushed to the server (and dropped from local) is still visible.
    const byTs = new Map<number, PomoStat>();
    for (const s of server) byTs.set(s.ts, s);
    for (const s of local) {
      if (!byTs.has(s.ts)) byTs.set(s.ts, s);
    }
    return [...byTs.values()];
  }, [server, local]);

  return { stats, reload };
}

/** Total focus seconds spent per note id. */
export function timePerNoteMap(stats: PomoStat[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const s of stats) {
    if (s.phase !== "focus") continue;
    const nid = s.noteId;
    if (!nid) continue;
    map.set(nid, (map.get(nid) ?? 0) + s.duration);
  }
  return map;
}

/** Format a number of seconds into a compact duration string like "25m" / "1h 30m". */
export function formatDuration(seconds: number): string {
  const totalMins = Math.round(seconds / 60);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

/** Calculate current focus streak (consecutive focus days with ≥1 focus session; day ends at 04:00). */
export function calculateStreak(stats: PomoStat[]): number {
  const focusStats = stats.filter((s) => s.phase === "focus");
  if (focusStats.length === 0) return 0;

  const activeDays = new Set<string>();
  for (const s of focusStats) {
    activeDays.add(getFocusDayKey(s.ts));
  }

  let streak = 0;
  const checkDate = getFocusDayStart();

  if (!activeDays.has(getFocusDayKey(checkDate))) {
    checkDate.setDate(checkDate.getDate() - 1);
  }

  for (let i = 0; i < 365; i++) {
    const dateStr = getFocusDayKey(checkDate);
    if (activeDays.has(dateStr)) {
      streak++;
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

/** Get last 7 focus days data for trend visualization (each day runs 04:00–04:00 local time). */
export interface DailyTrend {
  day: string;
  minutes: number;
  sessions: number;
}

export function getWeeklyTrend(stats: PomoStat[]): DailyTrend[] {
  const focusStats = stats.filter((s) => s.phase === "focus");
  const todayStart = getFocusDayStart();
  const result: DailyTrend[] = [];

  for (let i = 6; i >= 0; i--) {
    const startOfDay = new Date(todayStart);
    startOfDay.setDate(startOfDay.getDate() - i);
    startOfDay.setHours(FOCUS_DAY_START_HOUR, 0, 0, 0);

    const endOfDay = new Date(startOfDay);
    endOfDay.setDate(endOfDay.getDate() + 1);
    endOfDay.setHours(FOCUS_DAY_START_HOUR, 0, 0, 0);

    const startDate = startOfDay.getTime();
    const endDate = endOfDay.getTime();

    const dayStats = focusStats.filter((s) => s.ts >= startDate && s.ts < endDate);
    const dayName = startOfDay.toLocaleDateString("en-US", { weekday: "short" });
    const minutes = Math.round(dayStats.reduce((acc, s) => acc + s.duration, 0) / 60);
    const sessions = dayStats.length;

    result.push({ day: dayName, minutes, sessions });
  }

  return result;
}
