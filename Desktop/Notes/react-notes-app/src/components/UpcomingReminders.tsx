import { useState } from "react";
import { createPortal } from "react-dom";
import { Bell, Check, Clock, Settings, Timer, X, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppPopover, AppPopoverTitle, AppPopoverClose } from "@/components/ui/popover";
import { useAuth } from "@/lib/auth-context";
import { useDueNotifications, type DueReminder } from "@/hooks/use-due-notifications";
import type { NoteItem } from "@/types";

const DAYS_OPTIONS = [1, 2, 3, 7] as const;
const HOURS_OPTIONS = [1, 2, 3, 6, 12] as const;

export function UpcomingReminders({
  open,
  onOpenChange,
  notes,
  onFocusNote,
  onToggleComplete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notes: readonly NoteItem[];
  onFocusNote: (id: number) => void;
  onToggleComplete: (id: number) => void;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? 0;
  const [showSettings, setShowSettings] = useState(false);

  const {
    reminders,
    laterReminders,
    urgentCount,
    settings,
    updateSettings,
    notifPermission,
    requestPermission,
    toasts,
    dismissToast,
  } = useDueNotifications(userId, notes);

  const soonList = reminders.filter((r) => r.stage === "overdue" || r.stage === "hours");
  const upcomingList = reminders.filter((r) => r.stage === "days");
  const totalCount = reminders.length;
  const hasAnyScheduled = totalCount > 0 || laterReminders.length > 0;

  const renderRow = (r: DueReminder) => {
    const badgeClass =
      r.stage === "overdue"
        ? "bg-rose-100 text-rose-700 dark:bg-rose-900/45 dark:text-rose-200"
        : r.stage === "hours"
          ? "bg-amber-100 text-amber-800 dark:bg-amber-900/45 dark:text-amber-200"
          : r.stage === "days"
            ? "bg-primary/15 text-primary"
            : "bg-muted text-muted-foreground";

    return (
      <div
        key={r.dedupKey}
        className="flex items-start justify-between gap-2.5 rounded-xl border border-border/70 bg-background/60 p-3 transition-colors hover:border-foreground/20"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className={`inline-block shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${badgeClass}`}>
              {r.relativeLabel}
            </span>
            <span className="tabular-nums truncate text-[11px] text-muted-foreground">
              {r.dateTimeLabel}
            </span>
          </div>
          <p className="mt-1.5 truncate text-xs font-medium text-foreground">{r.title}</p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              onOpenChange(false);
              onFocusNote(r.note.id);
            }}
            aria-label={`Focus on ${r.title}`}
            title="Start focus session"
            className="h-8 w-8 sm:h-7 sm:w-7 text-muted-foreground hover:text-primary"
          >
            <Timer className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onToggleComplete(r.note.id)}
            aria-label={`Mark ${r.title} complete`}
            title="Mark complete"
            className="h-8 w-8 sm:h-7 sm:w-7 text-muted-foreground hover:text-emerald-500"
          >
            <Check className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    );
  };

  return (
    <>
      <AppPopover
        open={open}
        onOpenChange={onOpenChange}
        contentClassName="w-[min(calc(100vw-1.5rem),23.5rem)]"
        trigger={
          <Button
            variant="ghost"
            size="icon"
            aria-label={
              totalCount > 0
                ? `Upcoming reminders (${totalCount})`
                : "Upcoming reminders"
            }
            className={`relative h-9 w-9 sm:h-8 sm:w-8 rounded-lg transition-colors ${
              open
                ? "bg-primary/15 text-[#235670] dark:text-primary"
                : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
            }`}
            title="Upcoming reminders"
          >
            <Bell className="h-4 w-4" />
            {totalCount > 0 ? (
              <span
                className={`tabular-nums absolute right-0.5 top-0.5 sm:-right-0.5 sm:-top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none ${
                  urgentCount > 0
                    ? "bg-destructive text-destructive-foreground"
                    : "bg-primary text-primary-foreground"
                }`}
              >
                {totalCount > 9 ? "9+" : totalCount}
              </span>
            ) : laterReminders.length > 0 ? (
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 sm:right-1 sm:top-1 h-1.5 w-1.5 rounded-full bg-primary/70"
              />
            ) : null}
          </Button>
        }
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            <AppPopoverTitle className="text-sm font-semibold text-foreground">
              Reminders
            </AppPopoverTitle>
          </div>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              aria-label="Reminder settings"
              aria-pressed={showSettings}
              title="Reminder settings"
              className={`flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-lg transition-colors ${
                showSettings
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
            <AppPopoverClose
              aria-label="Close reminders"
              className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </AppPopoverClose>
          </div>
        </div>

        {/* Settings panel */}
        {showSettings ? (
          <div className="space-y-4 p-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">Days-before alert</span>
                <span className="tabular-nums text-muted-foreground">
                  {settings.daysBefore} day{settings.daysBefore !== 1 && "s"} ahead
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {DAYS_OPTIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={settings.daysBefore === d}
                    onClick={() => updateSettings({ daysBefore: d })}
                    className={`min-h-8 rounded-lg text-xs font-medium transition-colors ${
                      settings.daysBefore === d
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">Hours-before alert</span>
                <span className="tabular-nums text-muted-foreground">
                  {settings.hoursBefore} hour{settings.hoursBefore !== 1 && "s"} ahead
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {HOURS_OPTIONS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={settings.hoursBefore === h}
                    onClick={() => updateSettings({ hoursBefore: h })}
                    className={`min-h-8 rounded-lg text-xs font-medium transition-colors ${
                      settings.hoursBefore === h
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {h}h
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3.5">
              <div>
                <p className="text-xs font-medium text-foreground">Browser alerts</p>
                <p className="text-[11px] text-muted-foreground">
                  {notifPermission === "granted"
                    ? "Desktop notifications enabled"
                    : notifPermission === "denied"
                      ? "Blocked in browser settings"
                      : notifPermission === "unsupported"
                        ? "Not supported in this browser"
                        : "Allow OS alerts before deadlines"}
                </p>
              </div>
              {notifPermission === "default" ? (
                <Button size="sm" onClick={() => void requestPermission()} className="h-8 px-2.5 text-xs">
                  Enable
                </Button>
              ) : notifPermission === "granted" ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.browserNotify}
                  aria-label="Toggle browser deadline alerts"
                  onClick={() => updateSettings({ browserNotify: !settings.browserNotify })}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    settings.browserNotify ? "bg-primary" : "bg-foreground/25"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-background shadow-sm transition-transform duration-150 ${
                      settings.browserNotify ? "translate-x-5.5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="max-h-[min(calc(100svh-12rem),26rem)] overflow-y-auto p-4">
            {/* Compact browser alert prompt */}
            {notifPermission === "default" && (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-md border border-border bg-muted/60 px-3 py-2.5">
                <span className="text-xs text-muted-foreground">
                  Get desktop alerts {settings.daysBefore}d &amp; {settings.hoursBefore}h before due times
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void requestPermission()}
                  className="h-7 shrink-0 px-2.5 text-xs"
                >
                  Enable
                </Button>
              </div>
            )}

            {!hasAnyScheduled ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Calendar className="mb-2 h-7 w-7 text-muted-foreground/60" />
                <p className="text-xs font-medium text-foreground">No upcoming deadlines</p>
                <p className="mt-1 max-w-[16rem] text-xs text-muted-foreground">
                  Add a due date and time to any note to get notified {settings.daysBefore}d and {settings.hoursBefore}h ahead.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {soonList.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Clock className="h-3.5 w-3.5 text-destructive" />
                      <span>Due soon &amp; overdue</span>
                    </div>
                    <div className="space-y-2">{soonList.map(renderRow)}</div>
                  </div>
                )}

                {upcomingList.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Calendar className="h-3.5 w-3.5 text-primary" />
                      <span>Next {settings.daysBefore} days</span>
                    </div>
                    <div className="space-y-2">{upcomingList.map(renderRow)}</div>
                  </div>
                )}

                {laterReminders.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-medium">Scheduled later</span>
                      <span className="text-[11px]">
                        Alerts {settings.daysBefore}d &amp; {settings.hoursBefore}h before
                      </span>
                    </div>
                    <div className="space-y-2">{laterReminders.map(renderRow)}</div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </AppPopover>

      {/* Quiet bottom-right in-app toast for newly triggered upcoming reminders */}
      {toasts.length > 0 &&
        createPortal(
          <div
            aria-live="polite"
            className="fixed bottom-4 left-4 z-[85] flex w-[min(calc(100vw-2rem),22rem)] flex-col gap-2"
          >
            {toasts.map((toast) => (
              <div
                key={toast.id}
                role="status"
                className="flex items-start gap-3 rounded-xl border border-border bg-popover p-3.5 text-popover-foreground shadow-xl"
              >
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                  <Bell className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground">
                    {toast.stage === "hours" ? "Due soon" : "Upcoming deadline"} · {toast.relativeLabel}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{toast.title}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        dismissToast(toast.id);
                        onFocusNote(toast.noteId);
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-[11px] font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                    >
                      <Timer className="h-3 w-3" />
                      Focus now
                    </button>
                    <button
                      type="button"
                      onClick={() => dismissToast(toast.id)}
                      className="rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss reminder"
                  className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
