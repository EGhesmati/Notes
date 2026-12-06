import { memo, useState, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AutoTextarea } from "@/components/ui/textarea";
import { Trash2, Pencil, Check, X, Calendar, Pin, Timer, GripVertical, Plus } from "lucide-react";
import { PRIORITY_BADGE, PRIORITY_SWATCH, tagSwatchClass } from "@/types";
import type { NotesState, Priority } from "@/types";
import { formatDuration } from "@/hooks/use-pomodoro-stats";
import { TimeChips } from "@/components/TimeChips";
import { renderMarkdown } from "@/lib/markdown";

export type NotesViewMode = "ledger" | "grid" | "kanban";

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
  readonly timeOnNote: Map<number, number>;
  readonly view: NotesViewMode;
}

const PRIORITY_OPTIONS: Priority[] = ["low", "medium", "high"];

const KANBAN_COLUMNS: {
  key: Priority | null;
  label: string;
  inkClass: string;
}[] = [
  { key: "high", label: "High", inkClass: "text-[#b53e37] dark:text-[#e07b72]" },
  { key: "medium", label: "Medium", inkClass: "text-[#825915] dark:text-[#ebcb8b]" },
  { key: "low", label: "Low", inkClass: "text-[#2f6f8f] dark:text-[#88c0d0]" },
  { key: null, label: "Unprioritized", inkClass: "text-muted-foreground" },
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

  const diffMs = d.getTime() - now.getTime();
  let badge: { label: string; urgent: boolean; color: string } | null = null;
  if (diffMs < 0) {
    const absMin = Math.max(1, Math.round(Math.abs(diffMs) / 60000));
    const absHours = Math.floor(absMin / 60);
    const absDays = Math.floor(absHours / 24);
    badge = {
      label: absDays >= 1 ? `Overdue ${absDays}d` : absHours >= 1 ? `Overdue ${absHours}h` : `Overdue ${absMin}m`,
      urgent: true,
      color: "text-[#b53e37] dark:text-[#e07b72]",
    };
  } else if (diffDays === 0) {
    badge = {
      label: `Today ${time}`,
      urgent: true,
      color: "text-[#2f6f8f] dark:text-[#88c0d0]",
    };
  } else if (diffDays === 1) {
    badge = {
      label: `Tomorrow ${time}`,
      urgent: false,
      color: "text-[#825915] dark:text-[#ebcb8b]",
    };
  } else if (diffDays <= 3) {
    badge = {
      label: `In ${diffDays}d`,
      urgent: false,
      color: "text-[#2f6f8f] dark:text-[#88c0d0]",
    };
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

  const renderEntry = useCallback(
    (item: NotesState[number], variant: NotesViewMode) => (
      <NoteEntry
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
      <div className="border-y border-dashed border-border py-14 text-center">
        <p className="text-sm font-medium text-foreground">No matching notes</p>
        <p className="mt-1 text-xs text-muted-foreground">Try clearing your search or tag filter.</p>
      </div>
    );
  }

  if (view === "ledger") {
    return (
      <div className="divide-y divide-border border-t border-border">
        {notes.map((item) => renderEntry(item, "ledger"))}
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
              className="flex min-w-[16.5rem] max-w-[17.5rem] flex-1 flex-col rounded-xl border border-border bg-secondary/50 p-3 transition-colors hover:border-foreground/20"
            >
              <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
                <span className={`text-[11px] font-semibold uppercase tracking-[0.1em] ${col.inkClass}`}>
                  {col.label}
                </span>
                <span className="tabular-nums text-[11px] font-medium text-muted-foreground">
                  {colNotes.length}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2.5">
                {colNotes.length === 0 ? (
                  <div className="flex min-h-24 flex-1 items-center justify-center rounded-md border border-dashed border-border/80 px-3 py-6 text-center text-xs text-muted-foreground">
                    Drop notes here
                  </div>
                ) : (
                  colNotes.map((item) => renderEntry(item, "kanban"))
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
      {notes.map((item) => renderEntry(item, "grid"))}
    </div>
  );
});

const NoteEntry = memo(function NoteEntry({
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
  readonly variant: NotesViewMode;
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
  const created = new Date(item.createdAt);
  const compact = variant === "kanban";

  const editorBlock = (
    <div className="flex flex-col gap-3 py-3">
      <div className="flex items-center justify-between border-b border-border/60 pb-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Editing entry
        </span>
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

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] font-medium text-muted-foreground">Tags</span>
        {editTags.map((t) => (
          <span
            key={t}
            className="inline-flex items-center gap-1 rounded bg-primary/12 px-2 py-0.5 text-[11px] font-medium text-primary"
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
            placeholder="+tag"
            aria-label="Add tag"
            value={newTagInput}
            onChange={(e) => setNewTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddTag();
              }
            }}
            className="h-7 w-20 rounded border border-input bg-card px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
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

      <div className="flex flex-wrap items-center gap-1.5">
        {PRIORITY_OPTIONS.map((p) => {
          const sel = editPriority === p;
          const b = PRIORITY_BADGE[p];
          return (
            <button
              key={p}
              type="button"
              onClick={() => setEditPriority((prev) => (prev === p ? undefined : p))}
              className={`rounded px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] transition-colors ${
                sel
                  ? `${b.className} ring-1 ring-current/35`
                  : "bg-secondary text-muted-foreground hover:text-foreground"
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
          className="h-7 w-32 rounded border border-input bg-card px-2 text-[11px] text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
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
          className="h-8 gap-1 bg-foreground px-3 text-xs text-background hover:bg-foreground/90"
        >
          <Check className="h-3.5 w-3.5" />
          Save
        </Button>
      </div>
    </div>
  );

  // ─── Signature Matte Catalog Studio Index Row ────────────────────────────────
  if (variant === "ledger") {
    const rowTags = item.tags ?? [];
    return (
      <article
        draggable={dragEnabled}
        onDragStart={(e) => onDragStartItem(e, item.id)}
        onDragOver={(e) => onDragOverItem(e, item.id)}
        onDrop={(e) => onDropItem(e, item.id)}
        onDragEnd={onDragEndItem}
        className={`group relative transition-colors duration-150 ${
          isFocusedNote
            ? "bg-primary/[0.07] px-3 -mx-3 rounded-[4px]"
            : "hover:bg-secondary/50 px-2 -mx-2 rounded-[4px]"
        } ${isDragging ? "opacity-40" : ""} ${isOver ? "ring-2 ring-primary/40" : ""} ${
          item.completed ? "opacity-70" : ""
        }`}
      >
        {editing ? (
          <div className="px-1">{editorBlock}</div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 py-4 sm:grid-cols-[78px_1fr_114px_84px] sm:items-center sm:gap-4">
            {/* Col 1: Check + Saville Vertical Color-Block Index Strip */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Drag to reorder note"
                className="hidden h-6 w-3.5 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground transition-opacity hover:text-foreground active:cursor-grabbing sm:flex md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                title="Drag to reorder"
                onPointerDown={() => onDragEnabledChange(true)}
              >
                <GripVertical className="h-3.5 w-3.5" />
              </button>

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
                  className={`flex h-4 w-4 items-center justify-center rounded-full border transition-colors ${
                    item.completed
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-input bg-card text-transparent hover:border-foreground/50"
                  }`}
                >
                  <Check className={`h-2.5 w-2.5 stroke-[3] ${item.completed ? "opacity-100" : "opacity-0"}`} />
                </span>
              </button>

              <div className="flex items-center gap-[3px]" aria-hidden="true">
                <span
                  title={badge ? `${badge.label} priority` : "Standard entry"}
                  className={`h-[18px] w-[8px] rounded-[1px] ${PRIORITY_SWATCH[item.priority ?? "none"]}`}
                />
                {rowTags.slice(0, 2).map((tag) => (
                  <span
                    key={tag}
                    title={`#${tag}`}
                    className={`h-[18px] w-[8px] rounded-[1px] ${tagSwatchClass(tag)}`}
                  />
                ))}
              </div>

              {item.pinned && (
                <span className="ml-auto text-primary sm:ml-0.5" title="Pinned" aria-label="Pinned">
                  <Pin className="h-3 w-3 rotate-45 fill-current" />
                </span>
              )}
            </div>

            {/* Col 2: Prose + Self-Documenting Catalog Meta */}
            <div className="min-w-0 max-w-[65ch]">
              <div
                className={`text-[14.5px] leading-relaxed ${
                  item.completed
                    ? "line-through text-muted-foreground decoration-muted-foreground/50"
                    : "text-foreground"
                }`}
              >
                {renderMarkdown(item.text)}
              </div>

              {(badge || rowTags.length > 0) && (
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium">
                  {badge && (
                    <span className={`text-[10px] font-semibold uppercase tracking-[0.1em] ${badge.inkClass}`}>
                      {badge.label}
                    </span>
                  )}
                  {rowTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTag?.(tag);
                      }}
                      className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-primary"
                      title={`Filter by #${tag}`}
                    >
                      <span
                        className={`inline-block h-1.5 w-1.5 rounded-[1px] ${tagSwatchClass(tag)}`}
                        aria-hidden="true"
                      />
                      <span>#{tag}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Col 3: Dedicated Tabular Uppercase Due Column */}
            <div className="tabular-nums flex items-center justify-between gap-2 sm:flex-col sm:items-end sm:gap-0.5">
              {due?.badge ? (
                <span className={`text-[11px] font-semibold uppercase tracking-[0.04em] ${due.badge.color}`}>
                  {due.badge.label}
                </span>
              ) : due?.dateLabel ? (
                <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted-foreground">
                  {due.dateLabel}
                </span>
              ) : (
                <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted-foreground">
                  {created.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                </span>
              )}
              {isFocusedNote && (
                <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-primary">
                  Focusing
                </span>
              )}
            </div>

            {/* Col 4: Dedicated Tabular Focus Duration / Hover Row Actions */}
            <div className="flex items-center justify-between gap-1 sm:justify-end">
              <span
                className={`tabular-nums text-xs font-medium sm:group-hover:hidden sm:group-focus-within:hidden ${
                  focusedLabel ? "text-primary" : "text-muted-foreground"
                }`}
                title={focusedLabel ? `Logged focus: ${focusedLabel}` : "No focus time logged"}
              >
                {focusedLabel ?? "—"}
              </span>

              <div className="flex items-center gap-0.5 sm:hidden sm:group-hover:flex sm:group-focus-within:flex">
                {onFocusNote && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onFocusNote(item.id)}
                    aria-label="Focus on this note"
                    className={`h-8 w-8 sm:h-7 sm:w-7 ${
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
                  className={`h-8 w-8 sm:h-7 sm:w-7 ${item.pinned ? "text-primary" : "text-muted-foreground"} hover:text-foreground`}
                  title={item.pinned ? "Unpin" : "Pin"}
                >
                  <Pin className={`h-3.5 w-3.5 rotate-45 ${item.pinned ? "fill-current" : ""}`} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={startEdit}
                  aria-label="Edit note"
                  className="h-8 w-8 sm:h-7 sm:w-7 text-muted-foreground hover:text-foreground"
                  title="Edit"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onDelete(item.id)}
                  aria-label="Delete note"
                  className="h-8 w-8 sm:h-7 sm:w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  title="Delete"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </article>
    );
  }

  // ─── Archival Sheet Card (Grid & Board Views) ────────────────────────────────
  return (
    <Card
      draggable={dragEnabled}
      onDragStart={(e) => onDragStartItem(e, item.id)}
      onDragOver={(e) => onDragOverItem(e, item.id)}
      onDrop={(e) => onDropItem(e, item.id)}
      onDragEnd={onDragEndItem}
      onDragLeave={() => {}}
      className={`group relative flex flex-col gap-0 overflow-hidden rounded-xl border bg-card py-0 ring-0 shadow-xs transition-all duration-150 ${
        isFocusedNote ? "border-primary/70 ring-1 ring-primary/30" : "border-border hover:border-foreground/20"
      } ${isDragging ? "scale-[0.98] opacity-40" : ""} ${isOver ? "ring-2 ring-primary/40" : ""} ${
        dragEnabled ? "cursor-grab active:cursor-grabbing" : ""
      } ${item.completed ? "bg-secondary/50 opacity-80" : ""}`}
    >
      <CardContent className="flex flex-1 flex-col p-0">
        {editing ? (
          <div className="px-4 py-1">{editorBlock}</div>
        ) : (
          <>
            <div className="relative flex items-center justify-between gap-2 border-b border-border/70 px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Drag to reorder note"
                  className="flex h-6 w-4 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground transition-opacity hover:text-foreground active:cursor-grabbing md:absolute md:left-0.5 md:top-1/2 md:-translate-y-1/2 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                  title="Drag to reorder"
                  onPointerDown={() => onDragEnabledChange(true)}
                >
                  <GripVertical className="h-3.5 w-3.5" />
                </button>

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
                    className={`flex h-4 w-4 items-center justify-center rounded-full border transition-colors ${
                      item.completed
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-input bg-background text-transparent hover:border-foreground/50"
                    }`}
                  >
                    <Check className={`h-2.5 w-2.5 stroke-[3] ${item.completed ? "opacity-100" : "opacity-0"}`} />
                  </span>
                </button>

                {badge && (
                  <span className={`text-[10px] font-semibold uppercase tracking-[0.08em] ${badge.inkClass}`}>
                    {badge.label}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {due?.badge && (
                  <span className={`tabular-nums whitespace-nowrap text-[11px] font-semibold ${due.badge.color}`}>
                    {due.badge.label}
                  </span>
                )}
                {item.pinned && (
                  <span className="inline-flex items-center text-primary" title="Pinned" aria-label="Pinned">
                    <Pin className="h-3 w-3 rotate-45 fill-current" />
                  </span>
                )}
              </div>
            </div>

            <div className={`flex flex-1 flex-col ${compact ? "px-3.5 py-2.5" : "px-4 py-3"}`}>
              <div
                className={`${compact ? "text-[13px]" : "text-sm"} leading-relaxed ${
                  item.completed
                    ? "line-through text-muted-foreground decoration-muted-foreground/50"
                    : "text-foreground"
                }`}
              >
                {renderMarkdown(item.text)}
              </div>

              {item.tags && item.tags.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                  {item.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTag?.(tag);
                      }}
                      className="text-[11px] font-medium text-muted-foreground transition-colors hover:text-primary"
                      title={`Filter by #${tag}`}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              )}

              {(due?.dateLabel || focusedLabel) && (
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {due?.dateLabel && (
                    <span className="tabular-nums inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Calendar className="h-3 w-3" />
                      {due.dateLabel}
                    </span>
                  )}
                  {focusedLabel && (
                    <span className="tabular-nums inline-flex items-center gap-1 text-[11px] font-medium text-primary">
                      <Timer className="h-3 w-3" />
                      {focusedLabel}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className={`flex items-center justify-between border-t border-border/60 ${compact ? "px-3 py-1" : "px-3.5 py-1.5"}`}>
              {!compact && (
                <span className="tabular-nums text-[11px] text-muted-foreground">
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
                    className={`h-8 w-8 sm:h-7 sm:w-7 ${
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
                  className={`h-8 w-8 sm:h-7 sm:w-7 ${item.pinned ? "text-primary" : "text-muted-foreground"} hover:text-foreground`}
                  title={item.pinned ? "Unpin" : "Pin"}
                >
                  <Pin className={`h-3.5 w-3.5 rotate-45 ${item.pinned ? "fill-current" : ""}`} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={startEdit}
                  aria-label="Edit note"
                  className="h-8 w-8 sm:h-7 sm:w-7 text-muted-foreground hover:text-foreground"
                  title="Edit"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onDelete(item.id)}
                  aria-label="Delete note"
                  className="h-8 w-8 sm:h-7 sm:w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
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
