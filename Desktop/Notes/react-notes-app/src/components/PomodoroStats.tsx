import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppPopover, AppPopoverClose, AppPopoverTitle } from "@/components/ui/popover";
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flame,
  Pencil,
  TrendingUp,
  Trophy,
  X,
  Check,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import {
  usePomodoroStats,
  todaysFocus,
  getDailyGoal,
  setDailyGoal,
  getWeeklyGoal,
  setWeeklyGoal,
  getMonthlyGoal,
  setMonthlyGoal,
  getYearlyGoal,
  setYearlyGoal,
} from "@/hooks/use-pomodoro-stats";
import type { PomoStat } from "@/hooks/use-pomodoro-stats";
import type { NoteItem } from "@/types";

const NORD_CHART_COLORS = ["#88c0d0", "#81a1c1", "#5e81ac", "#a3be8c", "#ebcb8b"] as const;

function extractNoteTitle(text: string): string {
  const firstLine =
    text
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? "";
  return firstLine.replace(/^#{1,6}\s+/, "").replace(/^[-*+]\s+/, "").replace(/[*_`]/g, "").trim() || "Untitled note";
}

/** Calculate current focus streak (consecutive days with >= 1 session). */
function calculateStreak(stats: PomoStat[]): number {
  const focusStats = stats.filter((s) => s.phase === "focus");
  if (focusStats.length === 0) return 0;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const activeDays = new Set<string>();

  for (const s of focusStats) {
    const date = new Date(s.ts);
    date.setHours(0, 0, 0, 0);
    activeDays.add(date.toISOString().slice(0, 10));
  }

  let streak = 0;
  const checkDate = new Date(today);
  const todayStr = checkDate.toISOString().slice(0, 10);
  if (!activeDays.has(todayStr)) {
    checkDate.setDate(checkDate.getDate() - 1);
  }

  for (let i = 0; i < 365; i++) {
    const dateStr = checkDate.toISOString().slice(0, 10);
    if (activeDays.has(dateStr)) {
      streak++;
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

/** Get last 7 days focus data for trend visualization. */
function getWeeklyTrend(stats: PomoStat[]): Array<{ day: string; minutes: number; sessions: number }> {
  const focusStats = stats.filter((s) => s.phase === "focus");
  const dayMs = 24 * 60 * 60 * 1000;
  const result: Array<{ day: string; minutes: number; sessions: number }> = [];

  for (let i = 6; i >= 0; i--) {
    const startOfDay = new Date();
    startOfDay.setDate(startOfDay.getDate() - i);
    startOfDay.setHours(0, 0, 0, 0);
    const startDate = startOfDay.getTime();
    const endDate = startDate + dayMs;

    const dayStats = focusStats.filter((s) => s.ts >= startDate && s.ts < endDate);
    const dayName = startOfDay.toLocaleDateString("en-US", { weekday: "short" });
    const minutes = Math.round(dayStats.reduce((acc, s) => acc + s.duration, 0) / 60);
    const sessions = dayStats.length;

    result.push({ day: dayName, minutes, sessions });
  }

  return result;
}

interface NoteBreakdown {
  noteId: number;
  noteTitle: string;
  minutes: number;
  sessions: number;
  percentage: number;
}

function getTopNotes(
  stats: PomoStat[],
  noteTitleMap: Map<number, string>,
  limit: number = 5,
): NoteBreakdown[] {
  const focusStats = stats.filter((s) => s.phase === "focus" && s.noteId);
  if (focusStats.length === 0) return [];

  const totalTime = focusStats.reduce((acc, s) => acc + s.duration, 0);
  const noteMap = new Map<number, { title: string; minutes: number; sessions: number }>();

  for (const s of focusStats) {
    const id = s.noteId!;
    const resolvedTitle = noteTitleMap.get(id) ?? "Deleted note";
    const existing = noteMap.get(id) || { title: resolvedTitle, minutes: 0, sessions: 0 };
    noteMap.set(id, {
      ...existing,
      minutes: existing.minutes + s.duration,
      sessions: existing.sessions + 1,
    });
  }

  return Array.from(noteMap.entries())
    .sort(([, a], [, b]) => b.minutes - a.minutes)
    .slice(0, limit)
    .map(([noteId, data]) => ({
      noteId,
      noteTitle: data.title,
      minutes: Math.round(data.minutes / 60),
      sessions: data.sessions,
      percentage: totalTime > 0 ? Math.round((data.minutes / totalTime) * 100) : 0,
    }));
}

function GoalCard({
  label,
  value,
  goal,
  subtitle,
  editing,
  input,
  setInput,
  onEdit,
  onSave,
}: {
  label: string;
  value: number;
  goal: number;
  subtitle?: string;
  editing: boolean;
  input: string;
  setInput: (v: string) => void;
  onEdit: () => void;
  onSave: () => void;
}) {
  const pct = goal > 0 ? Math.min(100, Math.round((value / goal) * 100)) : 0;
  const reached = goal > 0 && value >= goal;
  return (
    <div className="rounded-xl border border-border/70 bg-background/60 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        {editing ? (
          <div className="flex flex-1 items-center gap-1.5">
            <span className="text-xs font-medium text-foreground">{label}</span>
            <Input
              type="number"
              min={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSave()}
              aria-label={`${label} target in minutes`}
              className="h-7 w-24 text-xs"
              autoFocus
            />
            <span className="text-xs text-muted-foreground">min</span>
            <Button
              size="icon"
              variant="outline"
              className="h-7 w-7"
              onClick={onSave}
              aria-label={`Save ${label}`}
            >
              <Check className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : (
          <>
            <span className="text-xs font-medium text-foreground">{label}</span>
            <button
              type="button"
              onClick={onEdit}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Pencil className="h-3 w-3" />
              Edit
            </button>
          </>
        )}
      </div>
      <div className="flex items-center justify-between">
        <span className="tabular-nums text-xs font-semibold text-foreground">{value} min</span>
        <Badge variant={reached ? "default" : "outline"} className="tabular-nums h-5 px-1.5 text-[11px]">
          {pct}%
        </Badge>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-foreground/15">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            reached ? "bg-emerald-500" : "bg-primary"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{subtitle ?? `${value} min logged`}</span>
        <span className="tabular-nums">target {goal} min</span>
      </div>
    </div>
  );
}

export default function PomodoroStats({
  open: controlledOpen,
  onOpenChange,
  notes = [],
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  notes?: readonly NoteItem[];
}) {
  const { user } = useAuth();
  const userId = user?.id ?? 0;
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = onOpenChange ?? setUncontrolledOpen;

  const [activeTab, setActiveTab] = useState<"overview" | "trends" | "notes">("overview");
  const [showMoreGoals, setShowMoreGoals] = useState(false);

  const { stats: allStats } = usePomodoroStats(userId);

  const [goal, setGoal] = useState<number>(() => getDailyGoal(userId));
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState(String(getDailyGoal(userId)));

  const [weeklyGoal, setWeeklyGoalState] = useState<number>(() => getWeeklyGoal(userId));
  const [editingWeeklyGoal, setEditingWeeklyGoal] = useState(false);
  const [weeklyGoalInput, setWeeklyGoalInput] = useState(String(getWeeklyGoal(userId)));

  const [monthlyGoal, setMonthlyGoalState] = useState<number>(() => getMonthlyGoal(userId));
  const [editingMonthlyGoal, setEditingMonthlyGoal] = useState(false);
  const [monthlyGoalInput, setMonthlyGoalInput] = useState(String(getMonthlyGoal(userId)));

  const [yearlyGoal, setYearlyGoalState] = useState<number>(() => getYearlyGoal(userId));
  const [editingYearlyGoal, setEditingYearlyGoal] = useState(false);
  const [yearlyGoalInput, setYearlyGoalInput] = useState(String(getYearlyGoal(userId)));

  const today = useMemo(() => todaysFocus(allStats), [allStats]);

  const noteTitleMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const n of notes) {
      map.set(n.id, extractNoteTitle(n.text));
    }
    return map;
  }, [notes]);

  const saveGoal = () => {
    const n = parseInt(goalInput, 10);
    if (Number.isFinite(n) && n > 0) {
      setDailyGoal(userId, n);
      setGoal(n);
    } else {
      setGoalInput(String(goal));
    }
    setEditingGoal(false);
  };

  const saveWeeklyGoal = () => {
    const n = parseInt(weeklyGoalInput, 10);
    if (Number.isFinite(n) && n > 0) {
      setWeeklyGoalState(n);
      setWeeklyGoal(userId, n);
    } else {
      setWeeklyGoalInput(String(weeklyGoal));
    }
    setEditingWeeklyGoal(false);
  };

  const saveMonthlyGoal = () => {
    const n = parseInt(monthlyGoalInput, 10);
    if (Number.isFinite(n) && n > 0) {
      setMonthlyGoalState(n);
      setMonthlyGoal(userId, n);
    } else {
      setMonthlyGoalInput(String(monthlyGoal));
    }
    setEditingMonthlyGoal(false);
  };

  const saveYearlyGoal = () => {
    const n = parseInt(yearlyGoalInput, 10);
    if (Number.isFinite(n) && n > 0) {
      setYearlyGoalState(n);
      setYearlyGoal(userId, n);
    } else {
      setYearlyGoalInput(String(yearlyGoal));
    }
    setEditingYearlyGoal(false);
  };

  const totals = useMemo(() => {
    const focusOnly = allStats.filter((s) => s.phase === "focus");
    const totalCompleted = focusOnly.length;
    const totalMinutes = Math.round(focusOnly.reduce((acc, s) => acc + s.duration, 0) / 60);

    const now = new Date();
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);

    const weekStart = new Date(dayStart);
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));

    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const yearStart = new Date(now.getFullYear(), 0, 1);

    const minuteSum = (inRange: (s: PomoStat) => boolean) =>
      Math.round(focusOnly.filter(inRange).reduce((acc, s) => acc + s.duration, 0) / 60);

    const todayCompleted = focusOnly.filter((s) => s.ts >= dayStart.getTime()).length;
    const weekCompleted = focusOnly.filter((s) => s.ts >= weekStart.getTime()).length;
    const dayMinutes = minuteSum((s) => s.ts >= dayStart.getTime());
    const weekMinutes = minuteSum((s) => s.ts >= weekStart.getTime());
    const monthMinutes = minuteSum((s) => s.ts >= monthStart.getTime());
    const yearMinutes = minuteSum((s) => s.ts >= yearStart.getTime());

    return {
      totalCompleted,
      totalMinutes,
      todayCompleted,
      weekCompleted,
      dayMinutes,
      weekMinutes,
      monthMinutes,
      yearMinutes,
    };
  }, [allStats]);

  const streak = useMemo(() => calculateStreak(allStats), [allStats]);
  const weeklyTrend = useMemo(() => getWeeklyTrend(allStats), [allStats]);
  const topNotes = useMemo(() => getTopNotes(allStats, noteTitleMap, 5), [allStats, noteTitleMap]);

  const maxWeeklyMinutes = Math.max(...weeklyTrend.map((d) => d.minutes), 1);

  const tabs = [
    { id: "overview" as const, label: "Overview", icon: BarChart3 },
    { id: "trends" as const, label: "7-Day", icon: TrendingUp },
    { id: "notes" as const, label: "Notes", icon: CalendarDays },
  ];

  return (
    <AppPopover
      open={open}
      onOpenChange={setOpen}
      contentClassName="w-[min(calc(100vw-1.5rem),25rem)]"
      trigger={
        <Button
          variant="ghost"
          aria-label="Focus stats"
          className={`h-9 min-w-9 gap-1.5 rounded-lg px-2 sm:h-8 sm:min-w-0 sm:px-2.5 text-xs font-medium transition-colors ${
            open
              ? "bg-primary/15 text-[#235670] dark:text-primary"
              : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
          }`}
          title="Focus stats"
        >
          <BarChart3 className="h-4 w-4 shrink-0" />
          <span className="hidden md:inline">Stats</span>
        </Button>
      }
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-primary" />
          <AppPopoverTitle className="text-sm font-semibold text-foreground">
            Focus stats
          </AppPopoverTitle>
        </div>
        <AppPopoverClose
          aria-label="Close focus stats"
          className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </AppPopoverClose>
      </div>

      {/* Tabs — visible labels at all viewport sizes */}
      <div role="tablist" aria-label="Focus stats sections" className="flex border-b border-border/60 px-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`flex min-h-10 sm:min-h-9 flex-1 items-center justify-center gap-1.5 border-b-2 px-2 py-2 text-xs font-medium transition-colors ${
                selected
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="max-h-[min(calc(100svh-12rem),28rem)] overflow-y-auto">
        {activeTab === "overview" && (
          <div className="space-y-3.5 p-4">
            {/* Streak Banner */}
            {streak > 0 && (
              <div className="flex items-center gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3">
                <Flame className="h-5 w-5 shrink-0 text-amber-500" />
                <div className="flex-1">
                  <p className="tabular-nums text-xs font-semibold text-amber-700 dark:text-amber-300">
                    {streak} Day{streak > 1 ? "s" : ""} Streak
                  </p>
                  <p className="text-xs text-muted-foreground">Consistent daily focus rhythm</p>
                </div>
                <Trophy className="h-4 w-4 shrink-0 text-amber-500" />
              </div>
            )}

            {/* Today & Week Essentials (calm 2-card summary) */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-border/70 bg-background/60 p-3">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Today</span>
                </div>
                <p className="tabular-nums mt-1.5 text-xl font-semibold text-foreground">
                  {totals.dayMinutes}m
                </p>
                <p className="tabular-nums text-xs text-muted-foreground">
                  {totals.todayCompleted} session{totals.todayCompleted !== 1 && "s"}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 bg-background/60 p-3">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5 text-primary" />
                  <span>This Week</span>
                </div>
                <p className="tabular-nums mt-1.5 text-xl font-semibold text-foreground">
                  {totals.weekMinutes}m
                </p>
                <p className="tabular-nums text-xs text-muted-foreground">
                  {totals.weekCompleted} session{totals.weekCompleted !== 1 && "s"}
                </p>
              </div>
            </div>

            {/* Primary Daily Goal */}
            <GoalCard
              label="Daily Goal"
              value={today.minutes}
              goal={goal}
              subtitle={`${today.sessions} session${today.sessions !== 1 ? "s" : ""} today`}
              editing={editingGoal}
              input={goalInput}
              setInput={setGoalInput}
              onEdit={() => {
                setGoalInput(String(goal));
                setEditingGoal(true);
              }}
              onSave={saveGoal}
            />

            {/* Progressive disclosure for longer-horizon goals */}
            <div>
              <button
                type="button"
                aria-expanded={showMoreGoals}
                onClick={() => setShowMoreGoals((v) => !v)}
                className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
              >
                <span>Weekly, monthly &amp; yearly goals</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${showMoreGoals ? "rotate-180" : ""}`}
                />
              </button>
              {showMoreGoals && (
                <div className="mt-2 space-y-2.5">
                  <GoalCard
                    label="Weekly Goal"
                    value={totals.weekMinutes}
                    goal={weeklyGoal}
                    editing={editingWeeklyGoal}
                    input={weeklyGoalInput}
                    setInput={setWeeklyGoalInput}
                    onEdit={() => {
                      setWeeklyGoalInput(String(weeklyGoal));
                      setEditingWeeklyGoal(true);
                    }}
                    onSave={saveWeeklyGoal}
                  />
                  <GoalCard
                    label="Monthly Goal"
                    value={totals.monthMinutes}
                    goal={monthlyGoal}
                    editing={editingMonthlyGoal}
                    input={monthlyGoalInput}
                    setInput={setMonthlyGoalInput}
                    onEdit={() => {
                      setMonthlyGoalInput(String(monthlyGoal));
                      setEditingMonthlyGoal(true);
                    }}
                    onSave={saveMonthlyGoal}
                  />
                  <GoalCard
                    label="Yearly Goal"
                    value={totals.yearMinutes}
                    goal={yearlyGoal}
                    editing={editingYearlyGoal}
                    input={yearlyGoalInput}
                    setInput={setYearlyGoalInput}
                    onEdit={() => {
                      setYearlyGoalInput(String(yearlyGoal));
                      setEditingYearlyGoal(true);
                    }}
                    onSave={saveYearlyGoal}
                  />
                </div>
              )}
            </div>

            {/* All-time summary */}
            <div className="flex items-center justify-between rounded-xl border border-border/70 bg-background/60 px-3 py-2.5">
              <div className="flex items-center gap-2 text-muted-foreground">
                <TrendingUp className="h-3.5 w-3.5" />
                <span className="text-xs font-medium">All-time focus</span>
              </div>
              <div className="tabular-nums text-xs font-semibold text-foreground">
                {totals.totalCompleted} session{totals.totalCompleted !== 1 && "s"} · {totals.totalMinutes} min
              </div>
            </div>
          </div>
        )}

        {activeTab === "trends" && (
          <div className="space-y-4 p-4">
            <div className="rounded-xl border border-border/70 bg-background/60 p-4">
              <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold text-foreground">
                <TrendingUp className="h-3.5 w-3.5 text-primary" />
                Last 7 Days
              </h3>
              <div className="flex h-32 items-end justify-between gap-2">
                {weeklyTrend.map((day, idx) => {
                  const height = maxWeeklyMinutes > 0 ? (day.minutes / maxWeeklyMinutes) * 100 : 0;
                  const isToday = idx === 6;
                  return (
                    <div key={idx} className="flex flex-1 flex-col items-center gap-1">
                      <span className="tabular-nums text-[11px] font-medium text-muted-foreground">
                        {day.minutes}m
                      </span>
                      <div className="flex w-full flex-1 items-end">
                        <div
                          className={`w-full rounded-t-md transition-all duration-300 ${
                            isToday ? "bg-primary" : "bg-foreground/15 hover:bg-foreground/25"
                          }`}
                          style={{ height: `${Math.max(height, 5)}%` }}
                        />
                      </div>
                      <span
                        className={`text-[11px] ${isToday ? "font-semibold text-primary" : "text-muted-foreground"}`}
                      >
                        {day.day}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-border/70 bg-background/60 p-4">
              <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold text-foreground">
                <CalendarDays className="h-3.5 w-3.5 text-primary" />
                Session Count
              </h3>
              <div className="space-y-2">
                {[...weeklyTrend].reverse().map((day, idx) => {
                  const maxSessions = Math.max(...weeklyTrend.map((d) => d.sessions), 1);
                  return (
                    <div key={idx} className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">{day.day}</span>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-foreground/15">
                          <div
                            className="h-full rounded-full bg-primary transition-all duration-500"
                            style={{ width: `${(day.sessions / maxSessions) * 100}%` }}
                          />
                        </div>
                        <span className="tabular-nums w-6 text-right font-medium text-foreground">
                          {day.sessions}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === "notes" && (
          <div className="space-y-3 p-4">
            {topNotes.length > 0 ? (
              <>
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <CalendarDays className="h-3.5 w-3.5 text-primary" />
                    Top Focus Notes
                  </h3>
                  <Badge variant="outline" className="tabular-nums text-[11px]">
                    {topNotes.length} note{topNotes.length !== 1 && "s"}
                  </Badge>
                </div>
                {topNotes.map((note, idx) => (
                  <div
                    key={note.noteId}
                    className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/60 p-3 transition-colors hover:border-primary/40"
                  >
                    <div className="tabular-nums flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-semibold text-foreground">
                      {idx + 1}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-foreground">{note.noteTitle}</p>
                      <p className="tabular-nums text-[11px] text-muted-foreground">
                        {note.sessions} session{note.sessions !== 1 && "s"}
                      </p>
                    </div>
                    <div className="tabular-nums shrink-0 text-right">
                      <p className="text-sm font-semibold text-foreground">{note.minutes}m</p>
                      <p className="text-[11px] text-muted-foreground">{note.percentage}%</p>
                    </div>
                  </div>
                ))}

                {/* Nord-palette Distribution Bar */}
                <div className="rounded-xl border border-border/70 bg-background/60 p-3">
                  <h4 className="mb-2 text-xs font-medium text-muted-foreground">Time Distribution</h4>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-foreground/15">
                    {topNotes.map((note, idx) => (
                      <div
                        key={note.noteId}
                        className="transition-all duration-500"
                        style={{
                          width: `${note.percentage}%`,
                          backgroundColor: NORD_CHART_COLORS[idx % NORD_CHART_COLORS.length],
                        }}
                        title={`${note.noteTitle}: ${note.percentage}%`}
                      />
                    ))}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1.5">
                    {topNotes.map((note, idx) => (
                      <div key={note.noteId} className="flex items-center gap-1.5 text-[11px]">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: NORD_CHART_COLORS[idx % NORD_CHART_COLORS.length] }}
                        />
                        <span className="max-w-[110px] truncate text-muted-foreground">{note.noteTitle}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <CalendarDays className="mb-2 h-8 w-8 text-muted-foreground/60" />
                <p className="text-xs font-medium text-foreground">No linked notes yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Click the timer icon on any note card or pick a note when a focus session finishes.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </AppPopover>
  );
}
