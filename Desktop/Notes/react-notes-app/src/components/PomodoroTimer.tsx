import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import {
  motion,
  AnimatePresence,
  MotionConfig,
} from "framer-motion";
import {
  X,
  Check,
  ChevronRight,
  Clock,
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Save,
  Settings,
  CheckCircle2,
  Trophy,
  Link2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppPopover, AppPopoverTitle, AppPopoverClose } from "@/components/ui/popover";
import { AppDialog, AppDialogTitle, AppDialogClose } from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth-context";
import { recordCompletion, usePomodoroStats, getDailyGoal, todaysFocus, getAscent, incrementAscent, resetAscent, setAscent as setAscentPoints } from "@/hooks/use-pomodoro-stats";
import { NoteSelect } from "./NoteSelect";
import { ClimbTimer } from "./ClimbTimer";
import { CompanionPondBar } from "./CompanionPondBar";
import { useCompanion } from "@/hooks/use-companion";
import { computeTimerVisualPoints, fishCountForProgress } from "@/lib/timer-fish";
import { ambientSound } from "@/lib/ambient-sound";
import type { NoteItem } from "@/types";

export type TimerPhase = "focus" | "short-break" | "long-break";

const FOCUS_OPTIONS = [15, 25, 45, 60];
const BREAK_OPTIONS = [5, 10, 15];
const LONG_BREAK_OPTIONS = [15, 20, 25, 30];

function stateKey(userId: number): string {
  return `pomodoro_state_${userId}`;
}

interface PersistedState {
  focusMin: number;
  breakMin: number;
  longBreakMin: number;
  phase: TimerPhase;
  secondsLeft: number;
  pomoCount: number;
  running: boolean;
  startedAt: number | null;
  totalPoints?: number;
  recordedPartialSeconds?: number;
}

function loadState(userId: number): PersistedState | null {
  try {
    const raw = localStorage.getItem(stateKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const savedPoints = localStorage.getItem(`pomodoro_total_points_${userId}`);
    const configuredPoints = savedPoints === null ? 16 : Number(savedPoints);
    return {
      focusMin: parsed.focusMin ?? 25,
      breakMin: parsed.breakMin ?? 5,
      longBreakMin: parsed.longBreakMin ?? 15,
      phase: parsed.phase ?? "focus",
      secondsLeft: parsed.secondsLeft ?? 25 * 60,
      pomoCount: parsed.pomoCount ?? 0,
      running: parsed.running ?? false,
      startedAt: parsed.startedAt ?? null,
      totalPoints: Math.max(1, Math.min(64, parsed.totalPoints ?? (Number.isFinite(configuredPoints) ? configuredPoints : 16))),
      recordedPartialSeconds:
        typeof parsed.recordedPartialSeconds === "number" && Number.isFinite(parsed.recordedPartialSeconds)
          ? Math.max(0, Math.floor(parsed.recordedPartialSeconds))
          : 0,
    };
  } catch {
    return null;
  }
}

function saveState(userId: number, state: PersistedState): void {
  try {
    localStorage.setItem(stateKey(userId), JSON.stringify(state));
  } catch {
    // ignore
  }
}

function clearState(userId: number): void {
  try {
    localStorage.removeItem(stateKey(userId));
  } catch {
    // ignore
  }
}

function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function durFor(
  phase: TimerPhase,
  focusMin: number,
  breakMin: number,
  longBreakMin: number,
): number {
  if (phase === "focus") return focusMin * 60;
  if (phase === "long-break") return longBreakMin * 60;
  return breakMin * 60;
}

const PHASE_LABEL: Record<TimerPhase, string> = {
  focus: "Focus time complete",
  "short-break": "Short break complete",
  "long-break": "Long break complete",
};

const PHASE_SESSION_LABEL: Record<TimerPhase, string> = {
  focus: "Focus",
  "short-break": "Short break",
  "long-break": "Long break",
};

type AudioCtx = AudioContext & {
  webkitAudioContext?: typeof AudioContext;
};

let _audioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!_audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as AudioCtx).webkitAudioContext ||
      null;
    if (!Ctor) return null;
    _audioCtx = new Ctor();
  }
  return _audioCtx;
}

function unlockAudio(): Promise<void> {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return Promise.resolve();
    if (ctx.state === "suspended") {
      return ctx.resume();
    }
  } catch {
    // audio not available
  }
  return Promise.resolve();
}

function playChime(): void {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state !== "running") {
      void ctx.resume();
    }
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = "sine";
      const t = ctx.currentTime + i * 0.15;
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.4);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  } catch {
    // audio not available
  }
}

function DurationSetting({
  label,
  options,
  value,
  isCustom,
  customInput,
  onChange,
  onCustomInputChange,
  onCustomInputBlur,
  max = 180,
  suffix = "m",
}: {
  label: string;
  options: number[];
  value: number;
  isCustom: boolean;
  customInput: string;
  onChange: (v: number | "custom") => void;
  onCustomInputChange: (v: string) => void;
  onCustomInputBlur: () => void;
  max?: number;
  suffix?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <span className="text-sm font-medium text-foreground">{label}</span>
      <div className="flex items-center justify-end gap-2">
        <select
          value={isCustom ? "custom" : value}
          onChange={(e) => onChange(e.target.value === "custom" ? "custom" : Number(e.target.value))}
          className="h-8 cursor-pointer rounded-md border border-border bg-card px-2.5 text-sm font-medium tabular-nums text-foreground outline-none transition-colors hover:border-foreground/25 focus:border-foreground/40 focus:ring-2 focus:ring-ring"
        >
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
              {suffix}
            </option>
          ))}
          <option value="custom">Custom</option>
        </select>
        {isCustom && (
          <div className="flex items-center gap-1">
            <Input
              type="number"
              min={1}
              max={max}
              value={customInput}
              onChange={(e) => onCustomInputChange(e.target.value)}
              onBlur={onCustomInputBlur}
              placeholder="Min"
              className="h-8 w-20 border-border bg-card text-sm"
            />
            <span className="text-xs font-medium text-muted-foreground">{suffix}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function Switch({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ${
        checked ? "bg-primary" : "bg-foreground/25"
      }`}
    >
      <span
        className={`pointer-events-none absolute h-3.5 w-3.5 rounded-full bg-background shadow-sm transition-all duration-200 ${
          checked ? "right-[3px]" : "left-[3px]"
        }`}
      />
    </span>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group flex w-full items-start justify-between gap-4 py-3 text-left"
    >
      <div className="min-w-0">
        <div className="text-sm font-semibold text-foreground">{title}</div>
        <div className="mt-0.5 text-xs text-muted-foreground">{description}</div>
      </div>
      <Switch checked={checked} />
    </button>
  );
}

function StepperButton({
  label,
  ariaLabel,
  onClick,
  disabled,
}: {
  label: string;
  ariaLabel?: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel ?? label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-8 w-8 items-center justify-center rounded-md border border-input bg-background/70 text-sm font-semibold text-foreground transition-colors hover:border-foreground/35 disabled:cursor-not-allowed disabled:opacity-35 dark:bg-muted/70"
    >
      {label}
    </button>
  );
}

function ProgressPointsSetting({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-foreground">Cycle target</div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          {value} focus session{value !== 1 && "s"} per cycle
        </div>
      </div>
      <div className="flex items-center gap-2">
        <StepperButton label="−" ariaLabel="Decrease cycle target" disabled={value <= 1} onClick={() => onChange(value - 1)} />
        <input
          aria-label="Cycle target"
          type="number"
          min={1}
          max={64}
          value={value}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) onChange(Math.max(1, Math.min(64, Math.round(next))));
          }}
          className="h-8 w-12 rounded-md border border-input bg-background/70 text-center text-sm font-semibold tabular-nums text-foreground outline-none focus:border-ring dark:bg-muted/70"
        />
        <StepperButton label="+" ariaLabel="Increase cycle target" disabled={value >= 64} onClick={() => onChange(value + 1)} />
      </div>
    </div>
  );
}

function SessionIndicator({
  count,
  total,
  onDecrease,
  onIncrease,
}: {
  count: number;
  total: number;
  onDecrease?: () => void;
  onIncrease?: () => void;
}) {
  const filled = Math.min(total, Math.max(0, count));
  const pct = total > 0 ? Math.min(100, (filled / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      {onDecrease ? (
        <button
          type="button"
          aria-label="Decrease cycle sessions"
          onClick={onDecrease}
          disabled={total <= 1}
          className="flex h-7 w-7 items-center justify-center rounded-md border border-border text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
        >
          −
        </button>
      ) : null}
      <div
        role="progressbar"
        aria-label="Cycle progress"
        aria-valuenow={filled}
        aria-valuemin={0}
        aria-valuemax={total}
        className="h-1.5 w-24 overflow-hidden rounded-full bg-foreground/15"
      >
        <div
          className="h-full rounded-full bg-primary transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      {onIncrease ? (
        <button
          type="button"
          aria-label="Increase cycle sessions"
          onClick={onIncrease}
          disabled={total >= 64}
          className="flex h-7 w-7 items-center justify-center rounded-md border border-border text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
        >
          +
        </button>
      ) : null}
    </div>
  );
}

function SecondaryButton({
  onClick,
  icon,
  label,
  danger = false,
}: {
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      whileTap={{ scale: 0.94, opacity: 0.8 }}
      transition={{ type: "spring", stiffness: 500, damping: 28 }}
      className={`flex h-9 sm:h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
        danger
          ? "bg-destructive/15 text-destructive hover:bg-destructive/20"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      {icon}
      {label}
    </motion.button>
  );
}

export function PomodoroTimer({
  open: controlledOpen,
  onOpenChange,
  notes = [],
  focusedNoteId = null,
  onFocusedNoteChange,
  activeKoiIds = ["terracotta-koi"],
  pondTheme = "nord-frost",
  focusMinutes = 0,
  focusSessions = 0,
  pondStageLabel,
  onOpenPond,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  notes?: readonly NoteItem[];
  focusedNoteId?: number | null;
  onFocusedNoteChange?: (id: number | null) => void;
  activeKoiIds?: string[];
  pondTheme?: string;
  focusMinutes?: number;
  focusSessions?: number;
  pondStageLabel?: string;
  onOpenPond?: () => void;
}) {
  const { user, isOffline } = useAuth();
  const userId = user?.id ?? 0;

  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      if (onOpenChange) onOpenChange(next);
      else setInternalOpen(next);
    },
    [onOpenChange],
  );

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const endAtRef = useRef<number | null>(null);
  const completionHandledRef = useRef(false);
  const restored = useRef(false);

  const soundRef = useRef(true);
  const autoStartRef = useRef(false);

  const [confirmAction, setConfirmAction] = useState<"reset" | "skip" | "reset-points" | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
  });

  const [sound, _setSound] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(`pomodoro_sound_${userId}`);
      return saved === null ? true : saved === "1";
    } catch {
      return true;
    }
  });

  const [autoStart, setAutoStart] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(`pomodoro_autostart_${userId}`);
      return saved === null ? false : saved === "1";
    } catch {
      return false;
    }
  });

  const [totalPoints, setTotalPoints] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(`pomodoro_total_points_${userId}`);
      return saved === null ? 16 : Math.max(1, Math.min(64, Number(saved) || 16));
    } catch {
      return 16;
    }
  });

  const [focusMin, setFocusMin] = useState(25);
  const [breakMin, setBreakMin] = useState(5);
  const [longBreakMin, setLongBreakMin] = useState(15);
  const [customFocusInput, setCustomFocusInput] = useState("25");
  const [customBreakInput, setCustomBreakInput] = useState("5");
  const [customLongBreakInput, setCustomLongBreakInput] = useState("15");
  const [isCustomFocus, setIsCustomFocus] = useState(false);
  const [isCustomBreak, setIsCustomBreak] = useState(false);
  const [isCustomLongBreak, setIsCustomLongBreak] = useState(false);
  const [phase, setPhase] = useState<TimerPhase>("focus");
  const [secondsLeft, setSecondsLeft] = useState(focusMin * 60);
  const [pomodoroProgress, setPomodoroProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [pomoCount, setPomoCount] = useState(0);

  const companion = useCompanion({
    running,
    phase,
    secondsLeft,
    popoverOpen: open,
  });

  const phaseRef = useRef(phase);
  const pomoCountRef = useRef(pomoCount);
  const focusMinRef = useRef(focusMin);
  const breakMinRef = useRef(breakMin);
  const longBreakMinRef = useRef(longBreakMin);
  const secondsLeftRef = useRef(secondsLeft);
  const runningRef = useRef(running);
  const selectedNoteIdRef = useRef<number | null>(null);
  const userIdRef = useRef(userId);
  const recordedPartialSecondsRef = useRef(0);
  const [recordedPartialSeconds, setRecordedPartialSeconds] = useState(0);

  const [ascent, setAscent] = useState<number>(() => getAscent(userId));
  const ascentRef = useRef(ascent);
  const totalPointsRef = useRef(totalPoints);

  const [notePickerOpen, setNotePickerOpen] = useState(false);
  const [selectedNoteId, setSelectedNoteId] = useState<number | null>(null);
  const [noteOptions, setNoteOptions] = useState<{ id: number; text: string }[]>([]);
  const [pendingPartialDuration, setPendingPartialDuration] = useState<number | null>(null);

  const [recapOpen, setRecapOpen] = useState(false);
  const notePickerOpenRef = useRef(notePickerOpen);
  const recapOpenRef = useRef(recapOpen);
  const suppressPopoverCloseUntilRef = useRef(0);

  useEffect(() => {
    const wasChildModalOpen = notePickerOpenRef.current || recapOpenRef.current;
    const isChildModalOpen = notePickerOpen || recapOpen;
    if (wasChildModalOpen && !isChildModalOpen) {
      suppressPopoverCloseUntilRef.current = Date.now() + 300;
    }
    notePickerOpenRef.current = notePickerOpen;
    recapOpenRef.current = recapOpen;
  }, [notePickerOpen, recapOpen]);

  const handlePopoverOpenChange = useCallback(
    (next: boolean, eventDetails?: { reason?: string; cancel?: () => void }) => {
      if (!next) {
        const reason = eventDetails?.reason;
        const childDialogOpen = notePickerOpenRef.current || recapOpenRef.current;
        const withinCloseGrace = Date.now() < suppressPopoverCloseUntilRef.current;
        const isImplicitDismiss = reason !== "close-press" && reason !== "trigger-press";
        if (childDialogOpen || (withinCloseGrace && isImplicitDismiss)) {
          eventDetails?.cancel?.();
          return;
        }
      }
      setOpen(next);
    },
    [setOpen],
  );
  const { stats: pomoStats } = usePomodoroStats(userId);
  const recap = useMemo(() => todaysFocus(pomoStats), [pomoStats]);

  const settingsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    phaseRef.current = phase;
    pomoCountRef.current = pomoCount;
    focusMinRef.current = focusMin;
    breakMinRef.current = breakMin;
    longBreakMinRef.current = longBreakMin;
    secondsLeftRef.current = secondsLeft;
    runningRef.current = running;
    selectedNoteIdRef.current = selectedNoteId;
    userIdRef.current = userId;
    soundRef.current = sound;
    autoStartRef.current = autoStart;
    ascentRef.current = ascent;
    totalPointsRef.current = totalPoints;
    try {
      localStorage.setItem(`pomodoro_sound_${userId}`, sound ? "1" : "0");
      localStorage.setItem(`pomodoro_autostart_${userId}`, autoStart ? "1" : "0");
      localStorage.setItem(`pomodoro_total_points_${userId}`, String(totalPoints));
    } catch {
      // ignore
    }
  }, [
    phase,
    pomoCount,
    focusMin,
    breakMin,
    longBreakMin,
    secondsLeft,
    running,
    selectedNoteId,
    userId,
    sound,
    autoStart,
    ascent,
    totalPoints,
  ]);

  useEffect(() => {
    ambientSound.setTimerRunning(running && phase === "focus");
  }, [running, phase]);

  const setSound = (v: boolean) => {
    soundRef.current = v;
    _setSound(v);
  };

  const notify = useCallback((title: string, body: string) => {
    if (!("Notification" in window)) return;
    if (Notification.permission === "granted") {
      try {
        new Notification(title, { body, icon: "/favicon.ico" });
      } catch {
        // notification failed
      }
    }
  }, []);

  interface CountdownOpts {
    next: TimerPhase;
    remaining: number;
  }

  const beginCountdown = useCallback(
    ({ next, remaining }: CountdownOpts) => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      const startedAt = Date.now();
      endAtRef.current = startedAt + remaining * 1000;
      completionHandledRef.current = false;
      const phaseDuration = durFor(next, focusMinRef.current, breakMinRef.current, longBreakMinRef.current);
      setPomodoroProgress(next === "focus" ? Math.min(1, Math.max(0, 1 - remaining / phaseDuration)) : 0);
      runningRef.current = true;
      setRunning(true);
      intervalRef.current = setInterval(() => {
        if (!endAtRef.current) return;
        const now = Date.now();
        const left = Math.max(0, Math.ceil((endAtRef.current - now) / 1000));
        setPomodoroProgress(next === "focus"
          ? Math.min(1, Math.max(0, 1 - (endAtRef.current - now) / (phaseDuration * 1000)))
          : 0);
        secondsLeftRef.current = left;
        setSecondsLeft(left);
        if (left === 0) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          intervalRef.current = null;
          endAtRef.current = null;
          setPomodoroProgress(next === "focus" ? 1 : 0);
          if (soundRef.current) {
            playChime();
            notify(PHASE_LABEL[next], "Time's up!");
          }
          handleCompleteRef.current(next);
        }
      }, 250);
      saveState(userIdRef.current, {
        focusMin: focusMinRef.current,
        breakMin: breakMinRef.current,
        longBreakMin: longBreakMinRef.current,
        phase: next,
        secondsLeft: remaining,
        pomoCount: pomoCountRef.current,
        running: true,
        startedAt,
        recordedPartialSeconds: recordedPartialSecondsRef.current,
      });
    },
    [notify],
  );

  const handleComplete = useCallback(
    (completedPhase: TimerPhase) => {
      if (completedPhase === "focus") {
        if (completionHandledRef.current) return;
        completionHandledRef.current = true;
        // Freeze the completed scene at the checkpoint while the user
        // optionally associates the session with a note.
        const completedCount = pomoCountRef.current + 1;
        const currentPoints = getAscent(userIdRef.current);
        const nextPoints = currentPoints < totalPointsRef.current
          ? incrementAscent(userIdRef.current)
          : currentPoints;
        ascentRef.current = Math.min(totalPointsRef.current, nextPoints);
        setAscent(ascentRef.current);
        pomoCountRef.current = completedCount;
        setPomoCount(completedCount);
        runningRef.current = false;
        setRunning(false);
        setPomodoroProgress(1);
        saveState(userIdRef.current, {
          focusMin: focusMinRef.current,
          breakMin: breakMinRef.current,
          longBreakMin: longBreakMinRef.current,
          phase: "focus",
          secondsLeft: 0,
          pomoCount: completedCount,
          totalPoints: totalPointsRef.current,
          running: false,
          startedAt: null,
          recordedPartialSeconds: recordedPartialSecondsRef.current,
        });
        setPendingPartialDuration(null);
        notePickerOpenRef.current = true;
        setNotePickerOpen(true);
        return;
      }
      setPhase("focus");
      setSelectedNoteId(null);
      const focusDur = focusMinRef.current * 60;
      if (autoStartRef.current) {
        if (pomoCountRef.current % 4 === 0 && ascentRef.current >= totalPointsRef.current) {
          ascentRef.current = 0;
          setAscent(0);
        }
        beginCountdown({ next: "focus", remaining: focusDur });
      } else {
        setSecondsLeft(focusDur);
        setPomodoroProgress(0);
        runningRef.current = false;
        setRunning(false);
        endAtRef.current = null;
        clearState(userIdRef.current);
      }
    },
    [beginCountdown],
  );

  const handleCompleteRef = useRef(handleComplete);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    handleCompleteRef.current = handleComplete;
  }, [handleComplete]);

  const finishFocus = useCallback(
    (noteId: number | null) => {
      const count = pomoCountRef.current;
      const next: TimerPhase = ascentRef.current >= totalPointsRef.current ? "long-break" : "short-break";
      const nextDur = durFor(next, focusMinRef.current, breakMinRef.current, longBreakMinRef.current);
      const duration = Math.max(
        0,
        focusMinRef.current * 60 - recordedPartialSecondsRef.current,
      );
      if (duration > 0) {
        recordCompletion(userIdRef.current, "focus", duration, noteId);
      }
      recordedPartialSecondsRef.current = 0;
      setRecordedPartialSeconds(0);
      suppressPopoverCloseUntilRef.current = Date.now() + 300;
      notePickerOpenRef.current = false;
      setNotePickerOpen(false);
      setPendingPartialDuration(null);
      setSelectedNoteId(null);
      setPomoCount(count);

      const goalMin = getDailyGoal(userIdRef.current);
      const newTodayMin = recap.minutes + Math.round(duration / 60);
      if (goalMin > 0 && newTodayMin >= goalMin) {
        recapOpenRef.current = true;
        setRecapOpen(true);
      }

      if (autoStartRef.current) {
        setPhase(next);
        beginCountdown({ next, remaining: nextDur });
      } else {
        setPhase(next);
        setSecondsLeft(nextDur);
        setPomodoroProgress(0);
        runningRef.current = false;
        setRunning(false);
        endAtRef.current = null;
        clearState(userIdRef.current);
      }
    },
    [beginCountdown, recap],
  );

  const savePartialFocus = useCallback(
    (noteId: number | null) => {
      const duration = pendingPartialDuration;
      if (duration === null || duration <= 0) return;

      recordCompletion(userIdRef.current, "focus", duration, noteId);
      const nextRecorded = recordedPartialSecondsRef.current + duration;
      recordedPartialSecondsRef.current = nextRecorded;
      setRecordedPartialSeconds(nextRecorded);
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = null;
      endAtRef.current = null;
      runningRef.current = false;
      setRunning(false);
      suppressPopoverCloseUntilRef.current = Date.now() + 300;
      notePickerOpenRef.current = false;
      setNotePickerOpen(false);
      setPendingPartialDuration(null);
      setSelectedNoteId(null);
      setPhase("focus");
      phaseRef.current = "focus";
      saveState(userIdRef.current, {
        focusMin: focusMinRef.current,
        breakMin: breakMinRef.current,
        longBreakMin: longBreakMinRef.current,
        phase: "focus",
        secondsLeft: secondsLeftRef.current,
        pomoCount: pomoCountRef.current,
        totalPoints: totalPointsRef.current,
        running: false,
        startedAt: null,
        recordedPartialSeconds: nextRecorded,
      });
    },
    [pendingPartialDuration],
  );

  const recordPartialFocus = useCallback(() => {
    if (phaseRef.current !== "focus" || notePickerOpen) return;

    const focusDur = focusMinRef.current * 60;
    const remaining = runningRef.current && endAtRef.current !== null
      ? Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000))
      : secondsLeftRef.current;
    const elapsed = focusDur - remaining;
    const partialElapsed = elapsed - recordedPartialSecondsRef.current;
    if (elapsed >= focusDur) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = null;
      endAtRef.current = null;
      handleCompleteRef.current("focus");
      return;
    }
    if (partialElapsed <= 0) return;

    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
    endAtRef.current = null;
    runningRef.current = false;
    setRunning(false);
    secondsLeftRef.current = remaining;
    setSecondsLeft(remaining);
    setPomodoroProgress(elapsed / focusDur);
    saveState(userIdRef.current, {
      focusMin: focusMinRef.current,
      breakMin: breakMinRef.current,
      longBreakMin: longBreakMinRef.current,
      phase: "focus",
      secondsLeft: remaining,
      pomoCount: pomoCountRef.current,
      totalPoints: totalPointsRef.current,
      running: false,
      startedAt: null,
      recordedPartialSeconds: recordedPartialSecondsRef.current,
    });
    setPendingPartialDuration(partialElapsed);
    setSelectedNoteId(focusedNoteId ?? null);
    notePickerOpenRef.current = true;
    setNotePickerOpen(true);
  }, [notePickerOpen, focusedNoteId]);

  const start = useCallback(() => {
    unlockAudio();
    if (runningRef.current) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = null;
      endAtRef.current = null;
      runningRef.current = false;
      setRunning(false);
      saveState(userIdRef.current, {
        focusMin: focusMinRef.current,
        breakMin: breakMinRef.current,
        longBreakMin: longBreakMinRef.current,
        phase: phaseRef.current,
        secondsLeft: secondsLeftRef.current,
        pomoCount: pomoCountRef.current,
        running: false,
        startedAt: null,
        recordedPartialSeconds: recordedPartialSecondsRef.current,
      });
      return;
    }
    if (phaseRef.current === "focus" && ascentRef.current >= totalPointsRef.current) {
      ascentRef.current = 0;
      setAscent(0);
    }
    const dur = durFor(phaseRef.current, focusMinRef.current, breakMinRef.current, longBreakMinRef.current);
    const remaining = Math.max(1, Math.min(secondsLeftRef.current > 0 ? secondsLeftRef.current : dur, dur));
    beginCountdown({
      next: phaseRef.current,
      remaining,
    });
  }, [beginCountdown]);

  const reset = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
    endAtRef.current = null;
    runningRef.current = false;
    setRunning(false);
    recordedPartialSecondsRef.current = 0;
    setRecordedPartialSeconds(0);
    const dur = durFor(phaseRef.current, focusMinRef.current, breakMinRef.current, longBreakMinRef.current);
    secondsLeftRef.current = dur;
    setSecondsLeft(dur);
    setPomodoroProgress(0);
    clearState(userIdRef.current);
  }, []);

  const resetPoints = useCallback(() => {
    resetAscent(userIdRef.current);
    ascentRef.current = 0;
    setAscent(0);
    pomoCountRef.current = 0;
    setPomoCount(0);
  }, []);

  const handleTotalPointsChange = useCallback((value: number) => {
    const next = Math.max(1, Math.min(64, Math.round(value)));
    setTotalPoints(next);
    if (ascentRef.current > next) {
      const clamped = setAscentPoints(userIdRef.current, next);
      ascentRef.current = clamped;
      setAscent(clamped);
    }
  }, []);

  const skipPhase = useCallback(() => {
    const p = phaseRef.current;
    const count = pomoCountRef.current;
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
    endAtRef.current = null;
    setSelectedNoteId(null);
    if (p === "focus") {
      recordedPartialSecondsRef.current = 0;
      setRecordedPartialSeconds(0);
      const next: TimerPhase = "short-break";
      const nextDur = durFor(next, focusMinRef.current, breakMinRef.current, longBreakMinRef.current);
      setPhase(next);
      setPomoCount(count);
      secondsLeftRef.current = nextDur;
      setSecondsLeft(nextDur);
      setPomodoroProgress(0);
      runningRef.current = false;
      setRunning(false);
    } else {
      const nextDur = focusMinRef.current * 60;
      setPhase("focus");
      secondsLeftRef.current = nextDur;
      setSecondsLeft(nextDur);
      setPomodoroProgress(0);
      runningRef.current = false;
      setRunning(false);
    }
    clearState(userIdRef.current);
  }, []);

  const changeFocus = useCallback((val: number) => {
    setFocusMin(val);
    if (!runningRef.current && phaseRef.current === "focus") {
      recordedPartialSecondsRef.current = 0;
      setRecordedPartialSeconds(0);
      secondsLeftRef.current = val * 60;
      setSecondsLeft(val * 60);
      setPomodoroProgress(0);
    }
  }, []);

  const changeBreak = useCallback((val: number) => {
    setBreakMin(val);
    if (!runningRef.current && phaseRef.current === "short-break") {
      secondsLeftRef.current = val * 60;
      setSecondsLeft(val * 60);
    }
  }, []);

  const changeLongBreak = useCallback((val: number) => {
    setLongBreakMin(val);
    if (!runningRef.current && phaseRef.current === "long-break") {
      secondsLeftRef.current = val * 60;
      setSecondsLeft(val * 60);
    }
  }, []);

  const validateCustom = (val: string, max: number): number | null => {
    const num = Number(val);
    if (!Number.isInteger(num) || num <= 0 || num > max) return null;
    return num;
  };

  const handleFocusChange = useCallback(
    (val: number | "custom") => {
      if (val === "custom") {
        setIsCustomFocus(true);
        const num = validateCustom(customFocusInput, 180);
        if (num !== null) changeFocus(num);
      } else {
        setIsCustomFocus(false);
        changeFocus(val);
      }
    },
    [customFocusInput, changeFocus],
  );

  const handleCustomFocusChange = useCallback(
    (val: string) => {
      setCustomFocusInput(val);
      const num = validateCustom(val, 180);
      if (num !== null) changeFocus(num);
    },
    [changeFocus],
  );

  const handleCustomFocusBlur = useCallback(() => {
    const num = validateCustom(customFocusInput, 180);
    if (num === null) {
      setCustomFocusInput(String(focusMin));
    } else {
      changeFocus(num);
    }
  }, [customFocusInput, focusMin, changeFocus]);

  const handleBreakChange = useCallback(
    (val: number | "custom") => {
      if (val === "custom") {
        setIsCustomBreak(true);
        const num = validateCustom(customBreakInput, 60);
        if (num !== null) changeBreak(num);
      } else {
        setIsCustomBreak(false);
        changeBreak(val);
      }
    },
    [customBreakInput, changeBreak],
  );

  const handleCustomBreakChange = useCallback(
    (val: string) => {
      setCustomBreakInput(val);
      const num = validateCustom(val, 60);
      if (num !== null) changeBreak(num);
    },
    [changeBreak],
  );

  const handleCustomBreakBlur = useCallback(() => {
    const num = validateCustom(customBreakInput, 60);
    if (num === null) {
      setCustomBreakInput(String(breakMin));
    } else {
      changeBreak(num);
    }
  }, [customBreakInput, breakMin, changeBreak]);

  const handleLongBreakChange = useCallback(
    (val: number | "custom") => {
      if (val === "custom") {
        setIsCustomLongBreak(true);
        const num = validateCustom(customLongBreakInput, 60);
        if (num !== null) changeLongBreak(num);
      } else {
        setIsCustomLongBreak(false);
        changeLongBreak(val);
      }
    },
    [customLongBreakInput, changeLongBreak],
  );

  const handleCustomLongBreakChange = useCallback(
    (val: string) => {
      setCustomLongBreakInput(val);
      const num = validateCustom(val, 60);
      if (num !== null) changeLongBreak(num);
    },
    [changeLongBreak],
  );

  const handleCustomLongBreakBlur = useCallback(() => {
    const num = validateCustom(customLongBreakInput, 60);
    if (num === null) {
      setCustomLongBreakInput(String(longBreakMin));
    } else {
      changeLongBreak(num);
    }
  }, [customLongBreakInput, longBreakMin, changeLongBreak]);

  const onNotes = useCallback(async () => {
    if (notes.length > 0) {
      setNoteOptions(notes.map((n) => ({ id: n.id, text: n.text || "Untitled" })));
      return;
    }
    try {
      const localRaw = localStorage.getItem(`notes-${userId}`);
      if (localRaw) {
        const parsed = JSON.parse(localRaw) as { id: number; text?: string }[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setNoteOptions(parsed.map((n) => ({ id: n.id, text: n.text || "Untitled" })));
          if (isOffline) return;
        }
      }
    } catch {
      // ignore
    }
    if (isOffline) {
      setNoteOptions([]);
      return;
    }
    try {
      const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";
      const res = await fetch(`${API_URL}/api/notes`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token") || ""}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { id: number; text?: string; title?: string }[];
      setNoteOptions(data.map((n) => ({ id: n.id, text: n.text || n.title || "Untitled" })));
    } catch {
      // keep local options
    }
  }, [notes, userId, isOffline]);

  useEffect(() => {
    if (notePickerOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void onNotes();
      if (focusedNoteId !== null) {
        setSelectedNoteId((prev) => prev ?? focusedNoteId);
      }
    }
  }, [notePickerOpen, onNotes, focusedNoteId]);

  useEffect(() => {
    if (!confirmAction) return;
    const id = setTimeout(() => setConfirmAction(null), 4000);
    return () => clearTimeout(id);
  }, [confirmAction]);

  const beginCountdownRef = useRef(beginCountdown);

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const saved = loadState(userId);
    if (!saved) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFocusMin(saved.focusMin);
    setBreakMin(saved.breakMin);
    setLongBreakMin(saved.longBreakMin);
    setTotalPoints(saved.totalPoints ?? 16);
    setCustomFocusInput(String(saved.focusMin));
    setCustomBreakInput(String(saved.breakMin));
    setCustomLongBreakInput(String(saved.longBreakMin));
    setIsCustomFocus(!FOCUS_OPTIONS.includes(saved.focusMin));
    setIsCustomBreak(!BREAK_OPTIONS.includes(saved.breakMin));
    setIsCustomLongBreak(!LONG_BREAK_OPTIONS.includes(saved.longBreakMin));
    setPhase(saved.phase);
    setSecondsLeft(saved.secondsLeft);
    setPomoCount(saved.pomoCount);
    const restoredPartial = saved.recordedPartialSeconds ?? 0;
    recordedPartialSecondsRef.current = restoredPartial;
    setRecordedPartialSeconds(restoredPartial);
    if (saved.running && saved.startedAt) {
      const elapsed = Math.floor((Date.now() - saved.startedAt) / 1000);
      const remaining = Math.max(0, saved.secondsLeft - elapsed);
      if (remaining > 0) {
        phaseRef.current = saved.phase;
        pomoCountRef.current = saved.pomoCount;
        focusMinRef.current = saved.focusMin;
        breakMinRef.current = saved.breakMin;
        longBreakMinRef.current = saved.longBreakMin;
        secondsLeftRef.current = remaining;
        runningRef.current = true;
        userIdRef.current = userId;
        beginCountdownRef.current({ next: saved.phase, remaining });
      } else if (saved.phase === "focus" && saved.focusMin > 0) {
        setSecondsLeft(0);
        setPomodoroProgress(1);
      }
    } else if (saved.phase === "focus" && saved.focusMin > 0) {
      const focusDur = saved.focusMin * 60;
      setPomodoroProgress(Math.min(1, Math.max(0, 1 - saved.secondsLeft / focusDur)));
    }
  }, [userId]);

  useEffect(() => {
    beginCountdownRef.current = beginCountdown;
  }, [beginCountdown]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  useEffect(() => {
    const originalTitle = document.title;
    if (running) {
      const phaseLabel = PHASE_SESSION_LABEL[phase];
      document.title = `${formatTime(secondsLeft)} · ${phaseLabel} · Kousha`;
    }
    return () => {
      document.title = originalTitle;
    };
  }, [running, secondsLeft, phase]);

  const requestNotification = useCallback(() => {
    if ("Notification" in window && Notification.permission === "default") {
      void Notification.requestPermission().then((perm) => setNotifPermission(perm));
    }
  }, []);

  const handleResetClick = useCallback(() => {
    if (phase === "focus" && pomodoroProgress > 0 && confirmAction !== "reset") {
      setConfirmAction("reset");
      return;
    }
    setConfirmAction(null);
    reset();
  }, [phase, pomodoroProgress, confirmAction, reset]);

  const handleSkipClick = useCallback(() => {
    if (phase === "focus" && pomodoroProgress > 0 && confirmAction !== "skip") {
      setConfirmAction("skip");
      return;
    }
    setConfirmAction(null);
    skipPhase();
  }, [phase, pomodoroProgress, confirmAction, skipPhase]);

  const handleResetPointsClick = useCallback(() => {
    if (ascent > 0 && confirmAction !== "reset-points") {
      setConfirmAction("reset-points");
      return;
    }
    setConfirmAction(null);
    resetPoints();
  }, [ascent, confirmAction, resetPoints]);

  const focusedNote = useMemo(
    () => (focusedNoteId !== null ? notes.find((n) => n.id === focusedNoteId) ?? null : null),
    [notes, focusedNoteId],
  );

  const focusedNoteLabel = useMemo(() => {
    if (!focusedNote) return null;
    const firstLine =
      focusedNote.text
        .split("\n")
        .map((l) => l.trim())
        .find((l) => l.length > 0) ?? "";
    return firstLine.replace(/^#{1,6}\s+/, "").replace(/^[-*+]\s+/, "").trim() || "Untitled note";
  }, [focusedNote]);

  const scrollToSettings = useCallback(() => {
    settingsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const handleClearNotes = useCallback(() => {
    suppressPopoverCloseUntilRef.current = Date.now() + 300;
    notePickerOpenRef.current = false;
    setSelectedNoteId(null);
    setNotePickerOpen(false);
    setPendingPartialDuration(null);
  }, []);

  const duration = durFor(phase, focusMin, breakMin, longBreakMin);
  const unsavedPartialSeconds =
    phase === "focus" ? Math.max(0, focusMin * 60 - secondsLeft - recordedPartialSeconds) : 0;

  const cycleInCycle = Math.min(totalPoints, Math.max(0, ascent));
  const swimmingFishCount = fishCountForProgress(
    computeTimerVisualPoints({
      phase,
      secondsLeft,
      running,
      completedPoints: ascent,
      pomodoroProgress,
    }),
  );

  return (
    <MotionConfig reducedMotion="user">
      <AppPopover
        open={open}
        onOpenChange={handlePopoverOpenChange}
        contentClassName="flex max-h-[min(calc(100svh-5rem),40rem)] w-[min(calc(100vw-1.5rem),22.5rem)] flex-col"
        trigger={
          <Button
            variant="ghost"
            aria-label={running ? `Focus timer running, ${formatTime(secondsLeft)} remaining` : "Focus timer"}
            className={`h-9 min-w-9 gap-1 rounded-lg px-2 sm:h-8 sm:min-w-0 sm:gap-1.5 sm:px-2.5 text-xs font-medium transition-colors ${
              open || running
                ? "bg-primary/15 text-[#235670] dark:text-primary"
                : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
            }`}
            title="Focus timer"
          >
            <Clock className="h-4 w-4 shrink-0" />
            {running ? (
              <span className="tabular-nums font-semibold">{formatTime(secondsLeft)}</span>
            ) : (
              <span className="hidden md:inline">Focus</span>
            )}
          </Button>
        }
      >
        <header className="flex shrink-0 items-center justify-between border-b border-border/60 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Clock className="h-3.5 w-3.5" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <AppPopoverTitle className="text-sm font-semibold tracking-tight text-foreground">
                Focus
              </AppPopoverTitle>
              <span className="text-xs text-muted-foreground">
                {PHASE_SESSION_LABEL[phase]}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-0.5">
            <div className="mr-1 flex items-center justify-end text-xs font-medium tabular-nums text-muted-foreground">
              {cycleInCycle} / {totalPoints} done
            </div>
            <button
              type="button"
              onClick={scrollToSettings}
              className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              title="Timer settings"
              aria-label="Scroll to timer settings"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
            <AppPopoverClose
              aria-label="Close focus timer"
              className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </AppPopoverClose>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {focusedNoteLabel && (
            <div className="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-xs">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                {focusedNoteLabel}
              </span>
              {onFocusedNoteChange && (
                <button
                  type="button"
                  onClick={() => onFocusedNoteChange(null)}
                  aria-label="Unlink focused note"
                  className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {/* 1. Living Koi Water Vessel */}
          <div className="flex flex-col items-center px-6 pt-3 pb-1">
            <ClimbTimer
              secondsLeft={secondsLeft}
              duration={duration}
              phase={phase}
              running={running}
              pomodoroProgress={pomodoroProgress}
              completedPoints={ascent}
              totalPoints={totalPoints}
              activeKoiIds={activeKoiIds}
              pondTheme={pondTheme}
              focusMinutes={focusMinutes}
              focusSessions={focusSessions}
              companionActive={Boolean(companion.paired && companion.partner?.isFocusing)}
              companionKoiStyle={companion.partner?.koiStyle ?? null}
              companionRippleSeq={companion.rippleSeq}
              companionRippleTone={companion.rippleTone}
              companionRippleActive={companion.rippleBurstActive}
            />
            {pondStageLabel && onOpenPond && (
              <button
                type="button"
                onClick={onOpenPond}
                className="mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <span>
                  {pondStageLabel} · {swimmingFishCount} fish
                </span>
                <ChevronRight className="h-3 w-3 opacity-70" />
              </button>
            )}
            <CompanionPondBar companion={companion} selfRunning={running} />
          </div>

          {/* 2. Primary Start / Pause Control */}
          <div className="flex flex-col items-center px-6 pt-2 pb-3">
            <motion.button
              type="button"
              onClick={start}
              title={running ? "Pause" : "Start"}
              aria-label={running ? "Pause focus timer" : "Start focus timer"}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              transition={{ type: "spring", stiffness: 500, damping: 28 }}
              className="flex h-11 w-full max-w-[15rem] items-center justify-center overflow-hidden rounded-full bg-primary text-sm font-semibold text-primary-foreground shadow-sm"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={running ? "running" : "idle"}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="flex items-center justify-center gap-2"
                >
                  {running ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                  {running ? "Pause" : "Start"}
                </motion.span>
              </AnimatePresence>
            </motion.button>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5 text-xs text-muted-foreground">
              <SessionIndicator
                count={cycleInCycle}
                total={totalPoints}
                onDecrease={() => handleTotalPointsChange(totalPoints - 1)}
                onIncrease={() => handleTotalPointsChange(totalPoints + 1)}
              />
              <span className="tabular-nums whitespace-nowrap">
                {cycleInCycle} / {totalPoints} in cycle
              </span>
            </div>
          </div>

          {/* 3. Compact secondary actions */}
          <div className="border-t border-border/60 px-4 py-2">
            <div className="flex flex-wrap items-center justify-center gap-1">
              {phase === "focus" && unsavedPartialSeconds > 0 && secondsLeft > 0 && (
                <SecondaryButton
                  onClick={recordPartialFocus}
                  icon={<Save className="h-3.5 w-3.5" />}
                  label="Save partial"
                />
              )}
              <SecondaryButton
                onClick={handleResetClick}
                icon={<RotateCcw className="h-3.5 w-3.5" />}
                label={confirmAction === "reset" ? "Confirm reset?" : "Reset"}
                danger={confirmAction === "reset"}
              />
              <span className="mx-0.5 h-1 w-1 rounded-full bg-border" aria-hidden="true" />
              <SecondaryButton
                onClick={handleSkipClick}
                icon={<SkipForward className="h-3.5 w-3.5" />}
                label={confirmAction === "skip" ? "Confirm skip?" : "Skip"}
                danger={confirmAction === "skip"}
              />
            </div>
          </div>

          <footer ref={settingsRef} className="border-t border-border/60 bg-background/40 px-5 py-5">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Settings className="h-3.5 w-3.5" />
                Settings
              </div>

              <div className="divide-y divide-border/50">
                <DurationSetting
                  label="Focus"
                  options={FOCUS_OPTIONS}
                  value={focusMin}
                  isCustom={isCustomFocus}
                  customInput={customFocusInput}
                  onChange={handleFocusChange}
                  onCustomInputChange={handleCustomFocusChange}
                  onCustomInputBlur={handleCustomFocusBlur}
                  max={180}
                />
                <DurationSetting
                  label="Short break"
                  options={BREAK_OPTIONS}
                  value={breakMin}
                  isCustom={isCustomBreak}
                  customInput={customBreakInput}
                  onChange={handleBreakChange}
                  onCustomInputChange={handleCustomBreakChange}
                  onCustomInputBlur={handleCustomBreakBlur}
                  max={60}
                />
                <DurationSetting
                  label="Long break"
                  options={LONG_BREAK_OPTIONS}
                  value={longBreakMin}
                  isCustom={isCustomLongBreak}
                  customInput={customLongBreakInput}
                  onChange={handleLongBreakChange}
                  onCustomInputChange={handleCustomLongBreakChange}
                  onCustomInputBlur={handleCustomLongBreakBlur}
                  max={60}
                />
              </div>

              <div className="divide-y divide-border/50">
                <ToggleRow
                  title="Auto-start next session"
                  description="Begin the next phase automatically"
                  checked={autoStart}
                  onChange={setAutoStart}
                />
                <ToggleRow
                  title="Sound alerts"
                  description={sound ? "Chime and notification on" : "Muted"}
                  checked={sound}
                  onChange={setSound}
                />
                <ProgressPointsSetting value={totalPoints} onChange={handleTotalPointsChange} />
                <div className="flex justify-end py-2">
                  <SecondaryButton
                    onClick={handleResetPointsClick}
                    icon={<RotateCcw className="h-3.5 w-3.5" />}
                    label={confirmAction === "reset-points" ? "Confirm reset cycle?" : "Reset cycle"}
                    danger={confirmAction === "reset-points"}
                  />
                </div>
              </div>

              {notifPermission === "default" ? (
                <button
                  type="button"
                  onClick={requestNotification}
                  className="flex min-h-10 w-full items-center justify-between rounded-lg border border-border px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Enable browser notifications
                  <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              ) : null}
            </div>
          </footer>
        </div>
      </AppPopover>

      <AppDialog
        open={notePickerOpen}
        onOpenChange={(next) => {
          if (!next) handleClearNotes();
        }}
        zIndexClass="z-[100]"
        contentClassName="flex max-h-[calc(100dvh-2rem)] max-w-md flex-col"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
          <AppDialogTitle className="text-sm font-semibold text-foreground">
            {pendingPartialDuration === null ? "Link Session to a Note" : "Save Partial Focus Session"}
          </AppDialogTitle>
          <AppDialogClose
            aria-label="Close note picker"
            onClick={handleClearNotes}
            className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </AppDialogClose>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          <div className="space-y-3">
            {pendingPartialDuration !== null && (
              <p className="text-xs text-muted-foreground">
                Record {Math.floor(pendingPartialDuration / 60)}m {pendingPartialDuration % 60}s of focus time.
              </p>
            )}
            <NoteSelect notes={noteOptions} value={selectedNoteId} onChange={(id) => setSelectedNoteId(id)} />
          </div>
        </div>
        <div className="flex shrink-0 gap-2 border-t border-border px-4 py-3">
          <Button
            onClick={() => {
              if (selectedNoteId !== null) {
                if (pendingPartialDuration === null) {
                  finishFocus(selectedNoteId);
                } else {
                  savePartialFocus(selectedNoteId);
                }
              }
            }}
            disabled={selectedNoteId === null}
            className="flex-1"
          >
            <Check className="mr-1.5 h-4 w-4" />
            Save with Note
          </Button>
          <Button
            onClick={() => (pendingPartialDuration === null ? finishFocus(null) : savePartialFocus(null))}
            variant="outline"
            className="flex-1"
          >
            {pendingPartialDuration === null ? "Skip Note" : "Save without Note"}
          </Button>
        </div>
      </AppDialog>

      <AppDialog
        open={recapOpen}
        onOpenChange={(next) => {
          if (!next) {
            suppressPopoverCloseUntilRef.current = Date.now() + 300;
            recapOpenRef.current = false;
          }
          setRecapOpen(next);
        }}
        zIndexClass="z-[110]"
        contentClassName="max-w-sm"
      >
        <div className="flex items-center gap-2 border-b border-border bg-primary px-4 py-3">
          <Trophy className="h-4 w-4 text-primary-foreground" />
          <AppDialogTitle className="text-sm font-semibold text-primary-foreground">
            Daily Goal Reached
          </AppDialogTitle>
        </div>
        <div className="px-4 py-4">
          <p className="mb-4 text-sm text-muted-foreground">You reached your focus goal for today. Nice work.</p>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-border bg-background/60 p-3 text-center">
              <div className="tabular-nums flex items-center justify-center gap-1 text-lg font-semibold text-foreground">
                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                {recap.minutes}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">min focused</div>
            </div>
            <div className="rounded-lg border border-border bg-background/60 p-3 text-center">
              <div className="tabular-nums text-lg font-semibold text-foreground">{recap.sessions}</div>
              <div className="mt-1 text-[11px] text-muted-foreground">sessions</div>
            </div>
            <div className="rounded-lg border border-border bg-background/60 p-3 text-center">
              <div className="tabular-nums flex items-center justify-center gap-1 text-lg font-semibold text-primary">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {getDailyGoal(userId)}m
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">goal</div>
            </div>
          </div>
        </div>
        <div className="flex justify-end border-t border-border px-4 py-3">
          <Button onClick={() => setRecapOpen(false)}>
            <Check className="mr-1.5 h-4 w-4" />
            Got it
          </Button>
        </div>
      </AppDialog>
    </MotionConfig>
  );
}
