import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import type { NoteItem } from "@/types";
import type { PomoStat } from "@/hooks/use-pomodoro-stats";
import { getDailyGoal } from "@/hooks/use-pomodoro-stats";
import {
  fetchAwards,
  unlockAwardsApi,
  updateAwardProfileApi,
  type AwardProfile,
} from "@/lib/api";
import {
  AWARD_CATALOG,
  AVATAR_CATALOG,
  KOI_UNLOCKS,
  MAX_ACTIVE_KOI,
  POND_THEMES,
  computeAwardMetrics,
  evaluateQualifiedAwardIds,
  getAwardById,
  getKoiGrowthStage,
  isAvatarUnlocked,
  isKoiUnlocked,
  resolveActiveKoiIds,
  type AwardDefinition,
  type AwardMetrics,
  type KoiGrowthStage,
} from "@/lib/awards";

export interface LocalAwardsStore {
  unlocked: Record<string, string>; // awardId -> ISO timestamp
  profile: AwardProfile;
  unseenIds: string[];
}

const DEFAULT_PROFILE: AwardProfile = {
  equippedAvatar: "fjord-drop",
  equippedBadge: null,
  pondTheme: "nord-frost",
  activeKoi: [],
};

function awardsStorageKey(userId: number): string {
  return `kousha_awards_v1_${userId}`;
}

function loadLocalAwards(userId: number): LocalAwardsStore {
  try {
    const raw = localStorage.getItem(awardsStorageKey(userId));
    if (!raw) {
      return { unlocked: {}, profile: { ...DEFAULT_PROFILE }, unseenIds: [] };
    }
    const parsed = JSON.parse(raw) as Partial<LocalAwardsStore>;
    return {
      unlocked: parsed.unlocked && typeof parsed.unlocked === "object" ? parsed.unlocked : {},
      profile: {
        equippedAvatar: parsed.profile?.equippedAvatar || DEFAULT_PROFILE.equippedAvatar,
        equippedBadge: parsed.profile?.equippedBadge ?? null,
        pondTheme: parsed.profile?.pondTheme || DEFAULT_PROFILE.pondTheme,
        activeKoi: Array.isArray(parsed.profile?.activeKoi)
          ? parsed.profile.activeKoi.slice(0, MAX_ACTIVE_KOI)
          : [],
      },
      unseenIds: Array.isArray(parsed.unseenIds) ? parsed.unseenIds : [],
    };
  } catch {
    return { unlocked: {}, profile: { ...DEFAULT_PROFILE }, unseenIds: [] };
  }
}

function saveLocalAwards(userId: number, store: LocalAwardsStore): void {
  try {
    localStorage.setItem(awardsStorageKey(userId), JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

export interface UseAwardsReturn {
  metrics: AwardMetrics;
  unlockedMap: Record<string, string>;
  unlockedCount: number;
  totalCount: number;
  profile: AwardProfile;
  unlockedKoiIds: string[];
  activeKoiIds: string[];
  growth: {
    stage: KoiGrowthStage;
    nextStage: KoiGrowthStage | null;
    remainingMinutes: number;
    progressPct: number;
  };
  unseenCount: number;
  toastAward: AwardDefinition | null;
  dismissToast: () => void;
  markAllSeen: () => void;
  equipAvatar: (avatarId: string) => void;
  equipBadge: (awardId: string | null) => void;
  equipPondTheme: (themeId: string) => void;
  toggleActiveKoi: (koiId: string) => void;
  resetActiveKoiAuto: () => void;
}

export function useAwards({
  userId,
  notes,
  pomoStats,
  isOffline,
}: {
  userId: number;
  notes: readonly NoteItem[];
  pomoStats: readonly PomoStat[];
  isOffline: boolean;
}): UseAwardsReturn {
  const [activeUserId, setActiveUserId] = useState(userId);
  const [store, setStore] = useState<LocalAwardsStore>(() => loadLocalAwards(userId));
  const [toastQueue, setToastQueue] = useState<AwardDefinition[]>([]);

  // Reset state cleanly when switching accounts without cascading effect renders.
  if (activeUserId !== userId) {
    setActiveUserId(userId);
    setStore(loadLocalAwards(userId));
    setToastQueue([]);
  }

  // Suppress toast spam during initial mount + async server hydration so
  // retroactive awards are granted quietly while live actions trigger toasts.
  const mountedAtRef = useRef<number>(0);

  useEffect(() => {
    mountedAtRef.current = Date.now();
  }, [userId]);

  // Persist local store changes
  useEffect(() => {
    saveLocalAwards(userId, store);
  }, [userId, store]);

  // Pull synced awards + profile from PostgreSQL when online
  useEffect(() => {
    if (isOffline || !userId) return;
    let cancelled = false;
    void fetchAwards()
      .then((res) => {
        if (cancelled) return;
        setStore((prev) => {
          const mergedUnlocked: Record<string, string> = { ...prev.unlocked };
          for (const row of res.unlocked) {
            if (!mergedUnlocked[row.awardId]) {
              mergedUnlocked[row.awardId] = row.unlockedAt;
            }
          }
          // Push any locally-earned offline unlocks back up to the server
          const serverSet = new Set(res.unlocked.map((r) => r.awardId));
          const localOnly = Object.keys(mergedUnlocked).filter((id) => !serverSet.has(id));
          if (localOnly.length > 0) {
            void unlockAwardsApi(localOnly).catch(() => {
              /* retry next load */
            });
          }
          return {
            ...prev,
            unlocked: mergedUnlocked,
            profile: {
              equippedAvatar: res.profile.equippedAvatar || prev.profile.equippedAvatar,
              equippedBadge:
                res.profile.equippedBadge !== undefined
                  ? res.profile.equippedBadge
                  : prev.profile.equippedBadge,
              pondTheme: res.profile.pondTheme || prev.profile.pondTheme,
              activeKoi: Array.isArray(res.profile.activeKoi)
                ? res.profile.activeKoi.slice(0, MAX_ACTIVE_KOI)
                : prev.profile.activeKoi,
            },
          };
        });
      })
      .catch(() => {
        // Offline / server unreachable — local cache remains authoritative
      });
    return () => {
      cancelled = true;
    };
  }, [userId, isOffline]);

  const dailyGoal = useMemo(() => getDailyGoal(userId), [userId]);

  const metrics = useMemo(
    () => computeAwardMetrics(notes, pomoStats, dailyGoal),
    [notes, pomoStats, dailyGoal],
  );

  // Evaluate milestone qualifications whenever metrics change
  useEffect(() => {
    const qualified = evaluateQualifiedAwardIds(metrics);
    if (qualified.length === 0) return;

    const isQuietHydration =
      mountedAtRef.current === 0 || Date.now() - mountedAtRef.current < 1800;

    setStore((prev) => {
      const newlyEarned = qualified.filter((id) => !prev.unlocked[id]);
      if (newlyEarned.length === 0) return prev;

      const nowIso = new Date().toISOString();
      const nextUnlocked = { ...prev.unlocked };
      for (const id of newlyEarned) {
        nextUnlocked[id] = nowIso;
      }

      if (!isOffline && userId) {
        void unlockAwardsApi(newlyEarned).catch(() => {
          /* stays in localStorage and syncs on next load */
        });
      }

      if (!isQuietHydration) {
        const defs = newlyEarned
          .map((id) => getAwardById(id))
          .filter((a): a is AwardDefinition => Boolean(a));
        if (defs.length > 0) {
          setToastQueue((q) => [...q, ...defs]);
        }
      }

      const nextUnseen = isQuietHydration
        ? prev.unseenIds
        : Array.from(new Set([...prev.unseenIds, ...newlyEarned]));

      return {
        ...prev,
        unlocked: nextUnlocked,
        unseenIds: nextUnseen,
      };
    });
  }, [metrics, userId, isOffline]);

  const dismissToast = useCallback(() => {
    setToastQueue((q) => q.slice(1));
  }, []);

  const markAllSeen = useCallback(() => {
    setStore((prev) => (prev.unseenIds.length === 0 ? prev : { ...prev, unseenIds: [] }));
  }, []);

  const equipAvatar = useCallback(
    (avatarId: string) => {
      const def = AVATAR_CATALOG.find((a) => a.id === avatarId);
      if (!def) return;
      setStore((prev) => {
        if (!isAvatarUnlocked(def, prev.unlocked, metrics.focusMinutes)) return prev;
        const nextProfile = { ...prev.profile, equippedAvatar: avatarId };
        if (!isOffline && userId) {
          void updateAwardProfileApi({ equippedAvatar: avatarId }).catch(() => {});
        }
        return { ...prev, profile: nextProfile };
      });
    },
    [userId, isOffline, metrics.focusMinutes],
  );

  const equipBadge = useCallback(
    (awardId: string | null) => {
      setStore((prev) => {
        if (awardId !== null && !prev.unlocked[awardId]) return prev;
        const nextProfile = { ...prev.profile, equippedBadge: awardId };
        if (!isOffline && userId) {
          void updateAwardProfileApi({ equippedBadge: awardId }).catch(() => {});
        }
        return { ...prev, profile: nextProfile };
      });
    },
    [userId, isOffline],
  );

  const equipPondTheme = useCallback(
    (themeId: string) => {
      const def = POND_THEMES.find((t) => t.id === themeId);
      if (!def) return;
      setStore((prev) => {
        if (def.requiredAwardId && !prev.unlocked[def.requiredAwardId]) return prev;
        const nextProfile = { ...prev.profile, pondTheme: themeId };
        if (!isOffline && userId) {
          void updateAwardProfileApi({ pondTheme: themeId }).catch(() => {});
        }
        return { ...prev, profile: nextProfile };
      });
    },
    [userId, isOffline],
  );

  const unlockedKoiIds = useMemo(
    () =>
      KOI_UNLOCKS.filter((k) =>
        isKoiUnlocked(k, store.unlocked, metrics.focusMinutes),
      ).map((k) => k.id),
    [store.unlocked, metrics.focusMinutes],
  );

  const activeKoiIds = useMemo(
    () => resolveActiveKoiIds(unlockedKoiIds, store.profile.activeKoi),
    [unlockedKoiIds, store.profile.activeKoi],
  );

  const growth = useMemo(
    () => getKoiGrowthStage(metrics.focusMinutes),
    [metrics.focusMinutes],
  );

  const toggleActiveKoi = useCallback(
    (koiId: string) => {
      const def = KOI_UNLOCKS.find((k) => k.id === koiId);
      if (!def) return;
      setStore((prev) => {
        if (!isKoiUnlocked(def, prev.unlocked, metrics.focusMinutes)) return prev;
        const currentUnlocked = KOI_UNLOCKS.filter((k) =>
          isKoiUnlocked(k, prev.unlocked, metrics.focusMinutes),
        ).map((k) => k.id);
        const currentActive = resolveActiveKoiIds(currentUnlocked, prev.profile.activeKoi);

        let nextActive: string[];
        if (currentActive.includes(koiId)) {
          // Keep at least 1 fish swimming so the pond is never empty
          if (currentActive.length <= 1) return prev;
          nextActive = currentActive.filter((id) => id !== koiId);
        } else {
          if (currentActive.length >= MAX_ACTIVE_KOI) return prev;
          nextActive = [...currentActive, koiId];
        }

        const nextProfile = { ...prev.profile, activeKoi: nextActive };
        if (!isOffline && userId) {
          void updateAwardProfileApi({ activeKoi: nextActive }).catch(() => {});
        }
        return { ...prev, profile: nextProfile };
      });
    },
    [userId, isOffline, metrics.focusMinutes],
  );

  const resetActiveKoiAuto = useCallback(() => {
    setStore((prev) => {
      if (prev.profile.activeKoi.length === 0) return prev;
      const nextProfile = { ...prev.profile, activeKoi: [] };
      if (!isOffline && userId) {
        void updateAwardProfileApi({ activeKoi: [] }).catch(() => {});
      }
      return { ...prev, profile: nextProfile };
    });
  }, [userId, isOffline]);

  return {
    metrics,
    unlockedMap: store.unlocked,
    unlockedCount: Object.keys(store.unlocked).length,
    totalCount: AWARD_CATALOG.length,
    profile: store.profile,
    unlockedKoiIds,
    activeKoiIds,
    growth,
    unseenCount: store.unseenIds.length,
    toastAward: toastQueue[0] ?? null,
    dismissToast,
    markAllSeen,
    equipAvatar,
    equipBadge,
    equipPondTheme,
    toggleActiveKoi,
    resetActiveKoiAuto,
  };
}
