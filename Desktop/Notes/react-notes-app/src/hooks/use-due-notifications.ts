import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import type { NoteItem } from "@/types";

export type ReminderStage = "days" | "hours" | "overdue" | "later";

export interface ReminderSettings {
  daysBefore: number; // e.g. 1, 2, 3, 7
  hoursBefore: number; // e.g. 1, 2, 3, 6, 12
  browserNotify: boolean;
}

export interface DueReminder {
  note: NoteItem;
  title: string;
  dueMs: number;
  diffMs: number;
  stage: ReminderStage;
  relativeLabel: string;
  dateTimeLabel: string;
  dedupKey: string;
}

export interface LiveToastAlert {
  id: string;
  noteId: number;
  title: string;
  relativeLabel: string;
  stage: ReminderStage;
}

const DEFAULT_SETTINGS: ReminderSettings = {
  daysBefore: 3,
  hoursBefore: 3,
  browserNotify: true,
};

function settingsKey(userId: number) {
  return `flux_reminder_settings_${userId}`;
}

function notifiedKey(userId: number) {
  return `flux_reminder_notified_${userId}`;
}

function loadSettings(userId: number): ReminderSettings {
  try {
    const raw = localStorage.getItem(settingsKey(userId));
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ReminderSettings>;
    return {
      daysBefore:
        typeof parsed.daysBefore === "number" && parsed.daysBefore >= 1 && parsed.daysBefore <= 14
          ? parsed.daysBefore
          : DEFAULT_SETTINGS.daysBefore,
      hoursBefore:
        typeof parsed.hoursBefore === "number" && parsed.hoursBefore >= 1 && parsed.hoursBefore <= 24
          ? parsed.hoursBefore
          : DEFAULT_SETTINGS.hoursBefore,
      browserNotify:
        typeof parsed.browserNotify === "boolean"
          ? parsed.browserNotify
          : DEFAULT_SETTINGS.browserNotify,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadNotified(userId: number): Record<string, number> {
  try {
    const raw = localStorage.getItem(notifiedKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveNotified(userId: number, map: Record<string, number>) {
  try {
    const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const pruned: Record<string, number> = {};
    for (const [k, ts] of Object.entries(map)) {
      if (ts >= cutoff) pruned[k] = ts;
    }
    localStorage.setItem(notifiedKey(userId), JSON.stringify(pruned));
  } catch {
    // ignore storage errors
  }
}

export function extractNoteTitle(text: string): string {
  const firstLine =
    text
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? "";
  return (
    firstLine
      .replace(/^#{1,6}\s+/, "")
      .replace(/^[-*+]\s+/, "")
      .replace(/[*_`]/g, "")
      .trim() || "Untitled note"
  );
}

function calendarDayDiff(dueMs: number, nowMs: number): number {
  const nowDate = new Date(nowMs);
  const dueDate = new Date(dueMs);
  const todayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const dueStart = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate()).getTime();
  return Math.round((dueStart - todayStart) / 86_400_000);
}

function formatRelative(diffMs: number, dueMs: number, nowMs: number): string {
  const absMin = Math.max(1, Math.round(Math.abs(diffMs) / 60000));
  const absHours = Math.floor(absMin / 60);
  const remMin = absMin % 60;
  const absDays = Math.floor(absHours / 24);

  if (diffMs < 0) {
    if (absDays >= 1) return `Overdue ${absDays}d`;
    if (absHours >= 1) return `Overdue ${absHours}h`;
    return `Overdue ${absMin}m`;
  }

  if (absMin < 60) return `In ${absMin}m`;
  if (absHours < 24) {
    return remMin > 0 && absHours < 6 ? `In ${absHours}h ${remMin}m` : `In ${absHours}h`;
  }
  const dayDiff = Math.max(1, calendarDayDiff(dueMs, nowMs));
  return dayDiff === 1 ? "Tomorrow" : `In ${dayDiff} days`;
}

function formatDateTime(dueMs: number): string {
  const d = new Date(dueMs);
  const date = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function useDueNotifications(userId: number, notes: readonly NoteItem[]) {
  const [settings, setSettings] = useState<ReminderSettings>(() => loadSettings(userId));
  const [now, setNow] = useState(() => Date.now());
  const [toasts, setToasts] = useState<LiveToastAlert[]>([]);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
  });

  const notifiedRef = useRef<Record<string, number>>(loadNotified(userId));

  useEffect(() => {
    setSettings(loadSettings(userId));
    notifiedRef.current = loadNotified(userId);
  }, [userId]);

  const updateSettings = useCallback(
    (patch: Partial<ReminderSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        try {
          localStorage.setItem(settingsKey(userId), JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [userId],
  );

  const requestPermission = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === "granted") {
        updateSettings({ browserNotify: true });
      }
    } catch {
      // ignore
    }
  }, [updateSettings]);

  // Tick every 60 seconds so upcoming reminders transition cleanly from days -> hours -> overdue
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const { reminders, laterReminders } = useMemo(() => {
    const currentNow = Math.max(now, Date.now());
    const hoursMs = settings.hoursBefore * 60 * 60 * 1000;
    const active: DueReminder[] = [];
    const later: DueReminder[] = [];

    for (const note of notes) {
      if (note.completed || !note.dueDate) continue;
      const dueMs = new Date(note.dueDate).getTime();
      if (!Number.isFinite(dueMs)) continue;

      const diffMs = dueMs - currentNow;
      const dayDiff = calendarDayDiff(dueMs, currentNow);
      const title = extractNoteTitle(note.text);

      let stage: ReminderStage;
      if (diffMs < 0) {
        stage = "overdue";
      } else if (diffMs <= hoursMs) {
        stage = "hours";
      } else if (dayDiff <= settings.daysBefore) {
        stage = "days";
      } else {
        stage = "later";
      }

      const entry: DueReminder = {
        note,
        title,
        dueMs,
        diffMs,
        stage,
        relativeLabel: formatRelative(diffMs, dueMs, currentNow),
        dateTimeLabel: formatDateTime(dueMs),
        dedupKey: `${note.id}:${note.dueDate}:${stage}`,
      };

      if (stage === "later") {
        later.push(entry);
      } else {
        active.push(entry);
      }
    }

    active.sort((a, b) => a.dueMs - b.dueMs);
    later.sort((a, b) => a.dueMs - b.dueMs);
    return { reminders: active, laterReminders: later };
  }, [notes, now, settings.daysBefore, settings.hoursBefore]);

  // Fire deduplicated browser notifications and subtle in-app toast alerts for newly-entered reminder windows
  useEffect(() => {
    if (reminders.length === 0) return;

    const already = notifiedRef.current;
    const newlyTriggered: DueReminder[] = [];

    for (const r of reminders) {
      const isFreshOverdue = r.stage === "overdue" && Math.abs(r.diffMs) <= 15 * 60 * 1000;
      const shouldNotify = r.stage === "hours" || r.stage === "days" || isFreshOverdue;
      if (!shouldNotify) continue;

      if (!already[r.dedupKey]) {
        already[r.dedupKey] = Date.now();
        newlyTriggered.push(r);
      }
    }

    if (newlyTriggered.length === 0) return;
    saveNotified(userId, already);

    if (
      settings.browserNotify &&
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      for (const r of newlyTriggered.slice(0, 3)) {
        const heading =
          r.stage === "hours"
            ? `Due soon (${r.relativeLabel})`
            : r.stage === "days"
              ? `Upcoming deadline (${r.relativeLabel})`
              : "Note deadline reached";
        try {
          const n = new Notification(heading, {
            body: `${r.title} · ${r.dateTimeLabel}`,
            tag: r.dedupKey,
          });
          n.onclick = () => {
            window.focus();
            n.close();
          };
        } catch {
          // ignore browser notification failures
        }
      }
    }

    const topAlert = newlyTriggered[0];
    if (topAlert) {
      const alertId = topAlert.dedupKey;
      setToasts((prev) => {
        if (prev.some((t) => t.id === alertId)) return prev;
        return [
          ...prev.slice(-1),
          {
            id: alertId,
            noteId: topAlert.note.id,
            title: topAlert.title,
            relativeLabel: topAlert.relativeLabel,
            stage: topAlert.stage,
          },
        ];
      });
    }
  }, [reminders, settings.browserNotify, userId]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    if (toasts.length === 0) return;
    const id = setTimeout(() => {
      setToasts((prev) => prev.slice(1));
    }, 8000);
    return () => clearTimeout(id);
  }, [toasts]);

  const urgentCount = useMemo(
    () => reminders.filter((r) => r.stage === "hours" || r.stage === "overdue").length,
    [reminders],
  );

  return {
    reminders,
    laterReminders,
    urgentCount,
    settings,
    updateSettings,
    notifPermission,
    requestPermission,
    toasts,
    dismissToast,
  } as const;
}
