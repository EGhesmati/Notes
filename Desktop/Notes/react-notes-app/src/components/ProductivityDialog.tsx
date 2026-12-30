import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Link2,
  Moon,
  Play,
  RefreshCw,
  Trophy,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import { AppDialog, AppDialogClose, AppDialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AwardAvatar } from "@/components/AwardAvatar";
import {
  fetchLeaderboard,
  type LeaderboardMember,
  type LeaderboardPeriodStats,
  type LeaderboardResponse,
} from "@/lib/api";
import {
  analyzeProductivity,
  formatHourLabel,
  formatHoursCompact,
  type AnalysisPeriod,
  type Severity,
} from "@/lib/productivity-analysis";
import type { PomoStat } from "@/hooks/use-pomodoro-stats";
import type { NoteItem } from "@/types";
import { cn } from "@/lib/utils";

export type InsightsTab = "coach" | "rhythm" | "group";
type GroupPeriod = "month" | "week" | "allTime";

const SEVERITY_BADGE: Record<Severity, { label: string; className: string }> = {
  high: {
    label: "High impact",
    className:
      "border-[#b53e37]/30 bg-[#b53e37]/10 text-[#9c2f29] dark:border-[#e07b72]/35 dark:bg-[#e07b72]/15 dark:text-[#f09a93]",
  },
  medium: {
    label: "Medium",
    className:
      "border-[#825915]/30 bg-[#825915]/10 text-[#734d0d] dark:border-[#ebcb8b]/35 dark:bg-[#ebcb8b]/15 dark:text-[#ebcb8b]",
  },
  low: {
    label: "Opportunity",
    className:
      "border-[#2f6f8f]/30 bg-[#2f6f8f]/10 text-[#235670] dark:border-[#88c0d0]/35 dark:bg-[#88c0d0]/15 dark:text-[#88c0d0]",
  },
};

function actionStorageKey(userId: number): string {
  return `kousha_coach_actions_v1_${userId}`;
}

function loadCompletedActions(userId: number): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(actionStorageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function saveCompletedActions(userId: number, state: Record<string, boolean>): void {
  try {
    localStorage.setItem(actionStorageKey(userId), JSON.stringify(state));
  } catch {
    // ignore storage failures
  }
}

function getPeriodStats(member: LeaderboardMember, period: GroupPeriod): LeaderboardPeriodStats {
  if (period === "week") return member.week;
  if (period === "allTime") return member.allTime;
  return member.month;
}

export function ProductivityDialog({
  open,
  onOpenChange,
  userId,
  userName,
  equippedAvatar,
  isOffline,
  pomoStats,
  notes,
  activeTab,
  onActiveTabChange,
  onStartFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: number;
  userName: string;
  equippedAvatar: string;
  isOffline: boolean;
  pomoStats: readonly PomoStat[];
  notes: readonly NoteItem[];
  activeTab?: InsightsTab;
  onActiveTabChange?: (tab: InsightsTab) => void;
  onStartFocus?: () => void;
}) {
  const [internalTab, setInternalTab] = useState<InsightsTab>("coach");
  const tab = activeTab ?? internalTab;
  const setTab = onActiveTabChange ?? setInternalTab;
  const [period, setPeriod] = useState<AnalysisPeriod>("all");
  const [groupPeriod, setGroupPeriod] = useState<GroupPeriod>("month");

  const [actionStore, setActionStore] = useState<{
    userId: number;
    map: Record<string, boolean>;
  }>(() => ({ userId, map: loadCompletedActions(userId) }));

  const completedActions = useMemo(
    () => (actionStore.userId === userId ? actionStore.map : loadCompletedActions(userId)),
    [actionStore, userId],
  );

  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbError, setLbError] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    if (isOffline) {
      setLbError("Offline mode — connect to compare with the group.");
      return;
    }
    setLbLoading(true);
    setLbError(null);
    try {
      const data = await fetchLeaderboard();
      setLeaderboard(data);
    } catch {
      setLbError("Could not reach the group leaderboard. Your personal analysis is still up to date.");
    } finally {
      setLbLoading(false);
    }
  }, [isOffline]);

  useEffect(() => {
    if (!open || isOffline) return;
    let cancelled = false;
    void fetchLeaderboard()
      .then((data) => {
        if (!cancelled) {
          setLeaderboard(data);
          setLbError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLbError(
            "Could not reach the group leaderboard. Your personal analysis is still up to date.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, isOffline]);

  const report = useMemo(
    () => analyzeProductivity(pomoStats, notes, period),
    [pomoStats, notes, period],
  );

  const toggleAction = useCallback(
    (id: string) => {
      setActionStore((prev) => {
        const base = prev.userId === userId ? prev.map : loadCompletedActions(userId);
        const next = { ...base, [id]: !base[id] };
        saveCompletedActions(userId, next);
        return { userId, map: next };
      });
    },
    [userId],
  );

  // Compute user's rank in leaderboard for the active personal period
  const selfRank = useMemo(() => {
    if (!leaderboard) return null;
    const key: GroupPeriod = period === "month" ? "month" : "allTime";
    const sorted = [...leaderboard.members]
      .filter((m) => getPeriodStats(m, key).seconds > 0 || m.isSelf)
      .sort((a, b) => getPeriodStats(b, key).seconds - getPeriodStats(a, key).seconds);
    const idx = sorted.findIndex((m) => m.isSelf);
    if (idx === -1) return null;
    return { rank: idx + 1, total: sorted.length };
  }, [leaderboard, period]);

  const rankedMembers = useMemo(() => {
    if (!leaderboard) return [];
    return [...leaderboard.members]
      .filter((m) => getPeriodStats(m, groupPeriod).seconds > 0 || m.isSelf)
      .sort((a, b) => {
        const diff = getPeriodStats(b, groupPeriod).seconds - getPeriodStats(a, groupPeriod).seconds;
        if (diff !== 0) return diff;
        return getPeriodStats(b, groupPeriod).activeDays - getPeriodStats(a, groupPeriod).activeDays;
      });
  }, [leaderboard, groupPeriod]);

  const topMemberSeconds = useMemo(() => {
    if (rankedMembers.length === 0) return 1;
    return Math.max(1, getPeriodStats(rankedMembers[0], groupPeriod).seconds);
  }, [rankedMembers, groupPeriod]);

  const selfMember = useMemo(
    () => leaderboard?.members.find((m) => m.isSelf) ?? null,
    [leaderboard],
  );

  const checkedCount = useMemo(
    () => report.bottlenecks.filter((b) => completedActions[b.id]).length,
    [report.bottlenecks, completedActions],
  );

  const maxHourCount = useMemo(
    () => Math.max(1, ...report.hourlyStarts),
    [report.hourlyStarts],
  );

  const maxWeekdayAvg = useMemo(
    () => Math.max(1, ...report.weekdays.map((w) => w.avgPerActiveDaySec)),
    [report.weekdays],
  );

  const maxDurationSessions = useMemo(
    () => Math.max(1, ...report.durationBuckets.map((d) => d.sessions)),
    [report.durationBuckets],
  );

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      contentClassName="max-w-3xl"
      align="center"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5 sm:py-3.5">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 shrink-0 text-primary" />
          <AppDialogTitle className="whitespace-nowrap text-sm font-semibold text-foreground">
            Productivity Insights
          </AppDialogTitle>
        </div>
        <div className="flex items-center gap-2">
          {tab !== "group" && (
            <div
              role="group"
              aria-label="Analysis timeframe"
              className="hidden sm:inline-flex items-center rounded-lg border border-border bg-background p-0.5"
            >
              {(
                [
                  { id: "month" as const, label: "This month" },
                  { id: "all" as const, label: "All time" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={period === opt.id}
                  onClick={() => setPeriod(opt.id)}
                  className={cn(
                    "h-7 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-colors",
                    period === opt.id
                      ? "bg-secondary text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
          <AppDialogClose
            aria-label="Close productivity insights"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </AppDialogClose>
        </div>
      </div>

      {/* Summary Metrics Strip */}
      <div className="border-b border-border/70 bg-muted/40 px-4 py-3 sm:px-5">
        {tab !== "group" && (
          <div className="mb-2.5 flex items-center justify-between sm:hidden">
            <span className="text-[11px] font-medium text-muted-foreground">Timeframe</span>
            <div
              role="group"
              aria-label="Analysis timeframe"
              className="inline-flex items-center rounded-lg border border-border bg-background p-0.5"
            >
              {(
                [
                  { id: "month" as const, label: "This month" },
                  { id: "all" as const, label: "All time" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={period === opt.id}
                  onClick={() => setPeriod(opt.id)}
                  className={cn(
                    "h-7 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-colors",
                    period === opt.id
                      ? "bg-secondary text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-5">
          <div>
            <p className="text-[11px] text-muted-foreground">Focus time</p>
            <p className="tabular-nums mt-0.5 text-sm font-semibold text-foreground">
              {formatHoursCompact(report.totalSeconds)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Active days</p>
            <p className="tabular-nums mt-0.5 text-sm font-semibold text-foreground">
              {report.activeDays}
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                ({report.consistencyPct}%)
              </span>
            </p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Avg / active day</p>
            <p className="tabular-nums mt-0.5 text-sm font-semibold text-foreground">
              {formatHoursCompact(report.avgPerActiveDaySec)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Deep days (4h+)</p>
            <p className="tabular-nums mt-0.5 text-sm font-semibold text-foreground">
              {report.days4hPlus}
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                ({report.days4hPlusPct}%)
              </span>
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-[11px] text-muted-foreground">Group rank</p>
            <p className="tabular-nums mt-0.5 text-sm font-semibold text-foreground">
              {selfRank ? `#${selfRank.rank} of ${selfRank.total}` : isOffline ? "Local" : "—"}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Productivity insights sections"
        className="flex border-b border-border/70 px-2 sm:px-3"
      >
        {(
          [
            {
              id: "coach" as const,
              label: "Coach",
              icon: AlertTriangle,
              badge: report.bottlenecks.length > 0 ? String(report.bottlenecks.length) : undefined,
            },
            {
              id: "rhythm" as const,
              label: "Rhythm",
              icon: Clock,
            },
            {
              id: "group" as const,
              label: "Leaderboard",
              icon: Users,
              badge: leaderboard ? String(leaderboard.members.length) : undefined,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setTab(item.id)}
              className={cn(
                "flex min-h-10 flex-1 sm:flex-none items-center justify-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 sm:px-3 py-2 text-xs font-medium transition-colors",
                selected
                  ? "border-primary text-[#235670] dark:text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{item.label}</span>
              {"badge" in item && item.badge && (
                <span className="tabular-nums rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="max-h-[min(calc(100svh-14rem),34rem)] overflow-y-auto px-5 py-4">
        {/* TAB 1: COACH & FIXES */}
        {tab === "coach" && (
          <div className="space-y-6">
            {report.totalSessions < 3 ? (
              <div className="rounded-xl border border-dashed border-border bg-background/60 px-6 py-10 text-center">
                <Activity className="mx-auto mb-2.5 h-7 w-7 text-muted-foreground/70" />
                <h3 className="text-sm font-semibold text-foreground">
                  Not enough sessions in {period === "month" ? "this month" : "your history"} yet
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
                  Complete at least 3 focus blocks to unlock automatic bottleneck detection, circadian
                  rhythm diagnostics, and a personalized action plan.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {period === "month" && pomoStats.length >= 3 && (
                    <Button variant="outline" size="sm" onClick={() => setPeriod("all")}>
                      Switch to All time
                    </Button>
                  )}
                  {onStartFocus && (
                    <Button
                      size="sm"
                      onClick={() => {
                        onOpenChange(false);
                        onStartFocus();
                      }}
                    >
                      <Play className="h-3.5 w-3.5" />
                      Start a focus session
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <>
                {/* Strengths */}
                {report.strengths.length > 0 && (
                  <section aria-label="What is working well">
                    <h3 className="mb-2.5 text-xs font-semibold text-foreground">
                      Working in your favor
                    </h3>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {report.strengths.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-start gap-2.5 rounded-xl border border-emerald-600/25 bg-emerald-600/8 px-3.5 py-2.5 dark:border-emerald-400/25 dark:bg-emerald-400/10"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground">{s.title}</p>
                            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                              {s.detail}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Detected Bottlenecks */}
                <section aria-label="Detected bottlenecks">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-foreground">
                      Detected bottlenecks
                    </h3>
                    <span className="tabular-nums text-[11px] text-muted-foreground">
                      Based on {report.totalSessions} session{report.totalSessions !== 1 && "s"}
                    </span>
                  </div>

                  {report.bottlenecks.length === 0 ? (
                    <div className="rounded-xl border border-border bg-background/60 px-4 py-5 text-center">
                      <CheckCircle2 className="mx-auto mb-1.5 h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      <p className="text-xs font-semibold text-foreground">
                        No major bottlenecks detected
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Your start times, break spacing, weekday balance, and note linking are all
                        within healthy ranges.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-border rounded-xl border border-border bg-card">
                      {report.bottlenecks.map((b) => {
                        const badge = SEVERITY_BADGE[b.severity];
                        return (
                          <div key={b.id} className="space-y-2 p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={cn(
                                    "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                                    badge.className,
                                  )}
                                >
                                  {badge.label}
                                </span>
                                <h4 className="text-sm font-semibold text-foreground">{b.title}</h4>
                              </div>
                              <span className="tabular-nums text-xs font-medium text-muted-foreground">
                                {b.metric}
                              </span>
                            </div>
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {b.diagnosis}
                            </p>
                            <div className="flex items-start gap-2 rounded-lg bg-secondary/70 px-3 py-2 text-xs text-foreground">
                              <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                              <span className="leading-relaxed">{b.fix}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Action Plan Checklist */}
                {report.bottlenecks.length > 0 && (
                  <section aria-label="Action plan">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-foreground">
                        Weekly action plan
                      </h3>
                      <span className="tabular-nums text-[11px] text-muted-foreground">
                        {checkedCount} of {report.bottlenecks.length} committed
                      </span>
                    </div>
                    <div className="space-y-2">
                      {report.bottlenecks.map((b) => {
                        const checked = !!completedActions[b.id];
                        return (
                          <button
                            key={b.id}
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            onClick={() => toggleAction(b.id)}
                            className={cn(
                              "flex w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                              checked
                                ? "border-primary/35 bg-primary/8 dark:bg-primary/10"
                                : "border-border bg-card hover:bg-secondary/50",
                            )}
                          >
                            <span
                              className={cn(
                                "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                                checked
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-input bg-background",
                              )}
                            >
                              {checked && <Check className="h-3 w-3" />}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p
                                className={cn(
                                  "text-xs font-semibold",
                                  checked
                                    ? "text-muted-foreground line-through"
                                    : "text-foreground",
                                )}
                              >
                                {b.actionTitle}
                              </p>
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {b.actionDetail}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {onStartFocus && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
                    <p className="text-xs text-muted-foreground">
                      Ready to test a tighter block right now?
                    </p>
                    <Button
                      size="sm"
                      onClick={() => {
                        onOpenChange(false);
                        onStartFocus();
                      }}
                    >
                      <Play className="h-3.5 w-3.5" />
                      Open Focus timer
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 2: RHYTHM & HABITS */}
        {tab === "rhythm" && (
          <div className="space-y-6">
            {report.totalSessions === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-background/60 px-6 py-10 text-center">
                <Clock className="mx-auto mb-2.5 h-7 w-7 text-muted-foreground/70" />
                <p className="text-sm font-semibold text-foreground">No sessions recorded yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Your time-of-day rhythm, weekday cadence, and break gaps will appear once you log
                  focus sessions.
                </p>
              </div>
            ) : (
              <>
                {/* Time of Day & 24h Start Histogram */}
                <section aria-label="Time of day rhythm">
                  <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-xs font-semibold text-foreground">
                      When your focus starts
                    </h3>
                    <span className="tabular-nums text-[11px] text-muted-foreground">
                      {report.medianFirstStartHour !== null
                        ? `Median first block: ${formatHourLabel(report.medianFirstStartHour)}`
                        : "Start-time distribution"}
                      {report.peakStartHour !== null
                        ? ` · Peak hour: ${formatHourLabel(report.peakStartHour)}`
                        : ""}
                    </span>
                  </div>

                  {/* 4 Time Windows */}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {report.timeBuckets.map((bucket) => {
                      const isLate = bucket.id === "late-night";
                      return (
                        <div
                          key={bucket.id}
                          className="rounded-xl border border-border bg-card px-3 py-2.5"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-medium text-foreground">
                              {bucket.label}
                            </span>
                            <span className="tabular-nums text-[11px] text-muted-foreground">
                              {bucket.pct}%
                            </span>
                          </div>
                          <p className="tabular-nums mt-1 text-sm font-semibold text-foreground">
                            {formatHoursCompact(bucket.seconds)}
                          </p>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-foreground/12">
                            <div
                              className={cn(
                                "h-full rounded-full transition-all duration-300",
                                isLate ? "bg-[#d98a6c]" : "bg-primary",
                              )}
                              style={{ width: `${Math.max(bucket.pct, bucket.sessions > 0 ? 4 : 0)}%` }}
                            />
                          </div>
                          <p className="tabular-nums mt-1.5 text-[11px] text-muted-foreground">
                            {bucket.rangeLabel} · {bucket.sessions} block{bucket.sessions !== 1 && "s"}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* 24-Hour Strip */}
                  <div className="mt-3 rounded-xl border border-border bg-card p-3.5">
                    <div className="flex h-20 items-end gap-1">
                      {report.hourlyStarts.map((count, hour) => {
                        const pct = count > 0 ? Math.max(12, Math.round((count / maxHourCount) * 100)) : 4;
                        const isLate = hour >= 22 || hour < 5;
                        const isPeak = report.peakStartHour === hour && count > 0;
                        return (
                          <div
                            key={hour}
                            className="flex h-full flex-1 flex-col items-center justify-end"
                            title={`${formatHourLabel(hour)} — ${count} session${count === 1 ? "" : "s"}`}
                          >
                            <div
                              className={cn(
                                "w-full rounded-t-sm transition-all duration-200",
                                count === 0
                                  ? "bg-foreground/10"
                                  : isLate
                                    ? "bg-[#d98a6c]"
                                    : isPeak
                                      ? "bg-primary"
                                      : "bg-primary/65",
                              )}
                              style={{ height: `${pct}%` }}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div className="tabular-nums mt-1.5 flex justify-between text-[10px] text-muted-foreground">
                      <span>00:00</span>
                      <span>06:00</span>
                      <span>12:00</span>
                      <span>18:00</span>
                      <span>23:00</span>
                    </div>
                  </div>
                </section>

                {/* Day of Week Cadence */}
                <section aria-label="Day of week cadence">
                  <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <CalendarDays className="h-3.5 w-3.5 text-primary" />
                      Day-of-week cadence (avg per active day)
                    </h3>
                    {report.strongestDay && report.weakestWeekday && (
                      <span className="tabular-nums text-[11px] text-muted-foreground">
                        Best: {report.strongestDay.shortLabel} ({formatHoursCompact(report.strongestDay.avgPerActiveDaySec)})
                        {" · "}
                        Lightest weekday: {report.weakestWeekday.shortLabel} ({formatHoursCompact(report.weakestWeekday.avgPerActiveDaySec)})
                      </span>
                    )}
                  </div>
                  <div className="rounded-xl border border-border bg-card p-3.5">
                    <div className="grid grid-cols-7 gap-2">
                      {report.weekdays.map((day) => {
                        const heightPct =
                          day.avgPerActiveDaySec > 0
                            ? Math.max(10, Math.round((day.avgPerActiveDaySec / maxWeekdayAvg) * 100))
                            : 4;
                        const isBest = report.strongestDay?.dayIndex === day.dayIndex;
                        const isWeak =
                          report.weakestWeekday?.dayIndex === day.dayIndex &&
                          report.strongestDay &&
                          day.avgPerActiveDaySec < report.strongestDay.avgPerActiveDaySec * 0.7;
                        return (
                          <div key={day.shortLabel} className="flex flex-col items-center gap-1">
                            <span className="tabular-nums text-[11px] font-medium text-muted-foreground">
                              {day.avgPerActiveDaySec > 0
                                ? formatHoursCompact(day.avgPerActiveDaySec)
                                : "—"}
                            </span>
                            <div className="flex h-24 w-full items-end">
                              <div
                                className={cn(
                                  "w-full rounded-t-md transition-all duration-300",
                                  day.avgPerActiveDaySec === 0
                                    ? "bg-foreground/10"
                                    : isBest
                                      ? "bg-primary"
                                      : isWeak
                                        ? "bg-[#d98a6c]"
                                        : "bg-foreground/22",
                                )}
                                style={{ height: `${heightPct}%` }}
                                title={`${day.fullLabel}: ${formatHoursCompact(day.totalSeconds)} across ${day.activeDays} active day${day.activeDays === 1 ? "" : "s"}`}
                              />
                            </div>
                            <span
                              className={cn(
                                "text-[11px]",
                                isBest ? "font-semibold text-foreground" : "text-muted-foreground",
                              )}
                            >
                              {day.shortLabel}
                            </span>
                            <span className="tabular-nums text-[10px] text-muted-foreground">
                              {day.activeDays}d
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Session Shape, Gaps, Hangover, Note Linking */}
                <section className="grid gap-3 sm:grid-cols-2" aria-label="Session mechanics">
                  {/* Block lengths */}
                  <div className="rounded-xl border border-border bg-card p-3.5">
                    <h3 className="mb-2.5 text-xs font-semibold text-foreground">
                      Session length profile
                    </h3>
                    <div className="space-y-2">
                      {report.durationBuckets.map((b) => (
                        <div key={b.id} className="flex items-center gap-2.5 text-xs">
                          <span className="tabular-nums w-12 shrink-0 text-muted-foreground">
                            {b.label}
                          </span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-foreground/12">
                            <div
                              className="h-full rounded-full bg-primary transition-all duration-300"
                              style={{
                                width: `${b.sessions > 0 ? Math.max(5, Math.round((b.sessions / maxDurationSessions) * 100)) : 0}%`,
                              }}
                            />
                          </div>
                          <span className="tabular-nums w-8 text-right font-medium text-foreground">
                            {b.sessions}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Recovery & Clarity */}
                  <div className="space-y-3">
                    <div className="rounded-xl border border-border bg-card p-3.5">
                      <h3 className="mb-2 text-xs font-semibold text-foreground">
                        Break cadence &amp; late-night effect
                      </h3>
                      <dl className="space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-muted-foreground">Median gap between blocks</dt>
                          <dd className="tabular-nums font-semibold text-foreground">
                            {report.medianInterGapMin !== null
                              ? `${report.medianInterGapMin} min`
                              : "—"}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-muted-foreground">Gaps over 2 hours</dt>
                          <dd className="tabular-nums font-semibold text-foreground">
                            {report.interGapSampleCount > 0 ? `${report.longGapPct}%` : "—"}
                          </dd>
                        </div>
                        {report.lateNightImpact && (
                          <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                            <dt className="flex items-center gap-1.5 text-muted-foreground">
                              <Moon className="h-3.5 w-3.5 text-[#d98a6c]" />
                              Next day after midnight work
                            </dt>
                            <dd className="tabular-nums font-semibold text-foreground">
                              {formatHoursCompact(report.lateNightImpact.afterLateAvgSec)}{" "}
                              <span className="font-normal text-muted-foreground">
                                vs. {formatHoursCompact(report.lateNightImpact.afterNormalAvgSec)}
                              </span>
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>

                    <div className="rounded-xl border border-border bg-card p-3.5">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          <Link2 className="h-3.5 w-3.5 text-primary" />
                          Note-linked focus clarity
                        </h3>
                        <span className="tabular-nums text-xs font-semibold text-foreground">
                          {100 - report.unlinkedPct}% linked
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-foreground/12">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-300"
                          style={{ width: `${100 - report.unlinkedPct}%` }}
                        />
                      </div>
                      <p className="tabular-nums mt-1.5 text-[11px] text-muted-foreground">
                        {report.linkedSessions} linked · {report.unlinkedSessions} unlinked (
                        {formatHoursCompact(report.unlinkedSeconds)})
                      </p>
                    </div>
                  </div>
                </section>
              </>
            )}
          </div>
        )}

        {/* TAB 3: GROUP LEADERBOARD */}
        {tab === "group" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Leaderboard timeframe"
                className="inline-flex items-center rounded-lg border border-border bg-background p-0.5"
              >
                {(
                  [
                    { id: "month" as const, label: "This month" },
                    { id: "week" as const, label: "This week" },
                    { id: "allTime" as const, label: "All time" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={groupPeriod === opt.id}
                    onClick={() => setGroupPeriod(opt.id)}
                    className={cn(
                      "h-7 rounded-md px-2.5 text-xs font-medium transition-colors",
                      groupPeriod === opt.id
                        ? "bg-secondary text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadLeaderboard()}
                disabled={lbLoading || isOffline}
                className="h-8 gap-1.5 text-xs"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", lbLoading && "animate-spin")} />
                Refresh
              </Button>
            </div>

            {isOffline || lbError ? (
              <div className="rounded-xl border border-border bg-card p-5 text-center">
                <WifiOff className="mx-auto mb-2 h-6 w-6 text-muted-foreground" />
                <p className="text-xs font-semibold text-foreground">
                  {isOffline ? "Leaderboard unavailable offline" : "Leaderboard could not load"}
                </p>
                <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
                  {lbError || "Sign in with an online connection to compare focus rankings with the group."}
                </p>
                {!isOffline && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => void loadLeaderboard()}
                  >
                    Try again
                  </Button>
                )}

                {/* Still display the user's own local row */}
                <div className="mt-4 flex items-center justify-between rounded-lg border border-border bg-background/70 px-3.5 py-2.5 text-left">
                  <div className="flex items-center gap-2.5">
                    <AwardAvatar avatarId={equippedAvatar} size={28} />
                    <div>
                      <p className="text-xs font-semibold text-foreground">{userName} (You)</p>
                      <p className="tabular-nums text-[11px] text-muted-foreground">
                        {report.activeDays} active days · {report.totalSessions} pomodoros
                      </p>
                    </div>
                  </div>
                  <span className="tabular-nums text-xs font-semibold text-foreground">
                    {formatHoursCompact(report.totalSeconds)}
                  </span>
                </div>
              </div>
            ) : lbLoading && !leaderboard ? (
              <div className="space-y-2" aria-busy="true" aria-label="Loading leaderboard">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-14 animate-pulse rounded-xl border border-border/60 bg-muted/50"
                  />
                ))}
              </div>
            ) : leaderboard ? (
              <>
                {/* You vs. Group Benchmark Strip */}
                {selfMember && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
                      <p className="text-[11px] text-muted-foreground">
                        Monthly pace vs. group avg
                      </p>
                      <p className="tabular-nums mt-0.5 text-sm font-semibold text-foreground">
                        {formatHoursCompact(selfMember.month.seconds)}{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          vs. {formatHoursCompact(leaderboard.benchmarks.monthAvgSeconds)}
                        </span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
                      <p className="text-[11px] text-muted-foreground">
                        Avg / active day vs. group
                      </p>
                      <p className="tabular-nums mt-0.5 text-sm font-semibold text-foreground">
                        {formatHoursCompact(selfMember.month.avgPerActiveDaySec)}{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          vs. {formatHoursCompact(leaderboard.benchmarks.monthAvgPerActiveDaySec)}
                        </span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
                      <p className="text-[11px] text-muted-foreground">
                        Active days this month vs. group
                      </p>
                      <p className="tabular-nums mt-0.5 text-sm font-semibold text-foreground">
                        {selfMember.month.activeDays}d{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          vs. {leaderboard.benchmarks.monthAvgActiveDays}d avg
                        </span>
                      </p>
                    </div>
                  </div>
                )}

                {/* Ranked Table */}
                {rankedMembers.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border bg-background/60 px-6 py-8 text-center">
                    <Trophy className="mx-auto mb-2 h-6 w-6 text-muted-foreground/70" />
                    <p className="text-xs font-medium text-foreground">
                      No focus sessions logged in this period yet
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border bg-card">
                    <table className="w-full min-w-[34rem] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-border/80 bg-muted/40 text-[11px] font-medium text-muted-foreground">
                          <th className="w-10 px-3 py-2.5 text-center">#</th>
                          <th className="px-3 py-2.5">Member</th>
                          <th className="px-3 py-2.5 text-right">Focus time</th>
                          <th className="px-3 py-2.5 text-right">Sessions</th>
                          <th className="px-3 py-2.5 text-right">Active days</th>
                          <th className="px-3 py-2.5 text-right">Avg / day</th>
                          <th className="px-3 py-2.5 text-right">4h+ days</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {rankedMembers.map((member, idx) => {
                          const stats = getPeriodStats(member, groupPeriod);
                          const barPct = Math.round((stats.seconds / topMemberSeconds) * 100);
                          return (
                            <tr
                              key={member.userId}
                              className={cn(
                                "transition-colors",
                                member.isSelf
                                  ? "bg-primary/8 dark:bg-primary/10"
                                  : "hover:bg-secondary/40",
                              )}
                            >
                              <td className="tabular-nums px-3 py-2.5 text-center font-semibold text-muted-foreground">
                                {idx === 0 ? (
                                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#e6b87a]/25 text-[#825915] dark:text-[#ebcb8b]">
                                    1
                                  </span>
                                ) : (
                                  idx + 1
                                )}
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-2.5">
                                  <AwardAvatar
                                    avatarId={member.equippedAvatar}
                                    size={28}
                                    className="shrink-0 ring-1 ring-border/70"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <span className="truncate font-semibold text-foreground">
                                        {member.name}
                                      </span>
                                      {member.isSelf && (
                                        <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#235670] dark:text-primary">
                                          You
                                        </span>
                                      )}
                                    </div>
                                    <div className="mt-1 h-1.5 w-full max-w-36 overflow-hidden rounded-full bg-foreground/12">
                                      <div
                                        className={cn(
                                          "h-full rounded-full transition-all duration-300",
                                          member.isSelf ? "bg-primary" : "bg-foreground/30",
                                        )}
                                        style={{ width: `${Math.max(barPct, stats.seconds > 0 ? 4 : 0)}%` }}
                                      />
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="tabular-nums px-3 py-2.5 text-right font-semibold text-foreground">
                                {formatHoursCompact(stats.seconds)}
                              </td>
                              <td className="tabular-nums px-3 py-2.5 text-right text-muted-foreground">
                                {stats.sessions}
                              </td>
                              <td className="tabular-nums px-3 py-2.5 text-right text-muted-foreground">
                                {stats.activeDays}
                              </td>
                              <td className="tabular-nums px-3 py-2.5 text-right text-muted-foreground">
                                {formatHoursCompact(stats.avgPerActiveDaySec)}
                              </td>
                              <td className="tabular-nums px-3 py-2.5 text-right text-muted-foreground">
                                {stats.days4hPlus}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <p className="text-[11px] text-muted-foreground">
                  Only aggregated focus totals are shared — notes, tags, and individual session times
                  stay private to each account.
                </p>
              </>
            ) : null}
          </div>
        )}
      </div>
    </AppDialog>
  );
}
