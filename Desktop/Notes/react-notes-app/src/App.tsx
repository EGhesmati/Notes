import { useState, useMemo, useCallback, lazy, Suspense, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
} from "lucide-react";
import { AppIcon } from "@/components/AppIcon";
import { useTheme } from "@/hooks/use-theme";
import { useDebounce } from "@/hooks/use-debounce";
import { useUserNotes } from "@/hooks/use-user-notes";
import { usePomodoroStats, timePerNoteMap } from "@/hooks/use-pomodoro-stats";
import { changePassword, changeUsername } from "@/lib/api";
import { AppLoadingScreen } from "@/components/AppLoadingScreen";
import { PomodoroTimer } from "@/components/PomodoroTimer";
import PomodoroStats from "@/components/PomodoroStats";
import { AmbientSoundPlayer } from "@/components/AmbientSoundPlayer";
import { TimeChips } from "@/components/TimeChips";
import { useAuth } from "@/lib/auth-context";
import { LoginPage } from "@/pages/LoginPage";
import { NOTE_COLORS, PRIORITY_BADGE } from "@/types";
import type { NoteItem, Priority } from "@/types";

const NotesGrid = lazy(() => import("@/components/NotesGrid"));

function toISO(date: string | undefined, time: string | undefined): string | undefined {
  if (!date) return undefined;
  const t = time || "23:59";
  return new Date(`${date}T${t}:00`).toISOString();
}

export default function App() {
  const { isLoggedIn, signOut } = useAuth();
  if (!isLoggedIn) {
    return <LoginPage />;
  }

  return <AppShell signOut={signOut} />;
}

function AppShell({ signOut }: { signOut: () => void }) {
  const { user, updateUser, refreshToken } = useAuth();
  const userId = user?.id ?? 0;
  const [text, setText] = useState("");
  const [priority, setPriority] = useState<Priority | undefined>();
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [noteTags, setNoteTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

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
  } = useUserNotes();

  // complete pomodoro dataset (local + server) → total focus time per note
  const { stats: pomoStats } = usePomodoroStats(userId);
  const timeOnNote = useMemo(() => timePerNoteMap(pomoStats), [pomoStats]);
  const [search, setSearch] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [showUsers, setShowUsers] = useState(false);
  const [showSignOut, setShowSignOut] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const { theme, toggle } = useTheme();

  type ViewMode = "grid" | "list" | "kanban";
  const [view, setView] = useState<ViewMode>(() => {
    try {
      const saved = localStorage.getItem("notes_view_mode");
      return saved === "list" || saved === "kanban" ? saved : "grid";
    } catch {
      return "grid";
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("notes_view_mode", view);
    } catch {
      // ignore
    }
  }, [view]);

  useEffect(() => {
    const id = setTimeout(() => setHydrated(true), 400);
    return () => clearTimeout(id);
  }, []);

  const debouncedSearch = useDebounce(search, 200);

  // Collect distinct tags across all notes with count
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

  const addNote = useCallback(() => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const color =
      NOTE_COLORS[Math.floor(Math.random() * NOTE_COLORS.length)].name;

    // extract any #hashtags directly in text
    const extracted = (trimmed.match(/#[a-zA-Z0-9_\u0600-\u06FF-]+/g) || []).map((t) =>
      t.slice(1).trim(),
    );
    const finalTags = Array.from(new Set([...noteTags, ...extracted]));

    addNoteApi({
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
      editNoteApi(id, {
        text: newText,
        priority: newPriority !== undefined ? newPriority || null : undefined,
        dueDate: newDueDate !== undefined ? toISO(newDueDate, newDueTime) || null : undefined,
        tags: newTags,
      });
    },
    [editNoteApi],
  );

  const deleteNote = useCallback(
    (id: number) => deleteNoteApi(id),
    [deleteNoteApi],
  );

  const togglePin = useCallback(
    (id: number) => {
      const note = notes.find((n) => n.id === id);
      if (note) {
        editNoteApi(id, { pinned: !note.pinned });
      }
    },
    [notes, editNoteApi],
  );

  const handleReorder = useCallback(
    (orderedIds: number[]) => {
      reorderNotesApi(orderedIds);
    },
    [reorderNotesApi],
  );

  const filtered = useMemo(() => {
    let list = notes;

    // tag filter
    if (selectedTag) {
      list = list.filter((n) => n.tags && n.tags.includes(selectedTag));
    }

    // search filter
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
      return 0; // stable: preserve custom drag order within groups
    });
  }, [notes, debouncedSearch, selectedTag]);

  if (!hydrated) return <AppLoadingScreen />;

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-50 border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="min-w-0 flex items-center gap-2.5">
            <AppIcon className="h-5 w-5 shrink-0" />
            <span className="text-sm font-semibold tracking-tight text-foreground">
              Notes
            </span>
            {user?.name && (
              <span className="hidden truncate rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground sm:inline-block">
                {user.name}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowTrash(true)}
              className="relative h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground"
              title="Trash"
            >
              <Trash2 className="h-4 w-4" />
              {trash.length > 0 && (
                <span className="tabular-nums absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-semibold leading-none text-white">
                  {trash.length}
                </span>
              )}
            </Button>
            <AmbientSoundPlayer />
            <PomodoroTimer />
            <PomodoroStats />
            <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
            {user?.isAdmin && (
              <Button variant="ghost" size="icon" onClick={() => setShowUsers(true)} className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground" title="Users">
                <Shield className="h-4 w-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowAccount(true)}
              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground"
              title="Account"
            >
              <UserRound className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowSignOut(true)}
              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggle}
              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground"
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-6">
        {/* Streamlined Note Composer */}
        <section aria-label="New note" className="mb-5 rounded-xl border border-border bg-card p-3 shadow-xs sm:p-3.5">
          <div className="flex items-center gap-2">
            <Input
              placeholder="Write a note... (use #tag to categorize)"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addNote()}
              className="h-9 flex-1 border-transparent bg-transparent px-1.5 text-sm shadow-none focus-visible:border-border focus-visible:bg-background/60 focus-visible:ring-0"
            />
            <Button onClick={addNote} disabled={!text.trim()} className="h-9 px-3.5">
              <Plus className="h-4 w-4" />
              Add note
            </Button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border/60 pt-2.5">
            <div className="flex items-center gap-1">
              <span className="mr-0.5 text-[11px] font-medium text-muted-foreground">Priority</span>
              {(["low", "medium", "high"] as Priority[]).map((p) => {
                const sel = priority === p;
                const b = PRIORITY_BADGE[p];
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority((prev) => (prev === p ? undefined : p))}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      sel
                        ? `${b.className} ring-1 ring-current/30`
                        : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>

            <span className="hidden h-3.5 w-px bg-border sm:inline-block" aria-hidden="true" />

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Due</span>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => { setDueDate(e.target.value); if (!e.target.value) setDueTime(""); }}
                className="h-7 w-32 rounded-md border border-border bg-background px-2 text-[11px] text-foreground focus:border-ring focus:outline-none"
              />
              {dueDate && <TimeChips value={dueTime} onChange={setDueTime} />}
            </div>

            <span className="hidden h-3.5 w-px bg-border sm:inline-block" aria-hidden="true" />

            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[11px] font-medium text-muted-foreground">Tags</span>
              {noteTags.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary"
                >
                  #{t}
                  <button
                    type="button"
                    onClick={() => setNoteTags((prev) => prev.filter((x) => x !== t))}
                    className="text-primary/70 hover:text-destructive"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
              <input
                type="text"
                placeholder="+tag"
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
                className="h-6 w-16 rounded-md border border-border bg-background px-1.5 text-[11px] text-foreground focus:border-ring focus:outline-none"
              />
            </div>

            {text.length > 0 && (
              <span className="tabular-nums ml-auto text-[11px] text-muted-foreground">
                {text.length} char{text.length !== 1 && "s"}
              </span>
            )}
          </div>
        </section>

        {/* Workspace Filter & View Bar */}
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search notes or #tags..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 border-border bg-card pl-9 text-sm"
            />
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <div className="tabular-nums flex items-center gap-2 text-xs text-muted-foreground">
              <span>
                {notes.length} note{notes.length !== 1 && "s"}
              </span>
              {debouncedSearch && (
                <Badge variant="outline" className="tabular-nums text-[11px]">
                  {filtered.length} match{filtered.length !== 1 && "es"}
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-0.5 rounded-lg border border-border bg-muted/60 p-0.5">
              {(
                [
                  { key: "grid", label: "Grid", Icon: LayoutGrid },
                  { key: "list", label: "List", Icon: List },
                  { key: "kanban", label: "Board", Icon: Columns3 },
                ] as const
              ).map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setView(key)}
                  title={`${label} view`}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    view === key
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Tag filter pills */}
        {allTags.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedTag(null)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                selectedTag === null
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              All
            </button>
            {allTags.map(([tag, count]) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag((prev) => (prev === tag ? null : tag))}
                className={`tabular-nums inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedTag === tag
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <span>#{tag}</span>
                <span className="opacity-65 text-[11px]">{count}</span>
              </button>
            ))}
          </div>
        )}

        {notes.length === 0 && !debouncedSearch ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
            <Inbox className="mb-3 h-7 w-7 text-muted-foreground/60" />
            <p className="text-sm font-medium text-foreground">No notes yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Type above and press Enter to capture your first note, or add #tags to organize.
            </p>
          </div>
        ) : (
          <Suspense fallback={<div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>}>
            <NotesGrid
              notes={filtered}
              onDelete={deleteNote}
              onEdit={editNote}
              onTogglePin={togglePin}
              onToggleComplete={toggleComplete}
              onSelectTag={(t) => setSelectedTag((prev) => (prev === t ? null : t))}
              onReorder={handleReorder}
              timeOnNote={timeOnNote}
              view={view}
            />
          </Suspense>
        )}
      </main>

      {showUsers && user?.isAdmin && <UsersModal onClose={() => setShowUsers(false)} />}
      {showAccount && (
        <AccountModal
          user={user}
          onUserUpdated={updateUser}
          onTokenRefreshed={refreshToken}
          onClose={() => setShowAccount(false)}
        />
      )}
      {showTrash && (
        <TrashModal
          trash={trash}
          onRestore={restoreNote}
          onDelete={deleteNotePermanent}
          onClose={() => setShowTrash(false)}
        />
      )}
      {showSignOut && (
        <ConfirmModal
          title="Sign out"
          description="Did you really want to sign out?"
          confirmLabel="Sign out"
          onConfirm={() => {
            setShowSignOut(false);
            signOut();
          }}
          onClose={() => setShowSignOut(false)}
        />
      )}

    </div>
  );
}

function AccountModal({
  user,
  onUserUpdated,
  onClose,
  onTokenRefreshed,
}: {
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
      // Keep the user signed in by swapping to the fresh token issued for the new version.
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
    <div className="fixed inset-0 z-50 bg-black/40" onClick={onClose}>
      <div
        className="mx-auto mt-16 w-[min(100%-2rem,30rem)] max-h-[85vh] overflow-y-auto rounded-xl border border-border bg-card shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <UserRound className="h-5 w-5 text-muted-foreground" />
            Account
          </h2>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-7 w-7 text-muted-foreground">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-6 px-5 py-5">
          {msg && (
            <div
              className={`rounded-lg border px-3 py-2 text-sm ${
                msg.kind === "ok"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "border-destructive/40 bg-destructive/10 text-destructive"
              }`}
            >
              {msg.text}
            </div>
          )}

          {/* Change username */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <UserRound className="h-4 w-4 text-muted-foreground" />
              Change username
            </h3>
            <Input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="New username"
              className="border-border bg-background/70"
            />
            <Input
              type="password"
              value={passcodeForUser}
              onChange={(e) => setPasscodeForUser(e.target.value)}
              placeholder="Current passcode"
              className="border-border bg-background/70"
            />
            <div className="flex justify-end">
              <Button onClick={saveUsername} disabled={busy} className="bg-foreground text-primary-foreground hover:bg-foreground/90">
                Save username
              </Button>
            </div>
          </div>

          <div className="h-px bg-border" />

          {/* Change password */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <KeyRound className="h-4 w-4 text-muted-foreground" />
              Change passcode
            </h3>
            <Input
              type="password"
              value={pwCurrent}
              onChange={(e) => setPwCurrent(e.target.value)}
              placeholder="Current passcode"
              className="border-border bg-background/70"
            />
            <Input
              type="password"
              value={pwNew}
              onChange={(e) => setPwNew(e.target.value)}
              placeholder="New passcode (4+ chars)"
              className="border-border bg-background/70"
            />
            <Input
              type="password"
              value={pwConfirm}
              onChange={(e) => setPwConfirm(e.target.value)}
              placeholder="Confirm new passcode"
              className="border-border bg-background/70"
            />
            <div className="flex justify-end">
              <Button onClick={savePassword} disabled={busy} className="bg-foreground text-primary-foreground hover:bg-foreground/90">
                Save passcode
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TrashModal({
  trash,
  onRestore,
  onDelete,
  onClose,
}: {
  trash: readonly NoteItem[];
  onRestore: (id: number) => void;
  onDelete: (id: number) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40" onClick={onClose}>
      <div
        className="mx-auto mt-20 w-[min(100%-2rem,36rem)] rounded-xl border border-border bg-card shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Inbox className="h-5 w-5 text-muted-foreground" />
            Trash
            <Badge variant="outline" className="ml-1">{trash.length}</Badge>
          </h2>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-7 w-7 text-muted-foreground">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto px-3 py-2">
          {trash.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Trash is empty.</p>
          ) : (
            trash.map((n) => (
              <div key={n.id} className="flex items-center gap-3 border-b border-border/50 px-2 py-3 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-muted-foreground">{n.text || "(empty note)"}</p>
                  <p className="text-[11px] text-muted-foreground/60">
                    Deleted {n.deletedAt ? new Date(n.deletedAt).toLocaleString() : ""}
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => onRestore(n.id)} className="shrink-0">
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Restore
                </Button>
                <Button variant="ghost" size="icon" onClick={() => onDelete(n.id)} className="h-7 w-7 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" title="Delete forever">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function ConfirmModal({
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40">
      <div className="mx-auto mt-20 w-[min(100%-2rem,28rem)] rounded-xl border border-border bg-card shadow-lg">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
        </div>
        <div className="px-5 py-4">
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-5 py-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}

function UsersModal({ onClose }: { onClose: () => void }) {
  const [users, setUsers] = useState<Array<{ id: number; name: string; createdAt: string; isAdmin: boolean }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      const token = localStorage.getItem("token");
      if (!token) return;
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL || "http://localhost:3001"}/api/admin/users`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || "forbidden");
        }
        const data = await res.json();
        if (mounted) setUsers(data);
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : "forbidden");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-black/40">
      <div className="mx-auto mt-6 w-[min(100%-1rem,56rem)] rounded-xl border border-border bg-card shadow-lg sm:mt-10">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-3">
            <AppIcon className="h-8 w-8" />
            <h2 className="text-lg font-semibold">Users</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-8 w-8">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="max-h-[70vh] overflow-auto p-5">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading users...</p>
          ) : error ? (
            <p className="text-sm text-rose-500">{error}</p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-background">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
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
                      <td className="px-4 py-3">{u.id}</td>
                      <td className="px-4 py-3 font-medium">{u.name}</td>
                      <td className="px-4 py-3">
                        <Badge variant={u.isAdmin ? "default" : "secondary"} className="text-[10px]">
                          {u.isAdmin ? "Admin" : "User"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{new Date(u.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
