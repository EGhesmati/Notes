import {
  FOCUS_DAY_START_HOUR,
  calculateStreak,
  getFocusDayKey,
  getFocusDayOrdinal,
  getFocusMonthStart,
  type PomoStat,
} from "@/hooks/use-pomodoro-stats";
import type { NoteItem } from "@/types";

export type AnalysisPeriod = "month" | "all";
export type Severity = "high" | "medium" | "low";

export interface TimeBucketStat {
  id: "morning" | "afternoon" | "evening" | "late-night";
  label: string;
  rangeLabel: string;
  sessions: number;
  seconds: number;
  pct: number;
}

export interface WeekdayStat {
  dayIndex: number; // 0=Mon .. 6=Sun
  shortLabel: string;
  fullLabel: string;
  totalSeconds: number;
  activeDays: number;
  avgPerActiveDaySec: number;
  sessions: number;
}

export interface DurationBucketStat {
  id: string;
  label: string;
  sessions: number;
  seconds: number;
}

export interface BottleneckFinding {
  id: string;
  severity: Severity;
  title: string;
  metric: string;
  diagnosis: string;
  fix: string;
  actionTitle: string;
  actionDetail: string;
}

export interface StrengthFinding {
  id: string;
  title: string;
  detail: string;
}

export interface LateNightImpact {
  lateNightDays: number;
  afterLateAvgSec: number;
  afterLateZeroPct: number;
  normalDays: number;
  afterNormalAvgSec: number;
  afterNormalZeroPct: number;
  dropPct: number; // positive means next day is worse after late-night work
}

export interface ProductivityReport {
  period: AnalysisPeriod;
  totalSeconds: number;
  totalSessions: number;
  realSessions: number; // >= 10m
  microSessions: number; // <= 60s
  activeDays: number;
  spanDays: number;
  consistencyPct: number;
  avgPerActiveDaySec: number;
  days4hPlus: number;
  days4hPlusPct: number;
  currentStreak: number;
  longestStreak: number;

  // Rhythm
  timeBuckets: TimeBucketStat[];
  hourlyStarts: number[]; // length 24, count of real sessions starting in each local hour
  peakStartHour: number | null;
  medianFirstStartHour: number | null;
  pctDaysStartedAfter17: number;
  weekdays: WeekdayStat[];
  strongestDay: WeekdayStat | null;
  weakestWeekday: WeekdayStat | null;

  // Cadence & Recovery
  durationBuckets: DurationBucketStat[];
  marathonPct: number; // % of real sessions >= 90m
  medianInterGapMin: number | null;
  longGapPct: number; // % of inter-session gaps >= 120m
  interGapSampleCount: number;
  lateNightImpact: LateNightImpact | null;

  // Focus clarity
  linkedSessions: number;
  unlinkedSessions: number;
  unlinkedPct: number;
  unlinkedSeconds: number;
  openNotes: number;
  completedNotes: number;
  overdueNotes: number;

  // Coaching
  strengths: StrengthFinding[];
  bottlenecks: BottleneckFinding[];
}

export function formatHoursCompact(seconds: number): string {
  const totalMins = Math.round(seconds / 60);
  if (totalMins <= 0) return "0m";
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatHourLabel(hour: number): string {
  const h = ((Math.round(hour) % 24) + 24) % 24;
  return `${String(h).padStart(2, "0")}:00`;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

const WEEKDAY_META: Array<{ short: string; full: string }> = [
  { short: "Mon", full: "Monday" },
  { short: "Tue", full: "Tuesday" },
  { short: "Wed", full: "Wednesday" },
  { short: "Thu", full: "Thursday" },
  { short: "Fri", full: "Friday" },
  { short: "Sat", full: "Saturday" },
  { short: "Sun", full: "Sunday" },
];

export function analyzeProductivity(
  rawStats: readonly PomoStat[],
  notes: readonly NoteItem[],
  period: AnalysisPeriod,
  now: Date = new Date(),
): ProductivityReport {
  // Deduplicate focus sessions by timestamp just like usePomodoroStats
  const dedupMap = new Map<number, PomoStat>();
  for (const s of rawStats) {
    if (s.phase !== "focus" || !Number.isFinite(s.ts) || !Number.isFinite(s.duration) || s.duration <= 0) {
      continue;
    }
    dedupMap.set(s.ts, s);
  }
  const allFocus = Array.from(dedupMap.values()).sort((a, b) => a.ts - b.ts);
  const monthStartMs = getFocusMonthStart(now).getTime();
  const sessions = period === "month" ? allFocus.filter((s) => s.ts >= monthStartMs) : allFocus;

  const totalSeconds = sessions.reduce((acc, s) => acc + s.duration, 0);
  const totalSessions = sessions.length;
  const realSessionsList = sessions.filter((s) => s.duration >= 600);
  const microSessions = sessions.filter((s) => s.duration <= 60).length;

  // Group sessions by focus day
  interface DayAgg {
    key: string;
    ordinal: number;
    seconds: number;
    sessions: PomoStat[];
    hasPostMidnight: boolean;
    firstRealStartNormHour: number | null;
  }
  const byDay = new Map<string, DayAgg>();
  for (const s of sessions) {
    const key = getFocusDayKey(s.ts);
    let agg = byDay.get(key);
    if (!agg) {
      agg = {
        key,
        ordinal: getFocusDayOrdinal(s.ts),
        seconds: 0,
        sessions: [],
        hasPostMidnight: false,
        firstRealStartNormHour: null,
      };
      byDay.set(key, agg);
    }
    agg.seconds += s.duration;
    agg.sessions.push(s);

    const endHour = new Date(s.ts).getHours();
    if (endHour >= 0 && endHour < 5) {
      agg.hasPostMidnight = true;
    }
    if (s.duration >= 600) {
      const startHour = new Date(s.ts - s.duration * 1000).getHours();
      const normHour = startHour < FOCUS_DAY_START_HOUR ? startHour + 24 : startHour;
      if (agg.firstRealStartNormHour === null || normHour < agg.firstRealStartNormHour) {
        agg.firstRealStartNormHour = normHour;
      }
    }
  }

  const activeDays = byDay.size;
  const todayOrdinal = getFocusDayOrdinal(now);
  const monthStartOrdinal = getFocusDayOrdinal(monthStartMs);
  const allStartOrdinal =
    allFocus.length > 0 ? getFocusDayOrdinal(allFocus[0].ts) : todayOrdinal;
  const spanDays =
    period === "month"
      ? Math.max(1, todayOrdinal - monthStartOrdinal + 1)
      : Math.max(1, todayOrdinal - allStartOrdinal + 1);
  const consistencyPct = Math.min(100, Math.round((activeDays / spanDays) * 100));
  const avgPerActiveDaySec = activeDays > 0 ? Math.round(totalSeconds / activeDays) : 0;

  let days4hPlus = 0;
  for (const d of byDay.values()) {
    if (d.seconds >= 14_400) days4hPlus += 1;
  }
  const days4hPlusPct = activeDays > 0 ? Math.round((days4hPlus / activeDays) * 100) : 0;

  // Streaks (current streak always uses full history so it stays consistent with Overview)
  const currentStreak = calculateStreak(allFocus);
  const sortedOrdinals = Array.from(byDay.values())
    .map((d) => d.ordinal)
    .sort((a, b) => a - b);
  let longestStreak = 0;
  let running = 0;
  for (let i = 0; i < sortedOrdinals.length; i++) {
    if (i === 0 || sortedOrdinals[i] === sortedOrdinals[i - 1] + 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
  }

  // Time-of-day distribution (estimated start time of real sessions >= 10m; fallback to all if none)
  const rhythmSource = realSessionsList.length > 0 ? realSessionsList : sessions;
  const hourlyStarts = new Array<number>(24).fill(0);
  const bucketTotals = {
    morning: { sessions: 0, seconds: 0 },
    afternoon: { sessions: 0, seconds: 0 },
    evening: { sessions: 0, seconds: 0 },
    "late-night": { sessions: 0, seconds: 0 },
  };
  let rhythmSecTotal = 0;

  for (const s of rhythmSource) {
    const startHour = new Date(s.ts - s.duration * 1000).getHours();
    hourlyStarts[startHour] += 1;
    rhythmSecTotal += s.duration;
    if (startHour >= 5 && startHour < 12) {
      bucketTotals.morning.sessions += 1;
      bucketTotals.morning.seconds += s.duration;
    } else if (startHour >= 12 && startHour < 17) {
      bucketTotals.afternoon.sessions += 1;
      bucketTotals.afternoon.seconds += s.duration;
    } else if (startHour >= 17 && startHour < 22) {
      bucketTotals.evening.sessions += 1;
      bucketTotals.evening.seconds += s.duration;
    } else {
      bucketTotals["late-night"].sessions += 1;
      bucketTotals["late-night"].seconds += s.duration;
    }
  }

  const timeBuckets: TimeBucketStat[] = [
    {
      id: "morning",
      label: "Morning",
      rangeLabel: "05:00–12:00",
      sessions: bucketTotals.morning.sessions,
      seconds: bucketTotals.morning.seconds,
      pct: rhythmSecTotal > 0 ? Math.round((bucketTotals.morning.seconds / rhythmSecTotal) * 100) : 0,
    },
    {
      id: "afternoon",
      label: "Afternoon",
      rangeLabel: "12:00–17:00",
      sessions: bucketTotals.afternoon.sessions,
      seconds: bucketTotals.afternoon.seconds,
      pct: rhythmSecTotal > 0 ? Math.round((bucketTotals.afternoon.seconds / rhythmSecTotal) * 100) : 0,
    },
    {
      id: "evening",
      label: "Evening",
      rangeLabel: "17:00–22:00",
      sessions: bucketTotals.evening.sessions,
      seconds: bucketTotals.evening.seconds,
      pct: rhythmSecTotal > 0 ? Math.round((bucketTotals.evening.seconds / rhythmSecTotal) * 100) : 0,
    },
    {
      id: "late-night",
      label: "Late night",
      rangeLabel: "22:00–05:00",
      sessions: bucketTotals["late-night"].sessions,
      seconds: bucketTotals["late-night"].seconds,
      pct:
        rhythmSecTotal > 0
          ? Math.round((bucketTotals["late-night"].seconds / rhythmSecTotal) * 100)
          : 0,
    },
  ];

  let peakStartHour: number | null = null;
  let peakCount = 0;
  for (let h = 0; h < 24; h++) {
    if (hourlyStarts[h] > peakCount) {
      peakCount = hourlyStarts[h];
      peakStartHour = h;
    }
  }

  const firstStartNormHours = Array.from(byDay.values())
    .map((d) => d.firstRealStartNormHour)
    .filter((h): h is number => h !== null);
  const medianFirstNorm = median(firstStartNormHours);
  const medianFirstStartHour = medianFirstNorm !== null ? medianFirstNorm % 24 : null;
  const daysStartedAfter17 = firstStartNormHours.filter((h) => h >= 17).length;
  const pctDaysStartedAfter17 =
    firstStartNormHours.length > 0
      ? Math.round((daysStartedAfter17 / firstStartNormHours.length) * 100)
      : 0;

  // Weekday breakdown (Mon=0 .. Sun=6)
  const weekdayMap = WEEKDAY_META.map((meta, idx) => ({
    dayIndex: idx,
    shortLabel: meta.short,
    fullLabel: meta.full,
    totalSeconds: 0,
    dayKeys: new Set<string>(),
    sessions: 0,
  }));
  for (const s of sessions) {
    const key = getFocusDayKey(s.ts);
    const [y, m, d] = key.split("-").map(Number);
    const jsDay = new Date(y, m - 1, d).getDay(); // 0=Sun..6=Sat
    const monFirst = (jsDay + 6) % 7;
    const row = weekdayMap[monFirst];
    row.totalSeconds += s.duration;
    row.sessions += 1;
    row.dayKeys.add(key);
  }
  const weekdays: WeekdayStat[] = weekdayMap.map((w) => ({
    dayIndex: w.dayIndex,
    shortLabel: w.shortLabel,
    fullLabel: w.fullLabel,
    totalSeconds: w.totalSeconds,
    activeDays: w.dayKeys.size,
    avgPerActiveDaySec: w.dayKeys.size > 0 ? Math.round(w.totalSeconds / w.dayKeys.size) : 0,
    sessions: w.sessions,
  }));

  const activeWeekdays = weekdays.filter((w) => w.activeDays > 0);
  const strongestDay =
    activeWeekdays.length > 0
      ? [...activeWeekdays].sort((a, b) => b.avgPerActiveDaySec - a.avgPerActiveDaySec)[0]
      : null;
  const monToFriActive = weekdays.slice(0, 5).filter((w) => w.activeDays > 0);
  const weakestWeekday =
    monToFriActive.length > 0
      ? [...monToFriActive].sort((a, b) => a.avgPerActiveDaySec - b.avgPerActiveDaySec)[0]
      : null;

  // Session duration profile
  const durCounts = {
    micro: { sessions: 0, seconds: 0 },
    short: { sessions: 0, seconds: 0 },
    medium: { sessions: 0, seconds: 0 },
    hour: { sessions: 0, seconds: 0 },
    marathon: { sessions: 0, seconds: 0 },
  };
  for (const s of sessions) {
    if (s.duration <= 60) {
      durCounts.micro.sessions += 1;
      durCounts.micro.seconds += s.duration;
    } else if (s.duration <= 1800) {
      durCounts.short.sessions += 1;
      durCounts.short.seconds += s.duration;
    } else if (s.duration < 3600) {
      durCounts.medium.sessions += 1;
      durCounts.medium.seconds += s.duration;
    } else if (s.duration < 5400) {
      durCounts.hour.sessions += 1;
      durCounts.hour.seconds += s.duration;
    } else {
      durCounts.marathon.sessions += 1;
      durCounts.marathon.seconds += s.duration;
    }
  }
  const durationBuckets: DurationBucketStat[] = [
    { id: "micro", label: "≤1m", ...durCounts.micro },
    { id: "short", label: "2–30m", ...durCounts.short },
    { id: "medium", label: "31–59m", ...durCounts.medium },
    { id: "hour", label: "60–89m", ...durCounts.hour },
    { id: "marathon", label: "90m+", ...durCounts.marathon },
  ];
  const marathonPct =
    realSessionsList.length > 0
      ? Math.round((durCounts.marathon.sessions / realSessionsList.length) * 100)
      : 0;

  // Inter-session break gaps on multi-session days
  const interGapsMin: number[] = [];
  for (const d of byDay.values()) {
    const reals = d.sessions.filter((s) => s.duration >= 600).sort((a, b) => a.ts - b.ts);
    for (let i = 1; i < reals.length; i++) {
      const prevEnd = reals[i - 1].ts;
      const curStart = reals[i].ts - reals[i].duration * 1000;
      const gapMin = Math.round((curStart - prevEnd) / 60_000);
      if (gapMin >= 0 && gapMin <= 720) {
        interGapsMin.push(gapMin);
      }
    }
  }
  const medianInterGapMin = median(interGapsMin);
  const longGapsCount = interGapsMin.filter((g) => g >= 120).length;
  const longGapPct =
    interGapsMin.length > 0 ? Math.round((longGapsCount / interGapsMin.length) * 100) : 0;

  // Late-night next-day hangover impact
  const byOrdinal = new Map<number, DayAgg>();
  for (const d of byDay.values()) byOrdinal.set(d.ordinal, d);

  let lateNextTotal = 0;
  let lateNextCount = 0;
  let lateNextZero = 0;
  let normalNextTotal = 0;
  let normalNextCount = 0;
  let normalNextZero = 0;

  for (const d of byDay.values()) {
    if (d.ordinal >= todayOrdinal) continue; // tomorrow hasn't finished yet
    const nextSec = byOrdinal.get(d.ordinal + 1)?.seconds ?? 0;
    if (d.hasPostMidnight) {
      lateNextTotal += nextSec;
      lateNextCount += 1;
      if (nextSec === 0) lateNextZero += 1;
    } else {
      normalNextTotal += nextSec;
      normalNextCount += 1;
      if (nextSec === 0) normalNextZero += 1;
    }
  }

  let lateNightImpact: LateNightImpact | null = null;
  if (lateNextCount >= 2 && normalNextCount >= 2) {
    const afterLateAvgSec = Math.round(lateNextTotal / lateNextCount);
    const afterNormalAvgSec = Math.round(normalNextTotal / normalNextCount);
    const dropPct =
      afterNormalAvgSec > 0
        ? Math.round(((afterNormalAvgSec - afterLateAvgSec) / afterNormalAvgSec) * 100)
        : 0;
    lateNightImpact = {
      lateNightDays: lateNextCount,
      afterLateAvgSec,
      afterLateZeroPct: Math.round((lateNextZero / lateNextCount) * 100),
      normalDays: normalNextCount,
      afterNormalAvgSec,
      afterNormalZeroPct: Math.round((normalNextZero / normalNextCount) * 100),
      dropPct,
    };
  }

  // Focus clarity & notes
  let linkedSessions = 0;
  let unlinkedSessions = 0;
  let unlinkedSeconds = 0;
  for (const s of sessions) {
    if (s.noteId) {
      linkedSessions += 1;
    } else {
      unlinkedSessions += 1;
      unlinkedSeconds += s.duration;
    }
  }
  const unlinkedPct =
    totalSessions > 0 ? Math.round((unlinkedSessions / totalSessions) * 100) : 0;

  const nowMs = now.getTime();
  let openNotes = 0;
  let completedNotes = 0;
  let overdueNotes = 0;
  for (const n of notes) {
    if (n.completed) {
      completedNotes += 1;
    } else {
      openNotes += 1;
      if (n.dueDate) {
        const dueMs = new Date(n.dueDate).getTime();
        if (Number.isFinite(dueMs) && dueMs < nowMs) overdueNotes += 1;
      }
    }
  }

  // ---- Strengths & Bottlenecks ----
  const strengths: StrengthFinding[] = [];
  const bottlenecks: BottleneckFinding[] = [];

  if (totalSessions >= 3) {
    // Strengths
    if (consistencyPct >= 65 && activeDays >= 5) {
      strengths.push({
        id: "consistency",
        title: "Strong daily presence",
        detail: `Active on ${activeDays} of ${spanDays} days (${consistencyPct}%), with a ${longestStreak}-day best streak.`,
      });
    }
    if (days4hPlusPct >= 25 && days4hPlus >= 3) {
      strengths.push({
        id: "deep-days",
        title: "Deep focus capacity",
        detail: `Hit 4h+ on ${days4hPlus} active days (${days4hPlusPct}%), averaging ${formatHoursCompact(avgPerActiveDaySec)} per active day.`,
      });
    }
    if (unlinkedPct <= 15 && totalSessions >= 5) {
      strengths.push({
        id: "linked-work",
        title: "Clear session tracking",
        detail: `${100 - unlinkedPct}% of focus blocks are linked directly to a note.`,
      });
    }
    if (
      strengths.length === 0 &&
      avgPerActiveDaySec >= 7200
    ) {
      strengths.push({
        id: "solid-volume",
        title: "Solid focus volume",
        detail: `Averaging ${formatHoursCompact(avgPerActiveDaySec)} across ${activeDays} active days.`,
      });
    }

    // Bottleneck 1: Late-start runway
    if (
      medianFirstNorm !== null &&
      (medianFirstNorm >= 15 || pctDaysStartedAfter17 >= 35) &&
      days4hPlusPct < 25
    ) {
      const targetHour = Math.max(12, Math.min(15, (medianFirstStartHour ?? 16) - 2));
      const projectedMonthlyGainH = Math.max(10, Math.round((Math.min(activeDays, 24) * 50) / 60));
      bottlenecks.push({
        id: "late-start-runway",
        severity: medianFirstNorm >= 16 || pctDaysStartedAfter17 >= 40 ? "high" : "medium",
        title: "Late first session caps daily output",
        metric: `Median first block at ${formatHourLabel(medianFirstStartHour ?? 16)} · ${days4hPlusPct}% days ≥ 4h`,
        diagnosis: `${pctDaysStartedAfter17}% of focus days start after 17:00${peakStartHour !== null ? ` (peak hour ${formatHourLabel(peakStartHour)})` : ""}. Starting late leaves too little runway to stack 4h+ days even when you show up consistently.`,
        fix: `Anchor one 45–50m ignition block before ${formatHourLabel(targetHour)}. Adding one earlier block on your current active days projects +${projectedMonthlyGainH}h/month without adding extra workdays.`,
        actionTitle: `Start 1 focus block before ${formatHourLabel(targetHour)}`,
        actionDetail: "Anchor one early ignition block before late-afternoon drift sets in.",
      });
    }

    // Bottleneck 2: Wide inter-session gaps
    if (
      interGapsMin.length >= 4 &&
      medianInterGapMin !== null &&
      (medianInterGapMin >= 45 || longGapPct >= 25)
    ) {
      bottlenecks.push({
        id: "wide-session-gaps",
        severity: medianInterGapMin >= 75 || longGapPct >= 35 ? "high" : "medium",
        title: "Long drift between consecutive sessions",
        metric: `${medianInterGapMin}m median gap · ${longGapPct}% over 2h`,
        diagnosis:
          marathonPct >= 20
            ? `Between finishing one block and starting the next, you lose a median of ${medianInterGapMin} minutes. Heavy 90m+ blocks (${marathonPct}% of sessions) often trigger long willpower recovery gaps.`
            : `On multi-session days, a median ${medianInterGapMin}-minute gap separates consecutive sessions, breaking flow and pushing remaining work late into the evening.`,
        fix: "Chain two 50m blocks with a strict 10–15m break instead of one marathon block followed by an open-ended pause. Queue the next block before stepping away.",
        actionTitle: "Chain 2 back-to-back blocks with a 10–15m break",
        actionDetail: `Shrink the ${medianInterGapMin}m inter-session drift by starting the second block right after a timed break.`,
      });
    }

    // Bottleneck 3: Late-night hangover
    const lateBucket = timeBuckets.find((b) => b.id === "late-night");
    if (
      (lateNightImpact && lateNightImpact.dropPct >= 15) ||
      (lateBucket && lateBucket.pct >= 15 && lateBucket.sessions >= 4)
    ) {
      const impactText =
        lateNightImpact && lateNightImpact.dropPct >= 10
          ? `Days after post-midnight sessions average ${formatHoursCompact(lateNightImpact.afterLateAvgSec)} vs. ${formatHoursCompact(lateNightImpact.afterNormalAvgSec)} after normal nights (${lateNightImpact.dropPct}% drop, ${lateNightImpact.afterLateZeroPct}% zero-work next days).`
          : `${lateBucket?.pct ?? 0}% of focus time (${formatHoursCompact(lateBucket?.seconds ?? 0)}) starts between 22:00 and 05:00, compressing sleep and pushing tomorrow's start even later.`;

      bottlenecks.push({
        id: "late-night-tax",
        severity: lateNightImpact && lateNightImpact.dropPct >= 20 ? "high" : "medium",
        title: "Late-night sessions tax next-day focus",
        metric:
          lateNightImpact && lateNightImpact.dropPct >= 10
            ? `-${lateNightImpact.dropPct}% output next day`
            : `${lateBucket?.pct ?? 0}% time after 22:00`,
        diagnosis: impactText,
        fix: "Set a hard midnight cutoff for starting new focus timers so today's late sprint doesn't steal tomorrow's first two hours.",
        actionTitle: "Hold a 00:00 hard cutoff for new focus blocks",
        actionDetail: "Protect sleep and tomorrow's first session by stopping timers before midnight.",
      });
    }

    // Bottleneck 4: Weekday slump
    if (
      strongestDay &&
      weakestWeekday &&
      strongestDay.avgPerActiveDaySec >= 3600 &&
      weakestWeekday.avgPerActiveDaySec < strongestDay.avgPerActiveDaySec * 0.65 &&
      activeDays >= 7
    ) {
      const weakList = weekdays
        .slice(0, 5)
        .filter(
          (w) =>
            w.activeDays > 0 && w.avgPerActiveDaySec < strongestDay.avgPerActiveDaySec * 0.65,
        )
        .sort((a, b) => a.avgPerActiveDaySec - b.avgPerActiveDaySec)
        .slice(0, 2);
      const names = weakList.map((w) => w.shortLabel).join(" & ");
      bottlenecks.push({
        id: "weekday-slump",
        severity: "medium",
        title: `Mid-week output dip on ${names}`,
        metric: `${weakestWeekday.shortLabel} ${formatHoursCompact(weakestWeekday.avgPerActiveDaySec)} vs. ${strongestDay.shortLabel} ${formatHoursCompact(strongestDay.avgPerActiveDaySec)}`,
        diagnosis: `${strongestDay.fullLabel} averages ${formatHoursCompact(strongestDay.avgPerActiveDaySec)}, while ${weakestWeekday.fullLabel} drops to ${formatHoursCompact(weakestWeekday.avgPerActiveDaySec)} per active day.`,
        fix: `Protect ${names} with a non-negotiable 2-session floor before evening so weekly volume doesn't rely on weekend catch-up.`,
        actionTitle: `Protect ${names} with a 2-session floor`,
        actionDetail: "Keep weak weekdays above 2 focus blocks instead of banking on weekend catch-up.",
      });
    }

    // Bottleneck 5: Unlinked focus time
    if (unlinkedPct >= 25 && unlinkedSessions >= 4) {
      bottlenecks.push({
        id: "unlinked-blindspot",
        severity: unlinkedPct >= 40 ? "medium" : "low",
        title: "Unlinked focus sessions hide progress",
        metric: `${unlinkedPct}% unlinked (${formatHoursCompact(unlinkedSeconds)})`,
        diagnosis: `${unlinkedSessions} of ${totalSessions} sessions have no attached note, leaving ${formatHoursCompact(unlinkedSeconds)} untraceable to any specific goal or subject.`,
        fix: "Pick a target note before clicking Start (or start directly from a note card's timer icon) so every block builds visible proof on a concrete task.",
        actionTitle: "Link every focus block to a note before starting",
        actionDetail: `Eliminate the ${unlinkedPct}% unlinked blind spot so time maps to deliverables.`,
      });
    }

    // Bottleneck 6: Consistency gap (for users who have fewer active days)
    if (consistencyPct < 50 && spanDays >= 7) {
      bottlenecks.push({
        id: "consistency-gaps",
        severity: consistencyPct < 30 ? "high" : "medium",
        title: "Off-days break weekly momentum",
        metric: `${activeDays}/${spanDays} active days (${consistencyPct}%)`,
        diagnosis: `You logged focus on ${consistencyPct}% of days in this period, creating multi-day cold starts where resuming takes extra friction.`,
        fix: "Lower the entry bar on busy days: complete one 25m starter block to keep the chain alive instead of skipping the day altogether.",
        actionTitle: "Log at least one 25m starter block on busy days",
        actionDetail: "Avoid multi-day cold starts by keeping a lightweight daily minimum.",
      });
    }

    // Bottleneck 7: Overdue tasks backlog
    if (overdueNotes >= 3) {
      bottlenecks.push({
        id: "overdue-backlog",
        severity: "low",
        title: "Overdue notes add mental drag",
        metric: `${overdueNotes} overdue note${overdueNotes === 1 ? "" : "s"}`,
        diagnosis: `${overdueNotes} open notes are past their due date, which fragments attention when deciding what to focus on next.`,
        fix: "Spend 5 minutes rescheduling, completing, or archiving stale due dates so your Focus selector only shows real priorities.",
        actionTitle: `Triage ${overdueNotes} overdue notes`,
        actionDetail: "Clear or reschedule stale due dates before your next focus session.",
      });
    }
  }

  const severityOrder: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
  bottlenecks.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  return {
    period,
    totalSeconds,
    totalSessions,
    realSessions: realSessionsList.length,
    microSessions,
    activeDays,
    spanDays,
    consistencyPct,
    avgPerActiveDaySec,
    days4hPlus,
    days4hPlusPct,
    currentStreak,
    longestStreak,
    timeBuckets,
    hourlyStarts,
    peakStartHour,
    medianFirstStartHour,
    pctDaysStartedAfter17,
    weekdays,
    strongestDay,
    weakestWeekday,
    durationBuckets,
    marathonPct,
    medianInterGapMin,
    longGapPct,
    interGapSampleCount: interGapsMin.length,
    lateNightImpact,
    linkedSessions,
    unlinkedSessions,
    unlinkedPct,
    unlinkedSeconds,
    openNotes,
    completedNotes,
    overdueNotes,
    strengths,
    bottlenecks,
  };
}
