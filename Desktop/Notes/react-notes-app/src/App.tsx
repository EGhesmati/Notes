import { useState, useMemo, useCallback, lazy, Suspense, useEffect, useRef } from "react";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AutoTextarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { AppDialog, AppDialogTitle, AppDialogDescription, AppDialogClose } from "@/components/ui/dialog";
import {
  Plus,
  Search,
  Sun,
  Moon,
  Loader2,
  LogOut,
  Shield,
  X,
  LayoutGrid,
  List,
  Columns3,
  Trash2,
  RotateCcw,
  Inbox,
  UserRound,
  KeyRound,
  ChevronDown,
  SlidersHorizontal,
  WifiOff,
  Timer,
  Headphones,
} from "lucide-react";
import { AppIcon } from "@/components/AppIcon";
import { useTheme } from "@/hooks/use-theme";
import { useDebounce } from "@/hooks/use-debounce";
import { useUserNotes } from "@/hooks/use-user-notes";
import { usePomodoroStats, timePerNoteMap, todaysFocus, getDailyGoal } from "@/hooks/use-pomodoro-stats";
import { extractNoteTitle } from "@/hooks/use-due-notifications";
import { changePassword, changeUsername } from "@/lib/api";
import { PomodoroTimer } from "@/components/PomodoroTimer";
import PomodoroStats from "@/components/PomodoroStats";
import { AmbientSoundPlayer } from "@/components/AmbientSoundPlayer";
import { UpcomingReminders } from "@/components/UpcomingReminders";
import { TimeChips } from "@/components/TimeChips";
import { useAuth } from "@/lib/auth-context";
import { LoginPage } from "@/pages/LoginPage";
import { NOTE_COLORS, PRIORITY_BADGE } from "@/types";
import type { NoteItem, Priority } from "@/types";
import type { NotesViewMode } from "@/components/NotesGrid";

const NotesGrid = lazy(() => import("@/components/NotesGrid"));

const MAX_COLLAPSED_TAGS = 6;

function toISO(date: string | undefined, time: string | undefined): string | undefined {
  if (!date) return undefined;
  const raw = (time || "23:59").trim();
  const [rawH = "23", rawM = "59"] = raw.split(":");
  const hNum = Math.min(23, Math.max(0, Number.parseInt(rawH, 10) || 0));
  const mNum = Math.min(59, Math.max(0, Number.parseInt(rawM, 10) || 0));
  const hh = String(hNum).padStart(2, "0");
  const mm = String(mNum).padStart(2, "0");
  const parsed = new Date(`${date}T${hh}:${mm}:00`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function formatShortCountdown(iso: string): { label: string; urgent: boolean } {
  const diffMs = new Date(iso).getTime() - Date.now();
  const absMin = Math.max(1, Math.round(Math.abs(diffMs) / 60000));
  const absHours = Math.floor(absMin / 60);
  const absDays = Math.floor(absHours / 24);
  if (diffMs < 0) {
    return {
      label: absDays >= 1 ? `Overdue ${absDays}d` : absHours >= 1 ? `Overdue ${absHours}h` : `Overdue ${absMin}m`,
      urgent: true,
    };
  }
  if (absMin < 60) return { label: `In ${absMin}m`, urgent: true };
  if (absHours < 24) return { label: `In ${absHours}h`, urgent: absHours <= 6 };
  return { label: absDays === 1 ? "Tomorrow" : `In ${absDays}d`, urgent: false };
}

export default function App() {
  const { isLoggedIn, signOut } = useAuth();
  const { theme, toggle } = useTheme();

  if (!isLoggedIn) {
    return <LoginPage theme={theme} onToggleTheme={toggle} />;
  }

  return <AppShell signOut={signOut} theme={theme} onToggleTheme={toggle} />;
}

function AppShell({
  signOut,
  theme,
  onToggleTheme,
}: {
  signOut: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}) {
  const { user, isOffline, updateUser, refreshToken } = useAuth();
  const userId = user?.id ?? 0;

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const [text, setText] = useState("");
  const [priority, setPriority] = useState<Priority | undefined>();
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [noteTags, setNoteTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [composerExpanded, setComposerExpanded] = useState(false);

  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [showAllTags, setShowAllTags] = useState(false);

  const {
    notes,
    trash,
    setNotes: addNoteApi,
    editNote: editNoteApi,
    deleteNote: deleteNoteApi,
    restoreNote,
    deleteNotePermanent,
    reorder: reorderNotesApi,
    toggleComplete,
    syncError,
    retrySync,
  } = useUserNotes();

  const { stats: pomoStats } = usePomodoroStats(userId);
  const timeOnNote = useMemo(() => timePerNoteMap(pomoStats), [pomoStats]);
  const todayStats = useMemo(() => todaysFocus(pomoStats), [pomoStats]);
  const dailyGoal = useMemo(() => getDailyGoal(userId), [userId]);
  const dailyPct = dailyGoal > 0 ? Math.min(100, Math.round((todayStats.minutes / dailyGoal) * 100)) : 0;

  const [search, setSearch] = useState("");

  // Mutual exclusion across header overlays
  const [activePanel, setActivePanel] = useState<"stats" | "sound" | "reminders" | null>(null);
  const [focusedNoteId, setFocusedNoteId] = useState<number | null>(null);

  const [showUsers, setShowUsers] = useState(false);
  const [showSignOut, setShowSignOut] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [showAccount, setShowAccount] = useState(false);

  const [view, setView] = useState<NotesViewMode>(() => {
    try {
      const saved = localStorage.getItem("notes_view_mode");
      if (saved === "grid" || saved === "kanban" || saved === "ledger") return saved;
      return "ledger";
    } catch {
      return "ledger";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("notes_view_mode", view);
    } catch {
      // ignore
    }
  }, [view]);

  // Global keyboard shortcuts: '/' focuses search, 'n' focuses composer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        composerRef.current?.focus();
        setComposerExpanded(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const debouncedSearch = useDebounce(search, 200);

  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of notes) {
      if (n.tags) {
        for (const t of n.tags) {
          map.set(t, (map.get(t) || 0) + 1);
        }
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [notes]);

  // Top 3 upcoming/overdue notes for the right-edge Focus Margin
  const marginDeadlines = useMemo(() => {
    return notes
      .filter((n) => !n.completed && n.dueDate)
      .map((n) => ({
        note: n,
        dueMs: new Date(n.dueDate!).getTime(),
        title: extractNoteTitle(n.text),
      }))
      .filter((x) => Number.isFinite(x.dueMs))
      .sort((a, b) => a.dueMs - b.dueMs)
      .slice(0, 3);
  }, [notes]);

  const showComposerMeta =
    composerExpanded ||
    text.length > 0 ||
    priority !== undefined ||
    dueDate.length > 0 ||
    noteTags.length > 0;

  const addNote = useCallback(() => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const color = NOTE_COLORS[Math.floor(Math.random() * NOTE_COLORS.length)].name;

    const extracted = (trimmed.match(/#[a-zA-Z0-9_\u0600-\u06FF-]+/g) || []).map((t) =>
      t.slice(1).trim(),
    );
    const finalTags = Array.from(new Set([...noteTags, ...extracted]));

    void addNoteApi({
      text: trimmed,
      color,
      priority,
      dueDate: toISO(dueDate, dueTime),
      tags: finalTags,
    });
    setText("");
    setPriority(undefined);
    setDueDate("");
    setDueTime("");
    setNoteTags([]);
    setTagInput("");
    setComposerExpanded(false);
  }, [text, priority, dueDate, dueTime, noteTags, addNoteApi]);

  const editNote = useCallback(
    (
      id: number,
      newText: string,
      newPriority?: Priority,
      newDueDate?: string,
      newDueTime?: string,
      newTags?: string[],
    ) => {
      void editNoteApi(id, {
        text: newText,
        priority: newPriority !== undefined ? newPriority || null : undefined,
        dueDate: newDueDate !== undefined ? toISO(newDueDate, newDueTime) || null : undefined,
        tags: newTags,
      });
    },
    [editNoteApi],
  );

  const deleteNote = useCallback(
    (id: number) => {
      if (focusedNoteId === id) setFocusedNoteId(null);
      void deleteNoteApi(id);
    },
    [deleteNoteApi, focusedNoteId],
  );

  const togglePin = useCallback(
    (id: number) => {
      const note = notes.find((n) => n.id === id);
      if (note) {
        void editNoteApi(id, { pinned: !note.pinned });
      }
    },
    [notes, editNoteApi],
  );

  const handleReorder = useCallback(
    (orderedIds: number[]) => {
      void reorderNotesApi(orderedIds);
    },
    [reorderNotesApi],
  );

  const handleFocusNote = useCallback((id: number) => {
    setFocusedNoteId(id);
  }, []);

  const filtered = useMemo(() => {
    let list = notes;
    if (selectedTag) {
      list = list.filter((n) => n.tags && n.tags.includes(selectedTag));
    }
    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase();
      list = list.filter(
        (n) =>
          n.text.toLowerCase().includes(q) ||
          (n.tags && n.tags.some((t) => t.toLowerCase().includes(q))),
      );
    }
    return [...list].sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return 0;
    });
  }, [notes, debouncedSearch, selectedTag]);

  const visibleTags = showAllTags ? allTags : allTags.slice(0, MAX_COLLAPSED_TAGS);
  const hiddenTagCount = Math.max(0, allTags.length - MAX_COLLAPSED_TAGS);

  return (
    <div className="flex min-h-svh flex-col bg-background lg:grid lg:grid-cols-[1fr_340px] xl:grid-cols-[1fr_360px]">
      {/* Left: Main Archival Studio Ledger Sheet */}
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 border-b-2 border-foreground px-4 py-3 sm:px-8 sm:py-3.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <AppIcon className="h-6 w-6 shrink-0" />
              <h1 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                Flux
              </h1>
              {isOffline ? (
                <span
                  className="inline-flex items-center gap-1 rounded bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                  title="Notes and focus sessions are stored locally on this device"
                >
                  <WifiOff className="h-3 w-3 shrink-0" />
                  <span className="hidden sm:inline">Local</span>
                </span>
              ) : syncError ? (
                <button
                  type="button"
                  onClick={retrySync}
                  className="inline-flex items-center gap-1.5 rounded bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                  title={`${syncError} Click to retry sync.`}
                >
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                  <span className="hidden sm:inline">Local</span>
                </button>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
              <AmbientSoundPlayer
                open={activePanel === "sound"}
                onOpenChange={(v) => setActivePanel(v ? "sound" : null)}
              />
              <PomodoroStats
                open={activePanel === "stats"}
                onOpenChange={(v) => setActivePanel(v ? "stats" : null)}
                notes={notes}
              />
              <UpcomingReminders
                open={activePanel === "reminders"}
                onOpenChange={(v) => setActivePanel(v ? "reminders" : null)}
                notes={notes}
                onFocusNote={handleFocusNote}
                onToggleComplete={toggleComplete}
              />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setActivePanel(null);
                  setShowTrash(true);
                }}
                aria-label={trash.length > 0 ? `Trash (${trash.length} items)` : "Trash"}
                className="relative h-10 w-10 sm:h-8 sm:w-8 rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                title="Trash"
              >
                <Trash2 className="h-4 w-4" />
                {trash.length > 0 && (
                  <span className="tabular-nums absolute right-0.5 top-0.5 sm:-right-0.5 sm:-top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-destructive-foreground">
                    {trash.length}
                  </span>
                )}
              </Button>

              <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />

              <BaseMenu.Root>
                <BaseMenu.Trigger
                  render={
                    <Button
                      variant="ghost"
                      aria-label="Account and preferences"
                      className="h-10 min-w-10 gap-1.5 rounded-md px-2 sm:h-8 sm:min-w-0 sm:px-2 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
                    >
                      <UserRound className="h-4 w-4 shrink-0" />
                      {user?.name && (
                        <span className="hidden max-w-20 truncate sm:inline">{user.name}</span>
                      )}
                      <ChevronDown className="hidden h-3.5 w-3.5 opacity-60 sm:inline" />
                    </Button>
                  }
                />
                <BaseMenu.Portal>
                  <BaseMenu.Positioner align="end" sideOffset={8} className="z-50">
                    <BaseMenu.Popup className="min-w-48 overflow-hidden rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-xl outline-none transition-all duration-150 data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:scale-[0.98] data-ending-style:opacity-0">
                      <div className="mb-1 border-b border-border/60 px-2.5 py-2">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {user?.name || "Workspace"}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {isOffline ? "Offline · saved on this device" : "Synced account"}
                        </p>
                      </div>

                      {!isOffline && (
                        <BaseMenu.Item
                          onClick={() => {
                            setActivePanel(null);
                            setShowAccount(true);
                          }}
                          className="flex min-h-9 cursor-pointer items-center gap-2 rounded px-2.5 py-1.5 text-xs font-medium text-foreground outline-none data-highlighted:bg-secondary"
                        >
                          <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
                          Account settings
                        </BaseMenu.Item>
                      )}

                      {user?.isAdmin && (
                        <BaseMenu.Item
                          onClick={() => {
                            setActivePanel(null);
                            setShowUsers(true);
                          }}
                          className="flex min-h-9 cursor-pointer items-center gap-2 rounded px-2.5 py-1.5 text-xs font-medium text-foreground outline-none data-highlighted:bg-secondary"
                        >
                          <Shield className="h-3.5 w-3.5 text-muted-foreground" />
                          Manage users
                        </BaseMenu.Item>
                      )}

                      <BaseMenu.Item
                        onClick={onToggleTheme}
                        className="flex min-h-9 cursor-pointer items-center gap-2 rounded px-2.5 py-1.5 text-xs font-medium text-foreground outline-none data-highlighted:bg-secondary"
                      >
                        {theme === "dark" ? (
                          <Sun className="h-3.5 w-3.5 text-muted-foreground" />
                        ) : (
                          <Moon className="h-3.5 w-3.5 text-muted-foreground" />
                        )}
                        {theme === "dark" ? "Fjord frost (Light)" : "Polar night (Dark)"}
                      </BaseMenu.Item>

                      <BaseMenu.Separator className="my-1 h-px bg-border/60" />

                      <BaseMenu.Item
                        onClick={() => {
                          setActivePanel(null);
                          setShowSignOut(true);
                        }}
                        className="flex min-h-9 cursor-pointer items-center gap-2 rounded px-2.5 py-1.5 text-xs font-medium text-destructive outline-none data-highlighted:bg-destructive/10"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign out
                      </BaseMenu.Item>
                    </BaseMenu.Popup>
                  </BaseMenu.Positioner>
                </BaseMenu.Portal>
              </BaseMenu.Root>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-12 pt-4 sm:px-8 sm:pt-5">
          {/* Borderless Inline Archival Composer */}
          <section aria-label="New note" className="border-b border-border pb-3.5">
            <div className="flex items-start gap-2.5">
              <AutoTextarea
                ref={composerRef}
                minRows={1}
                maxHeight={200}
                placeholder="Write a note, #tag, or Markdown..."
                aria-label="Write a new note"
                value={text}
                onFocus={() => setComposerExpanded(true)}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    addNote();
                  } else if (e.key === "Enter" && !e.shiftKey && !text.includes("\n")) {
                    e.preventDefault();
                    addNote();
                  }
                }}
                className="min-h-10 flex-1 border-transparent bg-transparent px-0 py-2 text-[15px] shadow-none placeholder:text-muted-foreground focus-visible:border-transparent focus-visible:ring-0 dark:bg-transparent"
              />
              <div className="flex shrink-0 items-center gap-1 pt-1">
                {!showComposerMeta && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setComposerExpanded(true)}
                    aria-label="Show priority, due date, and tag options"
                    title="Priority, due date, and tags"
                    className="h-9 w-9 text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  onClick={addNote}
                  disabled={!text.trim()}
                  className="h-9 rounded-md bg-foreground px-3.5 text-xs font-medium text-background hover:bg-foreground/90"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add note</span>
                </Button>
              </div>
            </div>

            {showComposerMeta && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-2 pt-2">
                <div className="flex items-center gap-1">
                  <span className="mr-0.5 text-[11px] font-medium text-muted-foreground">Priority</span>
                  {(["low", "medium", "high"] as Priority[]).map((p) => {
                    const sel = priority === p;
                    const b = PRIORITY_BADGE[p];
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={sel}
                        onClick={() => setPriority((prev) => (prev === p ? undefined : p))}
                        className={`min-h-7 rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] transition-colors ${
                          sel
                            ? `${b.className} ring-1 ring-current/35`
                            : "bg-secondary text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {b.label}
                      </button>
                    );
                  })}
                </div>

                <span className="hidden h-3.5 w-px bg-border sm:inline-block" aria-hidden="true" />

                <div className="flex items-center gap-1.5">
                  <label htmlFor="composer-due" className="text-[11px] font-medium text-muted-foreground">
                    Due
                  </label>
                  <input
                    id="composer-due"
                    type="date"
                    value={dueDate}
                    onChange={(e) => {
                      setDueDate(e.target.value);
                      if (!e.target.value) setDueTime("");
                    }}
                    className="h-7 w-32 rounded border border-input bg-card px-2 text-xs text-foreground focus:border-ring focus:outline-none"
                  />
                  {dueDate && <TimeChips value={dueTime} onChange={setDueTime} />}
                </div>

                <span className="hidden h-3.5 w-px bg-border sm:inline-block" aria-hidden="true" />

                <div className="flex flex-wrap items-center gap-1">
                  <span className="mr-0.5 text-[11px] font-medium text-muted-foreground">Tags</span>
                  {noteTags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 rounded bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary"
                    >
                      #{t}
                      <button
                        type="button"
                        aria-label={`Remove tag ${t}`}
                        onClick={() => setNoteTags((prev) => prev.filter((x) => x !== t))}
                        className="text-primary/70 hover:text-destructive"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    placeholder="+tag"
                    aria-label="Add tag"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const clean = tagInput.trim().replace(/^#/, "");
                        if (clean && !noteTags.includes(clean)) {
                          setNoteTags((prev) => [...prev, clean]);
                        }
                        setTagInput("");
                      }
                    }}
                    className="h-7 w-20 rounded border border-input bg-card px-2 text-xs text-foreground focus:border-ring focus:outline-none"
                  />
                </div>

                <span className="ml-auto hidden text-[11px] text-muted-foreground xl:inline">
                  {text.includes("\n") ? "Ctrl/⌘+Enter to save" : "Shift+Enter for new line"}
                </span>
              </div>
            )}
          </section>

          {/* Editorial Filter, Search & View Strip */}
          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchRef}
                placeholder="Filter notes or #tags... (/)"
                aria-label="Search notes or tags"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 rounded-md bg-card pl-8 pr-8 text-xs"
              />
              {search.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-4 sm:justify-end">
              <span className="tabular-nums text-xs text-muted-foreground">
                {debouncedSearch ? `${filtered.length} of ${notes.length}` : `${notes.length} note${notes.length !== 1 ? "s" : ""}`}
              </span>

              <div
                role="group"
                aria-label="Notes layout view"
                className="flex items-center gap-3 text-xs font-medium"
              >
                {(
                  [
                    { key: "ledger", label: "Ledger", Icon: List },
                    { key: "grid", label: "Cards", Icon: LayoutGrid },
                    { key: "kanban", label: "Board", Icon: Columns3 },
                  ] as const
                ).map(({ key, label, Icon }) => {
                  const active = view === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setView(key)}
                      title={`${label} view`}
                      className={`inline-flex min-h-8 items-center gap-1.5 border-b-2 pb-0.5 transition-colors ${
                        active
                          ? "border-primary font-semibold text-foreground"
                          : "border-transparent text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Editorial Underlined Tag Bar */}
          {allTags.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 pb-1 text-xs">
              <button
                type="button"
                aria-pressed={selectedTag === null}
                onClick={() => setSelectedTag(null)}
                className={`border-b-2 pb-1 font-medium transition-colors ${
                  selectedTag === null
                    ? "border-primary font-semibold text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                All ({notes.length})
              </button>
              {visibleTags.map(([tag, count]) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedTag((prev) => (prev === tag ? null : tag))}
                    className={`tabular-nums inline-flex items-center gap-1 border-b-2 pb-1 font-medium transition-colors ${
                      active
                        ? "border-primary font-semibold text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span>#{tag}</span>
                    <span className="text-[11px] text-muted-foreground">{count}</span>
                  </button>
                );
              })}
              {hiddenTagCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAllTags((v) => !v)}
                  className="pb-1 text-[11px] font-medium text-muted-foreground underline decoration-border underline-offset-4 transition-colors hover:text-foreground"
                >
                  {showAllTags ? "Show fewer" : `+${hiddenTagCount} more`}
                </button>
              )}
            </div>
          )}

          {notes.length === 0 && !debouncedSearch ? (
            <div className="border-y border-dashed border-border py-16 text-center">
              <Inbox className="mx-auto mb-3 h-6 w-6 text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">Your ledger is open</p>
              <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
                Start typing above (or press <kbd className="rounded border border-border bg-secondary px-1 py-0.5 font-mono text-[10px]">n</kbd>), add #tags, and pair any note directly with the koi focus vessel on the right.
              </p>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="flex justify-center py-20">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              }
            >
              <NotesGrid
                notes={filtered}
                onDelete={deleteNote}
                onEdit={editNote}
                onTogglePin={togglePin}
                onToggleComplete={toggleComplete}
                onSelectTag={(t) => setSelectedTag((prev) => (prev === t ? null : t))}
                onFocusNote={handleFocusNote}
                activeFocusNoteId={focusedNoteId}
                onReorder={handleReorder}
                timeOnNote={timeOnNote}
                view={view}
              />
            </Suspense>
          )}
        </main>
      </div>

      {/* Right: Permanent Tinted Marginalia Focus Column (always-on Focus Strip on mobile) */}
      <aside
        aria-label="Focus margin"
        className="order-first flex flex-col justify-between bg-muted lg:order-none lg:sticky lg:top-0 lg:h-svh lg:overflow-y-auto lg:border-l lg:border-border lg:px-6 lg:py-6"
      >
        <PomodoroTimer
          notes={notes}
          focusedNoteId={focusedNoteId}
          onFocusedNoteChange={setFocusedNoteId}
        />

        {/* Desktop Marginalia Studio Summary: Upcoming Deadlines + Daily Rhythm + Sound */}
        <div className="mt-6 hidden flex-col gap-5 border-t border-border/80 pt-5 lg:flex">
          {/* Upcoming Deadlines */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Upcoming
              </span>
              <button
                type="button"
                onClick={() => setActivePanel("reminders")}
                className="text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                All alerts
              </button>
            </div>
            {marginDeadlines.length === 0 ? (
              <p className="text-xs text-muted-foreground">No deadlines scheduled.</p>
            ) : (
              <div className="space-y-2">
                {marginDeadlines.map(({ note, title }) => {
                  const cd = formatShortCountdown(note.dueDate!);
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => handleFocusNote(note.id)}
                      className="group flex w-full items-center justify-between gap-2 rounded py-1 text-left text-xs transition-colors hover:text-primary"
                    >
                      <span className="min-w-0 flex-1 truncate font-medium text-foreground group-hover:text-primary">
                        {title}
                      </span>
                      <span
                        className={`tabular-nums shrink-0 text-[11px] font-semibold ${
                          cd.label.startsWith("Overdue")
                            ? "text-destructive"
                            : cd.urgent
                              ? "text-primary"
                              : "text-muted-foreground"
                        }`}
                      >
                        {cd.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Daily Focus Rhythm & Sound Quick Access */}
          <div className="space-y-3 border-t border-border/80 pt-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">Today’s focus</span>
                <button
                  type="button"
                  onClick={() => setActivePanel("stats")}
                  className="tabular-nums text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  {todayStats.minutes} / {dailyGoal}m
                </button>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/15">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{ width: `${dailyPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActivePanel("sound")}
                className="inline-flex items-center gap-1.5 font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <Headphones className="h-3.5 w-3.5" />
                <span>Ambient sound</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePanel("stats")}
                className="inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <Timer className="h-3.5 w-3.5" />
                <span>Stats</span>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {user?.isAdmin && showUsers && <UsersModal open onClose={() => setShowUsers(false)} />}

      <AccountModal
        open={showAccount}
        user={user}
        onUserUpdated={updateUser}
        onTokenRefreshed={refreshToken}
        onClose={() => setShowAccount(false)}
      />

      <TrashModal
        open={showTrash}
        trash={trash}
        onRestore={restoreNote}
        onDelete={deleteNotePermanent}
        onClose={() => setShowTrash(false)}
      />

      <ConfirmModal
        open={showSignOut}
        title="Sign out of Flux?"
        description={
          isOffline
            ? "Your local notes and focus stats will stay saved on this device."
            : "Your notes remain safely synced to your account."
        }
        confirmLabel="Sign out"
        onConfirm={() => {
          setShowSignOut(false);
          signOut();
        }}
        onClose={() => setShowSignOut(false)}
      />
    </div>
  );
}

function AccountModal({
  open,
  user,
  onUserUpdated,
  onClose,
  onTokenRefreshed,
}: {
  open: boolean;
  user: { id: number; name: string; isAdmin?: boolean } | null;
  onUserUpdated: (patch: { name?: string; isAdmin?: boolean }) => void;
  onClose: () => void;
  onTokenRefreshed: (token: string) => void;
}) {
  const [username, setUsername] = useState(user?.name ?? "");
  const [passcodeForUser, setPasscodeForUser] = useState("");
  const [pwCurrent, setPwCurrent] = useState("");
  const [pwNew, setPwNew] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const flash = (kind: "ok" | "err", text: string) => setMsg({ kind, text });

  const saveUsername = async () => {
    const clean = username.trim();
    if (!clean) return flash("err", "Username cannot be empty");
    if (clean === user?.name) return flash("err", "Username is unchanged");
    if (!passcodeForUser) return flash("err", "Enter your current passcode");
    setBusy(true);
    setMsg(null);
    try {
      const res = await changeUsername(clean, passcodeForUser);
      onUserUpdated(res.user ?? { name: clean });
      setPasscodeForUser("");
      flash("ok", "Username updated");
    } catch (e) {
      flash("err", e instanceof Error ? e.message : "Failed to update username");
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async () => {
    if (pwNew.length < 4) return flash("err", "New passcode must be at least 4 characters");
    if (pwNew !== pwConfirm) return flash("err", "New passcodes do not match");
    if (!pwCurrent) return flash("err", "Enter your current passcode");
    setBusy(true);
    setMsg(null);
    try {
      const res = await changePassword(pwCurrent, pwNew);
      if (res?.token) onTokenRefreshed(res.token);
      setPwCurrent("");
      setPwNew("");
      setPwConfirm("");
      flash("ok", "Passcode updated");
    } catch (e) {
      flash("err", e instanceof Error ? e.message : "Failed to update passcode");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={(v) => !v && onClose()}
      align="top"
      contentClassName="max-w-md max-h-[85vh] overflow-y-auto"
    >
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <AppDialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
          <UserRound className="h-4 w-4 text-muted-foreground" />
          Account settings
        </AppDialogTitle>
        <AppDialogClose
          aria-label="Close account settings"
          className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </AppDialogClose>
      </div>

      <div className="space-y-6 px-5 py-5">
        {msg && (
          <div
            role="status"
            className={`rounded-md border px-3 py-2 text-xs ${
              msg.kind === "ok"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-destructive/40 bg-destructive/10 text-destructive"
            }`}
          >
            {msg.text}
          </div>
        )}

        <div className="space-y-2.5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <UserRound className="h-4 w-4 text-muted-foreground" />
            Change username
          </h3>
          <Input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="New username"
            aria-label="New username"
          />
          <Input
            type="password"
            value={passcodeForUser}
            onChange={(e) => setPasscodeForUser(e.target.value)}
            placeholder="Current passcode"
            aria-label="Current passcode for username change"
          />
          <div className="flex justify-end">
            <Button onClick={saveUsername} disabled={busy}>
              Save username
            </Button>
          </div>
        </div>

        <div className="h-px bg-border" />

        <div className="space-y-2.5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <KeyRound className="h-4 w-4 text-muted-foreground" />
            Change passcode
          </h3>
          <Input
            type="password"
            value={pwCurrent}
            onChange={(e) => setPwCurrent(e.target.value)}
            placeholder="Current passcode"
            aria-label="Current passcode"
          />
          <Input
            type="password"
            value={pwNew}
            onChange={(e) => setPwNew(e.target.value)}
            placeholder="New passcode (4+ chars)"
            aria-label="New passcode"
          />
          <Input
            type="password"
            value={pwConfirm}
            onChange={(e) => setPwConfirm(e.target.value)}
            placeholder="Confirm new passcode"
            aria-label="Confirm new passcode"
          />
          <div className="flex justify-end">
            <Button onClick={savePassword} disabled={busy}>
              Save passcode
            </Button>
          </div>
        </div>
      </div>
    </AppDialog>
  );
}

function TrashModal({
  open,
  trash,
  onRestore,
  onDelete,
  onClose,
}: {
  open: boolean;
  trash: readonly NoteItem[];
  onRestore: (id: number) => void;
  onDelete: (id: number) => void;
  onClose: () => void;
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  return (
    <AppDialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          setConfirmDeleteId(null);
          onClose();
        }
      }}
      align="top"
      contentClassName="max-w-xl"
    >
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <AppDialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
          <Inbox className="h-4 w-4 text-muted-foreground" />
          Trash
          <Badge variant="outline" className="tabular-nums ml-1">
            {trash.length}
          </Badge>
        </AppDialogTitle>
        <AppDialogClose
          aria-label="Close trash"
          className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </AppDialogClose>
      </div>
      <div className="max-h-[60vh] overflow-y-auto px-3 py-2">
        {trash.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Trash is empty.</p>
        ) : (
          trash.map((n) => {
            const confirming = confirmDeleteId === n.id;
            return (
              <div
                key={n.id}
                className="flex items-center gap-2.5 border-b border-border/50 px-2 py-3 last:border-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-foreground">{n.text || "(empty note)"}</p>
                  <p className="text-xs text-muted-foreground">
                    Deleted {n.deletedAt ? new Date(n.deletedAt).toLocaleString() : ""}
                  </p>
                </div>
                {confirming ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmDeleteId(null)}
                      className="h-8 px-2.5 text-xs"
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        onDelete(n.id);
                      }}
                      className="h-8 px-2.5 text-xs"
                    >
                      Delete forever
                    </Button>
                  </div>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onRestore(n.id)}
                      className="h-8 shrink-0"
                    >
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                      Restore
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setConfirmDeleteId(n.id)}
                      aria-label="Delete note permanently"
                      className="h-8 w-8 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      title="Delete forever"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </AppDialog>
  );
}

function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <AppDialog open={open} onOpenChange={(v) => !v && onClose()} contentClassName="max-w-md">
      <div className="border-b border-border px-5 py-4">
        <AppDialogTitle className="text-base font-semibold text-foreground">{title}</AppDialogTitle>
      </div>
      <div className="px-5 py-4">
        <AppDialogDescription className="text-sm text-muted-foreground">
          {description}
        </AppDialogDescription>
      </div>
      <div className="flex justify-end gap-2 border-t border-border px-5 py-3.5">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="destructive" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </AppDialog>
  );
}

function UsersModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [users, setUsers] = useState<Array<{ id: number; name: string; createdAt: string; isAdmin: boolean }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    async function load() {
      const token = localStorage.getItem("token");
      if (!token || token === "offline") {
        if (mounted) {
          setError("User management requires an online admin account.");
          setLoading(false);
        }
        return;
      }
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL || "http://localhost:3001"}/api/admin/users`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || "You do not have permission to view users.");
        }
        const data = await res.json();
        if (mounted) setUsers(data);
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : "Could not load users.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void load();
    return () => {
      mounted = false;
    };
  }, [open]);

  return (
    <AppDialog open={open} onOpenChange={(v) => !v && onClose()} align="top" contentClassName="max-w-4xl">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <div className="flex items-center gap-2.5">
          <AppIcon className="h-7 w-7" />
          <AppDialogTitle className="text-base font-semibold text-foreground">Users</AppDialogTitle>
        </div>
        <AppDialogClose
          aria-label="Close users panel"
          className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </AppDialogClose>
      </div>
      <div className="max-h-[70vh] overflow-auto p-5">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading users...</p>
        ) : error ? (
          <p role="alert" className="text-sm text-destructive">{error}</p>
        ) : (
          <div className="overflow-hidden rounded-md border border-border bg-background">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-border/60 last:border-b-0">
                    <td className="tabular-nums px-4 py-3">{u.id}</td>
                    <td className="px-4 py-3 font-medium">{u.name}</td>
                    <td className="px-4 py-3">
                      <Badge variant={u.isAdmin ? "default" : "secondary"} className="text-[11px]">
                        {u.isAdmin ? "Admin" : "User"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {new Date(u.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppDialog>
  );
}
