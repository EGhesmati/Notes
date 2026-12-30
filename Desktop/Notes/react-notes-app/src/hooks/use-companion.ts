import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import {
  fetchCompanionStatus,
  markCompanionRipplesSeen,
  markCompanionWelcomeSeen,
  sendCompanionHeartbeat,
  sendCompanionRipple,
  type CompanionKoiStyle,
  type CompanionPartnerStatus,
  type CompanionRipple,
  type CompanionRole,
} from "@/lib/api";
import type { TimerPhase } from "@/components/PomodoroTimer";

const POLL_INTERVAL_MS = 20_000;
const HEARTBEAT_INTERVAL_MS = 25_000;
const RIPPLE_BURST_MS = 4_800;

function welcomeStorageKey(userId: number): string {
  return `kousha_companion_welcome_v1_${userId}`;
}

function readLocalWelcomeSeen(userId: number | null | undefined): boolean {
  if (!userId) return false;
  try {
    return localStorage.getItem(welcomeStorageKey(userId)) === "1";
  } catch {
    return false;
  }
}

function writeLocalWelcomeSeen(userId: number | null | undefined): void {
  if (!userId) return;
  try {
    localStorage.setItem(welcomeStorageKey(userId), "1");
  } catch {
    // ignore storage failures
  }
}

interface CompanionSnapshot {
  forUserId: number | null;
  checkedOnce: boolean;
  paired: boolean;
  selfRole: CompanionRole | null;
  selfDisplayName: string;
  partner: CompanionPartnerStatus | null;
  ripples: CompanionRipple[];
  unseenRippleCount: number;
  welcomeSeen: boolean;
}

const EMPTY_SNAPSHOT: CompanionSnapshot = {
  forUserId: null,
  checkedOnce: false,
  paired: false,
  selfRole: null,
  selfDisplayName: "",
  partner: null,
  ripples: [],
  unseenRippleCount: 0,
  welcomeSeen: true,
};

export interface CompanionState {
  paired: boolean;
  selfRole: CompanionRole | null;
  selfDisplayName: string;
  partner: CompanionPartnerStatus | null;
  partnerSecondsLeft: number | null;
  nowMs: number;
  ripples: CompanionRipple[];
  unseenRippleCount: number;
  welcomeSeen: boolean;
  rippleSeq: number;
  rippleTone: CompanionKoiStyle | null;
  rippleBurstActive: boolean;
  sendingRipple: boolean;
  justSentRipple: boolean;
  rippleError: string | null;
  sendRipple: (message?: string) => Promise<boolean>;
  replayPartnerRipple: () => void;
  acknowledgeRipples: (upToId?: number) => Promise<void>;
  dismissWelcome: () => Promise<void>;
  clearRippleError: () => void;
}

export function useCompanion({
  running,
  phase,
  secondsLeft,
  popoverOpen,
}: {
  running: boolean;
  phase: TimerPhase;
  secondsLeft: number;
  popoverOpen: boolean;
}): CompanionState {
  const { user, isOffline, isLoggedIn } = useAuth();
  const userId = !isOffline && isLoggedIn && user?.id ? user.id : null;

  const [snapshot, setSnapshot] = useState<CompanionSnapshot>(EMPTY_SNAPSHOT);
  const [rippleSeq, setRippleSeq] = useState(0);
  const [rippleTone, setRippleTone] = useState<CompanionKoiStyle | null>(null);
  const [rippleBurstActive, setRippleBurstActive] = useState(false);
  const [sendingRipple, setSendingRipple] = useState(false);
  const [justSentRipple, setJustSentRipple] = useState(false);
  const [rippleError, setRippleError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const lastPlayedRippleIdRef = useRef<number>(0);
  const lastUserIdRef = useRef<number | null>(userId);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const secondsLeftRef = useRef(secondsLeft);
  const phaseRef = useRef(phase);
  const runningRef = useRef(running);
  const popoverOpenRef = useRef(popoverOpen);

  useEffect(() => {
    secondsLeftRef.current = secondsLeft;
    phaseRef.current = phase;
    runningRef.current = running;
    popoverOpenRef.current = popoverOpen;
  }, [secondsLeft, phase, running, popoverOpen]);

  useEffect(() => {
    if (lastUserIdRef.current !== userId) {
      lastUserIdRef.current = userId;
      lastPlayedRippleIdRef.current = 0;
    }
  }, [userId]);

  const active =
    userId !== null && snapshot.forUserId === userId ? snapshot : EMPTY_SNAPSHOT;
  const {
    paired,
    checkedOnce,
    selfRole,
    selfDisplayName,
    partner,
    ripples,
    unseenRippleCount,
    welcomeSeen,
  } = active;

  const triggerPondRipple = useCallback((tone: CompanionKoiStyle) => {
    setRippleTone(tone);
    setRippleSeq((n) => n + 1);
    setRippleBurstActive(true);
    if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    burstTimerRef.current = setTimeout(() => {
      setRippleBurstActive(false);
    }, RIPPLE_BURST_MS);
  }, []);

  const pollStatus = useCallback(
    async (targetUserId: number, cancelled?: { current: boolean }) => {
      try {
        const data = await fetchCompanionStatus();
        if (cancelled?.current) return;

        if (!data.paired || !data.partner) {
          setSnapshot({
            ...EMPTY_SNAPSHOT,
            forUserId: targetUserId,
            checkedOnce: true,
          });
          return;
        }

        const nextRipples = data.ripples ?? [];
        const localSeen = readLocalWelcomeSeen(targetUserId);
        const resolvedWelcomeSeen = Boolean(data.welcomeSeen) || localSeen;
        if (data.welcomeSeen && !localSeen) {
          writeLocalWelcomeSeen(targetUserId);
        }

        setSnapshot({
          forUserId: targetUserId,
          checkedOnce: true,
          paired: true,
          selfRole: data.selfRole ?? null,
          selfDisplayName: data.selfDisplayName ?? "",
          partner: data.partner,
          ripples: nextRipples,
          unseenRippleCount: data.unseenRippleCount ?? 0,
          welcomeSeen: resolvedWelcomeSeen,
        });
        setNowMs(Date.now());

        // Play any brand-new unseen ripple visually when the popover is open
        const newestUnseen = nextRipples.find((r) => !r.seen);
        if (
          newestUnseen &&
          newestUnseen.id > lastPlayedRippleIdRef.current &&
          popoverOpenRef.current
        ) {
          lastPlayedRippleIdRef.current = newestUnseen.id;
          triggerPondRipple(data.partner.koiStyle);
        }
      } catch {
        // Offline or transient network hiccup — fail silently and keep existing state
      }
    },
    [triggerPondRipple],
  );

  // Initial status fetch on login / user switch
  useEffect(() => {
    if (!userId) return;
    const cancelled = { current: false };
    const timer = setTimeout(() => {
      void pollStatus(userId, cancelled);
    }, 0);
    return () => {
      cancelled.current = true;
      clearTimeout(timer);
    };
  }, [userId, pollStatus]);

  // Periodic polling only when paired and tab is visible
  useEffect(() => {
    if (!userId || !paired) return;
    const cancelled = { current: false };

    const id = setInterval(() => {
      if (document.visibilityState === "visible") {
        void pollStatus(userId, cancelled);
      }
    }, POLL_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void pollStatus(userId, cancelled);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled.current = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [userId, paired, pollStatus]);

  // Refresh when popover opens and play any queued unseen ripple
  useEffect(() => {
    if (!popoverOpen || !userId) return;
    const cancelled = { current: false };
    const timer = setTimeout(() => {
      if (!checkedOnce || paired) {
        void pollStatus(userId, cancelled);
      }
      if (paired && partner) {
        const newestUnseen = ripples.find((r) => !r.seen);
        if (newestUnseen && newestUnseen.id > lastPlayedRippleIdRef.current) {
          lastPlayedRippleIdRef.current = newestUnseen.id;
          triggerPondRipple(partner.koiStyle);
        }
      }
    }, 0);
    return () => {
      cancelled.current = true;
      clearTimeout(timer);
    };
  }, [popoverOpen, userId, checkedOnce, paired, partner, ripples, pollStatus, triggerPondRipple]);

  // Push heartbeat on timer start/pause/phase switch, and every 25s while running
  useEffect(() => {
    if (!userId || !paired) return;

    const push = (isFocusingNow: boolean, keepalive = false) => {
      void sendCompanionHeartbeat(
        {
          isFocusing: isFocusingNow,
          phase: phaseRef.current,
          secondsLeft: isFocusingNow ? secondsLeftRef.current : 0,
        },
        { keepalive },
      ).catch(() => {
        // ignore transient errors
      });
    };

    push(running);

    let intervalId: ReturnType<typeof setInterval> | null = null;
    if (running) {
      intervalId = setInterval(() => {
        push(true);
      }, HEARTBEAT_INTERVAL_MS);
    }

    const onPageHide = () => {
      if (runningRef.current) {
        push(false, true);
      }
    };
    window.addEventListener("pagehide", onPageHide);

    return () => {
      if (intervalId) clearInterval(intervalId);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [userId, paired, running, phase]);

  // Keep partner's remaining time & relative timestamps fresh while paired
  useEffect(() => {
    if (!paired) return;
    const stepMs = popoverOpen && partner?.isFocusing ? 1000 : 30_000;
    const id = setInterval(() => setNowMs(Date.now()), stepMs);
    return () => clearInterval(id);
  }, [paired, partner?.isFocusing, popoverOpen]);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
      if (sentTimerRef.current) clearTimeout(sentTimerRef.current);
    };
  }, []);

  const sendRipple = useCallback(
    async (message?: string): Promise<boolean> => {
      if (!userId || !paired || sendingRipple) return false;
      setSendingRipple(true);
      setRippleError(null);
      try {
        await sendCompanionRipple(message);
        const selfTone: CompanionKoiStyle =
          selfRole === "atiye" ? "atiye-pearl-butterfly" : "erfan-frost-gold";
        triggerPondRipple(selfTone);
        setJustSentRipple(true);
        if (sentTimerRef.current) clearTimeout(sentTimerRef.current);
        sentTimerRef.current = setTimeout(() => setJustSentRipple(false), 3200);
        return true;
      } catch (err) {
        setRippleError(err instanceof Error ? err.message : "Could not send ripple");
        return false;
      } finally {
        setSendingRipple(false);
      }
    },
    [userId, paired, sendingRipple, selfRole, triggerPondRipple],
  );

  const replayPartnerRipple = useCallback(() => {
    if (!partner) return;
    triggerPondRipple(partner.koiStyle);
  }, [partner, triggerPondRipple]);

  const acknowledgeRipples = useCallback(
    async (upToId?: number) => {
      if (!userId || !paired) return;
      setSnapshot((prev) => ({
        ...prev,
        ripples: prev.ripples.map((r) =>
          upToId === undefined || r.id <= upToId ? { ...r, seen: true } : r,
        ),
        unseenRippleCount: 0,
      }));
      try {
        await markCompanionRipplesSeen(upToId);
      } catch {
        // ignore
      }
    },
    [userId, paired],
  );

  const dismissWelcome = useCallback(async () => {
    setSnapshot((prev) => ({ ...prev, welcomeSeen: true }));
    writeLocalWelcomeSeen(userId);
    if (!userId || !paired) return;
    try {
      await markCompanionWelcomeSeen();
    } catch {
      // ignore
    }
  }, [userId, paired]);

  const clearRippleError = useCallback(() => setRippleError(null), []);

  const partnerSecondsLeft =
    partner?.isFocusing && partner.endsAt
      ? Math.max(0, Math.round((partner.endsAt - nowMs) / 1000))
      : null;

  return {
    paired,
    selfRole,
    selfDisplayName,
    partner,
    partnerSecondsLeft,
    nowMs,
    ripples,
    unseenRippleCount,
    welcomeSeen,
    rippleSeq,
    rippleTone,
    rippleBurstActive,
    sendingRipple,
    justSentRipple,
    rippleError,
    sendRipple,
    replayPartnerRipple,
    acknowledgeRipples,
    dismissWelcome,
    clearRippleError,
  };
}
