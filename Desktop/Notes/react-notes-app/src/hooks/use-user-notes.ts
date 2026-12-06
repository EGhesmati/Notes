import { useState, useEffect, useCallback } from "react";
import {
  fetchNotes,
  fetchTrashedNotes,
  createNote as apiCreate,
  updateNote as apiUpdate,
  deleteNoteApi,
  restoreNoteApi,
  deleteNotePermanentApi,
  reorderNotes,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { NoteItem } from "@/types";

interface RawNote {
  id: number;
  text: string;
  created_at: string;
  color: string;
  priority: string | null;
  due_date: string | null;
  pinned: boolean | number | null;
  deleted_at?: string | null;
  completed?: boolean | number | null;
  completed_at?: string | null;
  tags?: string[] | string | null;
}

function lsKey(userId: number) {
  return `notes-${userId}`;
}

function trashKey(userId: number) {
  return `trashed-${userId}`;
}

function loadLocal(userId: number | null): NoteItem[] {
  if (userId === null) return [];
  try {
    return JSON.parse(localStorage.getItem(lsKey(userId)) || "[]");
  } catch {
    return [];
  }
}

function saveLocal(userId: number | null, notes: NoteItem[]) {
  if (userId === null) return;
  try {
    localStorage.setItem(lsKey(userId), JSON.stringify(notes));
  } catch {
    // ignore storage quota errors
  }
}

function loadTrash(userId: number | null): NoteItem[] {
  if (userId === null) return [];
  try {
    return JSON.parse(localStorage.getItem(trashKey(userId)) || "[]");
  } catch {
    return [];
  }
}

function saveTrash(userId: number | null, notes: NoteItem[]) {
  if (userId === null) return;
  try {
    localStorage.setItem(trashKey(userId), JSON.stringify(notes));
  } catch {
    // ignore storage quota errors
  }
}

function parseTags(rawTags: string[] | string | null | undefined): string[] {
  if (Array.isArray(rawTags)) return rawTags;
  if (typeof rawTags === "string") {
    try {
      const parsed = JSON.parse(rawTags);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapRaw(n: RawNote): NoteItem {
  return {
    id: n.id,
    text: n.text,
    createdAt: n.created_at,
    color: n.color,
    priority: (n.priority as NoteItem["priority"]) || undefined,
    dueDate: n.due_date || undefined,
    pinned: !!n.pinned,
    deletedAt: n.deleted_at || undefined,
    completed: !!n.completed,
    completedAt: n.completed_at || undefined,
    tags: parseTags(n.tags),
  };
}

export function useUserNotes() {
  const { user, isOffline } = useAuth();
  const userId = user?.id ?? null;
  const [notes, setNotes] = useState<NoteItem[]>(() => loadLocal(userId));
  const [trash, setTrash] = useState<NoteItem[]>(() => loadTrash(userId));
  const [lastUserId, setLastUserId] = useState(userId);
  const [loading, setLoading] = useState(!isOffline);
  const [syncError, setSyncError] = useState<string | null>(null);

  const clearSyncError = useCallback(() => setSyncError(null), []);

  // Reload local state when user changes (e.g. logout -> different login or offline)
  useEffect(() => {
    if (userId !== lastUserId) {
      setNotes(loadLocal(userId));
      setTrash(loadTrash(userId));
      setLastUserId(userId);
      setLoading(!isOffline);
      setSyncError(null);
    }
  }, [userId, lastUserId, isOffline]);

  const fetchAndApply = useCallback(() => {
    if (userId === null) {
      setNotes([]);
      setTrash([]);
      setLoading(false);
      return;
    }
    if (isOffline) {
      // Offline mode is local-only: keep localStorage notes intact and never hit the API.
      setNotes(loadLocal(userId));
      setTrash(loadTrash(userId));
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchNotes()
      .then((data: RawNote[]) => {
        const mapped = data.map(mapRaw);
        setNotes(mapped);
        saveLocal(userId, mapped);
        setSyncError(null);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
        setSyncError("Could not sync with server — showing saved local notes.");
      });
    fetchTrashedNotes()
      .then((data: RawNote[]) => {
        const mapped = data.map(mapRaw);
        setTrash(mapped);
        saveTrash(userId, mapped);
      })
      .catch(() => {
        // keep local trash on transient failure
      });
  }, [userId, isOffline]);

  useEffect(() => {
    fetchAndApply();
  }, [fetchAndApply]);

  // Recover from transient network failures when returning to the tab (online accounts only).
  useEffect(() => {
    if (isOffline) return;
    const onFocus = () => fetchAndApply();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [fetchAndApply, isOffline]);

  const addNote = useCallback(
    async (note: {
      text: string;
      color: string;
      priority?: string;
      dueDate?: string;
      pinned?: boolean;
      completed?: boolean;
      tags?: string[];
    }) => {
      const saveLocally = () => {
        const item: NoteItem = {
          id: Date.now(),
          text: note.text,
          createdAt: new Date().toISOString(),
          color: note.color,
          priority: note.priority as NoteItem["priority"],
          dueDate: note.dueDate,
          pinned: note.pinned,
          completed: !!note.completed,
          completedAt: note.completed ? new Date().toISOString() : undefined,
          tags: note.tags || [],
        };
        setNotes((prev) => {
          const next = [...prev, item];
          saveLocal(userId, next);
          return next;
        });
      };

      if (isOffline) {
        saveLocally();
        return;
      }

      try {
        const n = await apiCreate(note);
        const item: NoteItem = {
          id: n.id,
          text: n.text,
          createdAt: n.created_at,
          color: n.color,
          priority: (n.priority as NoteItem["priority"]) || undefined,
          dueDate: n.due_date || undefined,
          pinned: !!n.pinned,
          completed: !!n.completed,
          completedAt: n.completed_at || undefined,
          tags: parseTags(n.tags || note.tags),
        };
        setNotes((prev) => {
          const next = [...prev, item];
          saveLocal(userId, next);
          return next;
        });
        setSyncError(null);
      } catch {
        saveLocally();
        setSyncError("Saved locally — will sync when the server is reachable.");
      }
    },
    [userId, isOffline],
  );

  const editNote = useCallback(
    async (
      id: number,
      updates: {
        text?: string;
        priority?: string | null;
        dueDate?: string | null;
        pinned?: boolean;
        completed?: boolean;
        tags?: string[];
        color?: string;
      },
    ) => {
      setNotes((prev) => {
        const next = prev.map((n) =>
          n.id === id
            ? {
                ...n,
                ...updates,
                priority:
                  (updates.priority as NoteItem["priority"]) !== undefined
                    ? (updates.priority as NoteItem["priority"]) || undefined
                    : n.priority,
                dueDate: updates.dueDate !== undefined ? updates.dueDate ?? undefined : n.dueDate,
                completed: updates.completed !== undefined ? updates.completed : n.completed,
                completedAt:
                  updates.completed !== undefined
                    ? updates.completed
                      ? n.completedAt || new Date().toISOString()
                      : undefined
                    : n.completedAt,
                tags: updates.tags !== undefined ? updates.tags : n.tags,
              }
            : n,
        );
        saveLocal(userId, next);
        return next;
      });
      if (isOffline) return;
      try {
        await apiUpdate(id, updates);
        setSyncError(null);
      } catch {
        setSyncError("Updated locally — server sync failed.");
      }
    },
    [userId, isOffline],
  );

  const toggleComplete = useCallback(
    async (id: number) => {
      let nextVal = false;
      setNotes((prev) => {
        const target = prev.find((n) => n.id === id);
        if (!target) return prev;
        nextVal = !target.completed;
        const next = prev.map((n) =>
          n.id === id
            ? {
                ...n,
                completed: nextVal,
                completedAt: nextVal ? new Date().toISOString() : undefined,
              }
            : n,
        );
        saveLocal(userId, next);
        return next;
      });
      if (isOffline) return;
      try {
        await apiUpdate(id, { completed: nextVal });
        setSyncError(null);
      } catch {
        setSyncError("Updated locally — server sync failed.");
      }
    },
    [userId, isOffline],
  );

  const deleteNote = useCallback(
    async (id: number) => {
      setNotes((prev) => {
        const removed = prev.filter((n) => n.id === id);
        const next = prev.filter((n) => n.id !== id);
        saveLocal(userId, next);
        if (removed.length > 0) {
          setTrash((t) => {
            const trashed = [
              { ...removed[0], deletedAt: new Date().toISOString() },
              ...t.filter((x) => x.id !== id),
            ];
            saveTrash(userId, trashed);
            return trashed;
          });
        }
        return next;
      });
      if (isOffline) return;
      try {
        await deleteNoteApi(id);
        setSyncError(null);
      } catch {
        setSyncError("Moved to local trash — server sync failed.");
      }
    },
    [userId, isOffline],
  );

  const restoreNote = useCallback(
    async (id: number) => {
      setTrash((t) => {
        const restores = t.filter((n) => n.id === id);
        const next = t.filter((n) => n.id !== id);
        saveTrash(userId, next);
        if (restores.length > 0) {
          setNotes((prev) => {
            const updated = [{ ...restores[0], deletedAt: undefined }, ...prev];
            saveLocal(userId, updated);
            return updated;
          });
        }
        return next;
      });
      if (isOffline) return;
      try {
        await restoreNoteApi(id);
        setSyncError(null);
      } catch {
        setSyncError("Restored locally — server sync failed.");
      }
    },
    [userId, isOffline],
  );

  const deleteNotePermanent = useCallback(
    async (id: number) => {
      setTrash((prev) => {
        const next = prev.filter((n) => n.id !== id);
        saveTrash(userId, next);
        return next;
      });
      if (isOffline) return;
      try {
        await deleteNotePermanentApi(id);
        setSyncError(null);
      } catch {
        setSyncError("Deleted locally — server sync failed.");
      }
    },
    [userId, isOffline],
  );

  const reorder = useCallback(
    async (orderedIds: number[]) => {
      setNotes((prev) => {
        const byId = new Map(prev.map((n) => [n.id, n]));
        const next = orderedIds
          .map((id) => byId.get(id))
          .filter((n): n is NoteItem => !!n);
        const extras = prev.filter((n) => !orderedIds.includes(n.id));
        const finalList = [...next, ...extras];
        saveLocal(userId, finalList);
        return finalList;
      });
      if (isOffline) return;
      try {
        await reorderNotes(orderedIds);
        setSyncError(null);
      } catch {
        setSyncError("Reordered locally — server sync failed.");
      }
    },
    [userId, isOffline],
  );

  return {
    notes,
    trash,
    setNotes: addNote,
    editNote,
    deleteNote,
    restoreNote,
    deleteNotePermanent,
    reorder,
    toggleComplete,
    loading,
    syncError,
    clearSyncError,
  } as const;
}
