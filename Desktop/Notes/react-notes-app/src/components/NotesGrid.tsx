import { memo, useState, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AutoTextarea } from "@/components/ui/textarea";
import { Trash2, Pencil, Check, X, Calendar, Pin, Timer, GripVertical, Plus } from "lucide-react";
import { PRIORITY_BADGE, noteColor } from "@/types";
import type { NotesState, Priority } from "@/types";
import { formatDuration } from "@/hooks/use-pomodoro-stats";
import { TimeChips } from "@/components/TimeChips";
import { renderMarkdown } from "@/lib/markdown";

interface NotesGridProps {
  readonly notes: NotesState;
  readonly onDelete: (id: number) => void;
  readonly onEdit: (
    id: number,
    text: string,
    priority?: Priority,
    dueDate?: string,
    dueTime?: string,
    tags?: string[],
  ) => void;
  readonly onTogglePin: (id: number) => void;
  readonly onToggleComplete: (id: number) => void;
  readonly onSelectTag?: (tag: string) => void;
  readonly onFocusNote?: (id: number) => void;
  readonly activeFocusNoteId?: number | null;
  readonly onReorder: (orderedIds: number[]) => void;
  /** total focus seconds worked per note id */
  readonly timeOnNote: Map<number, number>;
  readonly view: "grid" | "list" | "kanban";
}

type CardVariant = "grid" | "list" | "kanban";

const PRIORITY_OPTIONS: Priority[] = ["low", "medium", "high"];

const KANBAN_COLUMNS: {
  key: Priority | null;
  label: string;
  dot: string;
}[] = [
  { key: "high", label: "High", dot: "bg-rose-500" },
  { key: "medium", label: "Medium", dot: "bg-amber-500" },
  { key: "low", label: "Low", dot: "bg-sky-500" },
  { key: null, label: "Unprioritized", dot: "bg-muted-foreground" },
];

function formatDue(iso?: string) {
  if (!iso) return null;
  const d = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((dueDay.getTime() - today.getTime()) / 86400000);

  const pad = (n: number) => String(n).padStart(2, "0");
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const date = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });

  let badge: { label: string; color: string } | null = null;
  if (diffDays < 0) {
    badge = { label: `Overdue ${Math.abs(diffDays)}d`, color: "bg-rose-100 text-rose-700 dark:bg-rose-900/45 dark:text-rose-200" };
  } else if (diffDays === 0) {
    badge = { label: "Today", color: "bg-amber-100 text-amber-800 dark:bg-amber-900/45 dark:text-amber-200" };
  } else if (diffDays === 1) {
    badge = { label: "Tomorrow", color: "bg-amber-100 text-amber-800 dark:bg-amber-900/45 dark:text-amber-200" };
  } else if (diffDays <= 3) {
    badge = { label: `In ${diffDays}d`, color: "bg-sky-100 text-sky-800 dark:bg-sky-900/45 dark:text-sky-200" };
  }

  return { dateLabel: `${date} ${time}`, badge };
}

function fromISO(iso?: string) {
  if (!iso) return { date: "", time: "" };
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

const NotesGrid = memo(function NotesGrid({
  notes,
  onDelete,
  onEdit,
  onTogglePin,
  onToggleComplete,
  onSelectTag,
  onFocusNote,
  activeFocusNoteId,
  onReorder,
  timeOnNote,
  view,
}: NotesGridProps) {
  const [dragId, setDragId] = useState<number | null>(null);
  const [overId, setOverId] = useState<number | null>(null);
  const [dragEnabled, setDragEnabled] = useState(false);

  const handleDragStart = useCallback((e: React.DragEvent, id: number) => {
    setDragId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(id));
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, id: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setOverId(id);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent, targetId: number) => {
      e.preventDefault();
      const sourceIdRaw = e.dataTransfer.getData("text/plain") || String(dragId);
      const sourceId = Number(sourceIdRaw);
      if (!Number.isFinite(sourceId) || sourceId === targetId || dragId === null) {
        setDragId(null);
        setOverId(null);
        setDragEnabled(false);
        return;
      }
      const ids = notes.map((n) => n.id);
      const fromIdx = ids.indexOf(sourceId);
      const toIdx = ids.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) {
        setDragId(null);
        setOverId(null);
        setDragEnabled(false);
        return;
      }
      const next = [...ids];
      next.splice(fromIdx, 1);
      next.splice(toIdx, 0, sourceId);
      onReorder(next);
      setDragId(null);
      setOverId(null);
      setDragEnabled(false);
    },
    [notes, onReorder, dragId],
  );

  const clearDrag = useCallback(() => {
    setDragId(null);
    setOverId(null);
    setDragEnabled(false);
  }, []);

  const renderCard = useCallback(
    (item: NotesState[number], variant: CardVariant) => (
      <NoteCard
        key={item.id}
        item={item}
        variant={variant}
        onDelete={onDelete}
        onEdit={onEdit}
        onTogglePin={onTogglePin}
        onToggleComplete={onToggleComplete}
        onSelectTag={onSelectTag}
        onFocusNote={onFocusNote}
        isFocusedNote={activeFocusNoteId === item.id}
        timeOnNote={timeOnNote}
        dragEnabled={dragEnabled}
        isDragging={dragId === item.id}
        isOver={overId === item.id && dragId !== item.id}
        onDragEnabledChange={setDragEnabled}
        onDragStartItem={handleDragStart}
        onDragOverItem={handleDragOver}
        onDropItem={handleDrop}
        onDragEndItem={clearDrag}
      />
    ),
    [
      onDelete,
      onEdit,
      onTogglePin,
      onToggleComplete,
      onSelectTag,
      onFocusNote,
      activeFocusNoteId,
      timeOnNote,
      dragEnabled,
      dragId,
      overId,
      handleDragStart,
      handleDragOver,
      handleDrop,
      clearDrag,
    ],
  );

  if (notes.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
        <p className="text-sm font-medium text-foreground">No matching notes</p>
        <p className="mt-1 text-xs text-muted-foreground">Try clearing your search or tag filter.</p>
      </div>
    );
  }

  if (view === "list") {
    return (
      <div className="flex flex-col gap-3">
        {notes.map((item) => renderCard(item, "list"))}
      </div>
    );
  }

  if (view === "kanban") {
    return (
      <div className="-mx-2 flex gap-4 overflow-x-auto px-2 pb-2">
        {KANBAN_COLUMNS.map((col) => {
          const colNotes = notes.filter((n) => (col.key === null ? !n.priority : n.priority === col.key));
          return (
            <div
              key={col.label}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
              }}
              onDrop={(e) => {
                e.preventDefault();
                const sourceIdRaw = e.dataTransfer.getData("text/plain") || String(dragId);
                const sourceId = Number(sourceIdRaw);
                if (Number.isFinite(sourceId)) {
                  const targetNote = notes.find((n) => n.id === sourceId);
                  if (targetNote && targetNote.priority !== (col.key || undefined)) {
                    const parsedDates = fromISO(targetNote.dueDate);
                    onEdit(
                      targetNote.id,
                      targetNote.text,
                      (col.key as Priority) || undefined,
                      parsedDates.date,
                      parsedDates.time,
                      targetNote.tags,
                    );
                  }
                }
                clearDrag();
              }}
              className="flex min-w-[17.5rem] max-w-[18rem] flex-1 flex-col rounded-xl border border-border bg-muted/50 p-3 transition-colors hover:border-foreground/15"
            >
              <div className="mb-2.5 flex items-center justify-between border-b border-border/60 px-1 pb-2">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${col.dot}`} aria-hidden="true" />
                  <span className="text-xs font-semibold text-foreground">{col.label}</span>
                </div>
                <span className="tabular-nums rounded-md bg-card px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {colNotes.length}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-3">
                {colNotes.length === 0 ? (
                  <div className="flex min-h-24 flex-1 items-center justify-center rounded-xl border border-dashed border-border/70 px-3 py-6 text-center text-xs text-muted-foreground">
                    Drop notes here
                  </div>
                ) : (
                  colNotes.map((item) => renderCard(item, "kanban"))
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {notes.map((item) => renderCard(item, "grid"))}
    </div>
  );
});

const NoteCard = memo(function NoteCard({
  item,
  onDelete,
  onEdit,
  onTogglePin,
  onToggleComplete,
  onSelectTag,
  onFocusNote,
  isFocusedNote,
  timeOnNote,
  variant,
  dragEnabled,
  isDragging,
  isOver,
  onDragEnabledChange,
  onDragStartItem,
  onDragOverItem,
  onDropItem,
  onDragEndItem,
}: {
  readonly item: NotesState[number];
  readonly variant: CardVariant;
  readonly onDelete: (id: number) => void;
  readonly onEdit: (
    id: number,
    text: string,
    priority?: Priority,
    dueDate?: string,
    dueTime?: string,
    tags?: string[],
  ) => void;
  readonly onTogglePin: (id: number) => void;
  readonly onToggleComplete: (id: number) => void;
  readonly onSelectTag?: (tag: string) => void;
  readonly onFocusNote?: (id: number) => void;
  readonly isFocusedNote?: boolean;
  readonly timeOnNote: Map<number, number>;
  readonly dragEnabled: boolean;
  readonly isDragging: boolean;
  readonly isOver: boolean;
  readonly onDragEnabledChange: (v: boolean) => void;
  readonly onDragStartItem: (e: React.DragEvent, id: number) => void;
  readonly onDragOverItem: (e: React.DragEvent, id: number) => void;
  readonly onDropItem: (e: React.DragEvent, id: number) => void;
  readonly onDragEndItem: () => void;
}) {
  const defaultDates = fromISO(item.dueDate);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(item.text);
  const [editPriority, setEditPriority] = useState<Priority | undefined>(item.priority);
  const [editDueDate, setEditDueDate] = useState(defaultDates.date);
  const [editDueTime, setEditDueTime] = useState(defaultDates.time);
  const [editTags, setEditTags] = useState<string[]>(item.tags || []);
  const [newTagInput, setNewTagInput] = useState("");

  const startEdit = useCallback(() => {
    setEditText(item.text);
    setEditPriority(item.priority);
    const d = fromISO(item.dueDate);
    setEditDueDate(d.date);
    setEditDueTime(d.time);
    setEditTags(item.tags || []);
    setNewTagInput("");
    setEditing(true);
  }, [item.text, item.priority, item.dueDate, item.tags]);

  const cancelEdit = useCallback(() => setEditing(false), []);

  const handleAddTag = useCallback(() => {
    const clean = newTagInput.trim().replace(/^#/, "");
    if (clean && !editTags.includes(clean)) {
      setEditTags((prev) => [...prev, clean]);
    }
    setNewTagInput("");
  }, [newTagInput, editTags]);

  const handleRemoveTag = useCallback((t: string) => {
    setEditTags((prev) => prev.filter((tag) => tag !== t));
  }, []);

  const saveEdit = useCallback(() => {
    const trimmed = editText.trim();
    if (!trimmed) return;
    onEdit(item.id, trimmed, editPriority, editDueDate, editDueTime, editTags);
    setEditing(false);
  }, [editText, editPriority, editDueDate, editDueTime, editTags, item.id, onEdit]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        saveEdit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        cancelEdit();
      }
    },
    [saveEdit, cancelEdit],
  );

  const badge = item.priority ? PRIORITY_BADGE[item.priority] : null;
  const due = formatDue(item.dueDate);
  const focusedSeconds = timeOnNote.get(item.id);
  const focusedLabel = focusedSeconds ? formatDuration(focusedSeconds) : null;
  const c = noteColor(item.color);
  const created = new Date(item.createdAt);
  const compact = variant === "kanban";

  return (
    <Card
      draggable={dragEnabled}
      onDragStart={(e) => onDragStartItem(e, item.id)}
      onDragOver={(e) => onDragOverItem(e, item.id)}
      onDrop={(e) => onDropItem(e, item.id)}
      onDragEnd={onDragEndItem}
      onDragLeave={() => {}}
      className={`group relative flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition-colors duration-150 ${
        isFocusedNote ? "border-primary/60 ring-1 ring-primary/30" : "border-border hover:border-foreground/20"
      } ${isDragging ? "scale-[0.98] opacity-40" : ""} ${isOver ? "ring-2 ring-primary/40" : ""} ${
        dragEnabled ? "cursor-grab active:cursor-grabbing" : ""
      } ${item.completed ? "bg-muted/40 opacity-85" : ""}`}
    >
      <CardContent className="flex flex-1 flex-col p-0">
        {editing ? (
          <div className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-2">
              <span className="text-xs font-medium text-muted-foreground">Editing note</span>
              <span className="text-[11px] text-muted-foreground">Ctrl/⌘+Enter to save</span>
            </div>
            <AutoTextarea
              minRows={3}
              maxHeight={260}
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              onKeyDown={handleKeyDown}
              autoFocus
              aria-label="Edit note content"
              className="text-sm"
            />
            <p className="text-[11px] text-muted-foreground">
              Markdown: <span className="font-mono">**bold**</span>, <span className="font-mono">`code`</span>,{" "}
              <span className="font-mono">## heading</span>, <span className="font-mono">- list</span>
            </p>

            {/* Tags edit */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Tags</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {editTags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2 py-0.5 text-[11px] font-medium text-primary"
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(t)}
                      aria-label={`Remove tag ${t}`}
                      className="text-primary/70 transition-colors hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    placeholder="Add tag..."
                    aria-label="Add tag"
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    className="h-7 w-24 rounded-md border border-input bg-background/70 px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring dark:bg-muted/70"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleAddTag}
                    aria-label="Add tag"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {PRIORITY_OPTIONS.map((p) => {
                const sel = editPriority === p;
                const b = PRIORITY_BADGE[p];
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setEditPriority((prev) => (prev === p ? undefined : p))}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-all ${
                      sel
                        ? `${b.className} ring-2 ring-offset-1 ring-offset-card`
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {b.label}
                  </button>
                );
              })}
              <span className="ml-1 text-[11px] text-muted-foreground">Due</span>
              <input
                type="date"
                aria-label="Due date"
                value={editDueDate}
                onChange={(e) => setEditDueDate(e.target.value)}
                className="h-7 w-32 rounded-md border border-input bg-background/70 px-2 text-[11px] text-foreground focus:outline-none focus:ring-2 focus:ring-ring dark:bg-muted/70"
              />
              <TimeChips value={editDueTime} onChange={setEditDueTime} />
            </div>
            <div className="flex justify-end gap-1.5 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={cancelEdit}
                aria-label="Cancel edit"
                className="h-8 gap-1 px-2.5 text-xs"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={saveEdit}
                disabled={!editText.trim()}
                aria-label="Save note"
                className="h-8 gap-1 px-3 text-xs"
              >
                <Check className="h-3.5 w-3.5" />
                Save
              </Button>
            </div>
          </div>
        ) : (
          <>
            {/* Card header meta — clean inline layout without raw IDs or pin overlap */}
            <div className="flex items-center justify-between gap-2 border-b border-border/50 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Drag to reorder note"
                  className="flex h-7 w-5 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground/60 transition-opacity hover:text-foreground active:cursor-grabbing md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                  title="Drag to reorder"
                  onPointerDown={() => onDragEnabledChange(true)}
                >
                  <GripVertical className="h-3.5 w-3.5" />
                </button>

                {/* Completion checkbox with generous touch area */}
                <button
                  type="button"
                  aria-label={item.completed ? "Mark note incomplete" : "Mark note complete"}
                  aria-pressed={!!item.completed}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleComplete(item.id);
                  }}
                  className="flex h-7 w-7 -ml-1 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-emerald-500/10"
                  title={item.completed ? "Uncheck note" : "Check off note"}
                >
                  <span
                    className={`flex h-4.5 w-4.5 items-center justify-center rounded-full border transition-colors ${
                      item.completed
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-input bg-background text-transparent hover:border-emerald-500/80"
                    }`}
                  >
                    <Check className={`h-2.5 w-2.5 stroke-[3] ${item.completed ? "opacity-100" : "opacity-0"}`} />
                  </span>
                </button>

                <span className={`h-2 w-2 shrink-0 rounded-full ${c.dot}`} aria-hidden="true" />

                {badge && (
                  <span className={`inline-block shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${badge.className}`}>
                    {badge.label}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {due?.badge && (
                  <span className={`inline-block whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${due.badge.color}`}>
                    {due.badge.label}
                  </span>
                )}
                {item.pinned && (
                  <span className="inline-flex items-center text-primary" title="Pinned" aria-label="Pinned">
                    <Pin className="h-3.5 w-3.5 rotate-45 fill-current" />
                  </span>
                )}
              </div>
            </div>

            {/* Note body (markdown) */}
            <div className={`flex flex-1 flex-col ${compact ? "px-3.5 pt-2 pb-3" : "px-4 pt-2.5 pb-4"}`}>
              <div
                className={`${compact ? "text-[13px]" : "text-sm"} leading-relaxed transition-all ${
                  item.completed
                    ? "line-through text-muted-foreground decoration-muted-foreground/50"
                    : "text-foreground"
                }`}
              >
                {renderMarkdown(item.text)}
              </div>

              {/* Tags pill row */}
              {item.tags && item.tags.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1">
                  {item.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTag?.(tag);
                      }}
                      className="inline-flex items-center gap-0.5 rounded-full bg-muted/80 px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-primary/15 hover:text-primary"
                      title={`Filter by #${tag}`}
                    >
                      <span className="opacity-60">#</span>
                      <span>{tag}</span>
                    </button>
                  ))}
                </div>
              )}

              {(due?.dateLabel || focusedLabel) && (
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {due?.dateLabel && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Calendar className="h-3 w-3" />
                      {due.dateLabel}
                    </span>
                  )}
                  {focusedLabel && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
                      <Timer className="h-3 w-3" />
                      {focusedLabel}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Footer meta row */}
            <div className={`flex items-center justify-between border-t border-border/60 ${compact ? "px-3 py-1.5" : "px-4 py-1.5"}`}>
              {!compact && (
                <span className="text-[11px] text-muted-foreground">
                  {created.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                </span>
              )}
              <div
                className={`ml-auto flex items-center gap-0.5 ${
                  compact
                    ? ""
                    : "opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                }`}
              >
                {onFocusNote && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onFocusNote(item.id)}
                    aria-label="Focus on this note"
                    className={`h-9 w-9 sm:h-7 sm:w-7 ${
                      isFocusedNote ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-primary"
                    }`}
                    title="Focus on this note"
                  >
                    <Timer className="h-3.5 w-3.5" />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onTogglePin(item.id)}
                  aria-label={item.pinned ? "Unpin note" : "Pin note"}
                  className={`h-9 w-9 sm:h-7 sm:w-7 ${item.pinned ? "text-primary" : "text-muted-foreground"} hover:text-foreground`}
                  title={item.pinned ? "Unpin" : "Pin"}
                >
                  <Pin className={`h-3.5 w-3.5 rotate-45 ${item.pinned ? "fill-current" : ""}`} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={startEdit}
                  aria-label="Edit note"
                  className="h-9 w-9 sm:h-7 sm:w-7 text-muted-foreground hover:text-foreground"
                  title="Edit"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onDelete(item.id)}
                  aria-label="Delete note"
                  className="h-9 w-9 sm:h-7 sm:w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  title="Delete"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
});

export default NotesGrid;
