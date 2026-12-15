import { useMemo, useState } from "react";
import { Award, Check, Clock, Lock, Sparkles, UserRound, Waves, X } from "lucide-react";
import { AppDialog, AppDialogClose, AppDialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  AVATAR_CATALOG,
  AWARD_CATALOG,
  KOI_UNLOCKS,
  MAX_ACTIVE_KOI,
  POND_THEMES,
  TIER_STYLES,
  formatHoursLabel,
  formatMinutesCompact,
  getAwardById,
  isAvatarUnlocked,
  isKoiUnlocked,
  type AwardCategory,
} from "@/lib/awards";
import type { UseAwardsReturn } from "@/hooks/use-awards";
import {
  AwardAvatar,
  AwardIcon,
  EquippedBadgePill,
  KoiPreviewSvg,
} from "@/components/AwardAvatar";
import { cn } from "@/lib/utils";

export type AwardsTab = "badges" | "avatars" | "pond";
type CategoryFilter = "all" | AwardCategory | "solstice";
type AvatarFilter = "all" | "minutes" | "milestones";

function formatUnlockDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

export function AwardsDialog({
  open,
  onOpenChange,
  userName,
  awards,
  activeTab,
  onActiveTabChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userName: string;
  awards: UseAwardsReturn;
  activeTab?: AwardsTab;
  onActiveTabChange?: (tab: AwardsTab) => void;
}) {
  const [internalTab, setInternalTab] = useState<AwardsTab>("badges");
  const tab = activeTab ?? internalTab;
  const setTab = onActiveTabChange ?? setInternalTab;
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [avatarFilter, setAvatarFilter] = useState<AvatarFilter>("all");

  const equippedBadgeDef = useMemo(
    () => getAwardById(awards.profile.equippedBadge),
    [awards.profile.equippedBadge],
  );

  const filteredAwards = useMemo(() => {
    const list =
      category === "all"
        ? [...AWARD_CATALOG]
        : category === "solstice"
          ? AWARD_CATALOG.filter((a) => a.tier === "solstice")
          : AWARD_CATALOG.filter((a) => a.category === category);
    // Show unlocked awards first within each view, keeping catalog order within groups
    return list.sort((a, b) => {
      const aUnlocked = awards.unlockedMap[a.id] ? 1 : 0;
      const bUnlocked = awards.unlockedMap[b.id] ? 1 : 0;
      return bUnlocked - aUnlocked;
    });
  }, [category, awards.unlockedMap]);

  const unlockedAvatarCount = useMemo(
    () =>
      AVATAR_CATALOG.filter((a) =>
        isAvatarUnlocked(a, awards.unlockedMap, awards.metrics.focusMinutes),
      ).length,
    [awards.unlockedMap, awards.metrics.focusMinutes],
  );

  const filteredAvatars = useMemo(() => {
    if (avatarFilter === "minutes") {
      return AVATAR_CATALOG.filter((a) => a.requiredMinutes != null);
    }
    if (avatarFilter === "milestones") {
      return AVATAR_CATALOG.filter((a) => a.requiredMinutes == null);
    }
    return [...AVATAR_CATALOG];
  }, [avatarFilter]);

  const nextMinuteAvatar = useMemo(() => {
    return AVATAR_CATALOG.filter(
      (a) =>
        a.requiredMinutes != null &&
        !isAvatarUnlocked(a, awards.unlockedMap, awards.metrics.focusMinutes),
    ).sort((a, b) => (a.requiredMinutes ?? 0) - (b.requiredMinutes ?? 0))[0];
  }, [awards.unlockedMap, awards.metrics.focusMinutes]);

  const overallPct = Math.round((awards.unlockedCount / Math.max(1, awards.totalCount)) * 100);

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      contentClassName="max-w-2xl"
      align="center"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-primary" />
          <AppDialogTitle className="text-sm font-semibold text-foreground">
            Awards & Profile
          </AppDialogTitle>
        </div>
        <AppDialogClose
          aria-label="Close awards"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </AppDialogClose>
      </div>

      {/* Equipped Identity Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 bg-muted/40 px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-3.5">
          <AwardAvatar
            avatarId={awards.profile.equippedAvatar}
            size={56}
            className="ring-1 ring-border shadow-xs"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-sm font-semibold text-foreground">
                {userName || "Workspace"}
              </span>
              {equippedBadgeDef ? (
                <EquippedBadgePill award={equippedBadgeDef} />
              ) : (
                <span className="text-xs text-muted-foreground">No badge equipped</span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              <span className="tabular-nums font-medium text-foreground">
                {awards.growth.stage.name}
              </span>{" "}
              ·{" "}
              <span className="tabular-nums font-medium text-foreground">
                {awards.activeKoiIds.length}/{MAX_ACTIVE_KOI}
              </span>{" "}
              koi styles ·{" "}
              <span className="tabular-nums font-medium text-foreground">
                {unlockedAvatarCount}/{AVATAR_CATALOG.length}
              </span>{" "}
              avatars
            </p>
          </div>
        </div>

        <div className="w-full sm:w-44">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted-foreground">Milestones</span>
            <span className="tabular-nums font-semibold text-foreground">
              {awards.unlockedCount} / {awards.totalCount}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-foreground/12">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div role="tablist" aria-label="Awards sections" className="flex border-b border-border/70 px-3">
        {(
          [
            {
              id: "badges" as const,
              label: "Badges",
              count: `${awards.unlockedCount}/${awards.totalCount}`,
              icon: Award,
            },
            {
              id: "avatars" as const,
              label: "Avatars",
              count: `${unlockedAvatarCount}/${AVATAR_CATALOG.length}`,
              icon: UserRound,
            },
            {
              id: "pond" as const,
              label: "Koi Pond",
              count: `${awards.unlockedKoiIds.length}/${KOI_UNLOCKS.length}`,
              icon: Waves,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              id={`awards-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`awards-panel-${item.id}`}
              onClick={() => setTab(item.id)}
              className={cn(
                "flex min-h-10 flex-1 items-center justify-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors",
                active
                  ? "border-primary text-[#235670] dark:text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{item.label}</span>
              <span className="tabular-nums text-[11px] opacity-75">{item.count}</span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div
        id={`awards-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`awards-tab-${tab}`}
        className="max-h-[min(calc(100svh-17rem),30rem)] overflow-y-auto px-5 py-4"
      >
        {tab === "badges" && (
          <div className="space-y-3.5">
            {/* Category filter chips */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "focus", label: "Focus" },
                    { id: "rhythm", label: "Rhythm" },
                    { id: "notes", label: "Notes" },
                    { id: "solstice", label: "Solstice" },
                  ] as const
                ).map((c) => {
                  const selected = category === c.id;
                  const isSolsticeChip = c.id === "solstice";
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                        selected
                          ? isSolsticeChip
                            ? TIER_STYLES.solstice.pill
                            : "bg-primary/15 text-[#235670] dark:bg-primary/20 dark:text-primary"
                          : "bg-secondary text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
              {awards.profile.equippedBadge && (
                <button
                  type="button"
                  onClick={() => awards.equipBadge(null)}
                  className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Unequip badge
                </button>
              )}
            </div>

            {/* Clean flat divided milestone list (no nested cards) */}
            <div className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-card">
              {filteredAwards.map((award) => {
                const unlockedAt = awards.unlockedMap[award.id];
                const unlocked = Boolean(unlockedAt);
                const equipped = awards.profile.equippedBadge === award.id;
                const progress = award.progress(awards.metrics);
                const pct = Math.min(100, Math.round((progress.current / Math.max(1, progress.target)) * 100));
                const tier = TIER_STYLES[award.tier];
                const avatarReward = award.unlocksAvatarId
                  ? AVATAR_CATALOG.find((a) => a.id === award.unlocksAvatarId)?.name
                  : null;
                const koiReward = award.unlocksKoiId
                  ? KOI_UNLOCKS.find((k) => k.id === award.unlocksKoiId)?.name
                  : null;
                const themeReward = award.unlocksPondThemeId
                  ? POND_THEMES.find((t) => t.id === award.unlocksPondThemeId)?.name
                  : null;

                return (
                  <div
                    key={award.id}
                    className={cn(
                      "flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between",
                      !unlocked && "bg-background/40",
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div
                        className={cn(
                          "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border",
                          unlocked
                            ? `${tier.surface} ${tier.ink}`
                            : "border-border bg-muted/60 text-muted-foreground/70",
                        )}
                      >
                        {unlocked ? (
                          <AwardIcon icon={award.icon} className="h-4 w-4" />
                        ) : (
                          <Lock className="h-3.5 w-3.5" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3
                            className={cn(
                              "text-sm font-semibold",
                              unlocked ? "text-foreground" : "text-foreground/75",
                            )}
                          >
                            {award.title}
                          </h3>
                          <span
                            className={cn(
                              "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                              tier.pill,
                              !unlocked && "opacity-75",
                            )}
                          >
                            {tier.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">{award.description}</p>

                        {/* Unlock rewards */}
                        {(avatarReward || koiReward || themeReward) && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                            {avatarReward && (
                              <span className="inline-flex items-center gap-1">
                                <UserRound className="h-3 w-3 text-primary" />
                                Avatar: <strong className="font-medium text-foreground">{avatarReward}</strong>
                              </span>
                            )}
                            {koiReward && (
                              <span className="inline-flex items-center gap-1">
                                <Sparkles className="h-3 w-3 text-[#b55a3c] dark:text-[#d98a6c]" />
                                Koi: <strong className="font-medium text-foreground">{koiReward}</strong>
                              </span>
                            )}
                            {themeReward && (
                              <span className="inline-flex items-center gap-1">
                                <Waves className="h-3 w-3 text-primary" />
                                Water: <strong className="font-medium text-foreground">{themeReward}</strong>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right action / progress */}
                    <div className="flex shrink-0 items-center justify-between gap-3 pl-12 sm:flex-col sm:items-end sm:pl-0">
                      {unlocked ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant={equipped ? "default" : "outline"}
                            onClick={() => awards.equipBadge(equipped ? null : award.id)}
                            className="h-7 rounded-lg px-2.5 text-xs"
                          >
                            {equipped ? (
                              <>
                                <Check className="h-3 w-3" />
                                Equipped
                              </>
                            ) : (
                              "Equip badge"
                            )}
                          </Button>
                          <span className="tabular-nums text-[11px] text-muted-foreground">
                            Earned {formatUnlockDate(unlockedAt)}
                          </span>
                        </>
                      ) : (
                        <div className="w-full sm:w-40">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span className="truncate tabular-nums font-medium text-foreground/80">
                              {progress.unit === "min" && progress.target >= 1000
                                ? `${formatMinutesCompact(progress.current)} / ${formatMinutesCompact(progress.target)}`
                                : `${progress.current.toLocaleString()}/${progress.target.toLocaleString()} ${progress.unit}`}
                            </span>
                            <span className="shrink-0 tabular-nums">{pct}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-foreground/12">
                            <div
                              className="h-full rounded-full bg-primary/70 transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "avatars" && (
          <div className="space-y-3.5">
            {/* Focus-minute avatar progression summary */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-[#235670] dark:bg-primary/18 dark:text-primary">
                  <Clock className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-foreground">
                    <span className="tabular-nums">
                      {awards.metrics.focusMinutes.toLocaleString()} min
                    </span>{" "}
                    <span className="font-normal text-muted-foreground">
                      ({formatHoursLabel(awards.metrics.focusMinutes)} total focus)
                    </span>
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {nextMinuteAvatar && nextMinuteAvatar.requiredMinutes != null ? (
                      <>
                        Next avatar:{" "}
                        <strong className="font-medium text-foreground">
                          {nextMinuteAvatar.name}
                        </strong>{" "}
                        in{" "}
                        <span className="tabular-nums font-medium text-foreground">
                          {Math.max(
                            0,
                            nextMinuteAvatar.requiredMinutes - awards.metrics.focusMinutes,
                          ).toLocaleString()}{" "}
                          min
                        </span>
                      </>
                    ) : (
                      "All focus-minute avatars unlocked"
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "minutes", label: "Focus minutes" },
                    { id: "milestones", label: "Milestones" },
                  ] as const
                ).map((f) => {
                  const selected = avatarFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAvatarFilter(f.id)}
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                        selected
                          ? "bg-primary/15 text-[#235670] dark:bg-primary/20 dark:text-primary"
                          : "bg-secondary text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {filteredAvatars.map((avatar) => {
                const reqAward = avatar.requiredAwardId
                  ? getAwardById(avatar.requiredAwardId)
                  : undefined;
                const unlocked = isAvatarUnlocked(
                  avatar,
                  awards.unlockedMap,
                  awards.metrics.focusMinutes,
                );
                const equipped = awards.profile.equippedAvatar === avatar.id;

                const minuteTarget = avatar.requiredMinutes;
                const awardProgress =
                  minuteTarget == null && reqAward ? reqAward.progress(awards.metrics) : null;
                const progressCurrent =
                  minuteTarget != null
                    ? Math.min(awards.metrics.focusMinutes, minuteTarget)
                    : (awardProgress?.current ?? 0);
                const progressTarget =
                  minuteTarget != null ? minuteTarget : (awardProgress?.target ?? 1);
                const progressPct = Math.min(
                  100,
                  Math.round((progressCurrent / Math.max(1, progressTarget)) * 100),
                );

                return (
                  <button
                    key={avatar.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => awards.equipAvatar(avatar.id)}
                    aria-pressed={equipped}
                    className={cn(
                      "group relative flex flex-col items-center rounded-xl border px-3 py-3.5 text-center transition-colors",
                      equipped
                        ? "border-primary bg-primary/10"
                        : unlocked
                          ? "border-border bg-card hover:border-primary/45 hover:bg-secondary/60"
                          : "cursor-not-allowed border-border/60 bg-background/40 opacity-80",
                    )}
                  >
                    {equipped && (
                      <span
                        className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground"
                        aria-label="Equipped"
                      >
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                    {!unlocked && (
                      <span
                        className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-muted text-muted-foreground"
                        aria-label="Locked"
                      >
                        <Lock className="h-3 w-3" />
                      </span>
                    )}

                    <AwardAvatar
                      avatarId={avatar.id}
                      size={72}
                      className={cn(
                        "transition-transform duration-200 group-hover:scale-[1.03]",
                        !unlocked && "grayscale opacity-60 group-hover:scale-100",
                      )}
                    />
                    <span className="mt-3 text-xs font-semibold text-foreground">
                      {avatar.name}
                    </span>

                    {unlocked ? (
                      <span className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                        {avatar.subtitle}
                      </span>
                    ) : (
                      <div className="mt-1.5 w-full">
                        <span className="block tabular-nums text-[10px] font-medium text-muted-foreground">
                          {minuteTarget != null
                            ? `${formatMinutesCompact(progressCurrent)} / ${formatMinutesCompact(minuteTarget)}`
                            : `${progressCurrent}/${progressTarget} ${awardProgress?.unit ?? ""}`}
                        </span>
                        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-foreground/12">
                          <div
                            className="h-full rounded-full bg-primary/70 transition-all duration-300"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === "pond" && (
          <div className="space-y-6">
            {/* Growth Stage & Active Swimmers Banner */}
            <div className="rounded-xl border border-border bg-card px-4 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      Stage {awards.growth.stage.level} · {awards.growth.stage.name}
                    </span>
                    <span className="rounded-full bg-primary/12 px-2 py-0.5 text-[10px] font-medium tabular-nums text-[#235670] dark:bg-primary/18 dark:text-primary">
                      {awards.activeKoiIds.length}/{MAX_ACTIVE_KOI} styles active
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {awards.growth.nextStage ? (
                      <>
                        {awards.growth.stage.subtitle} ·{" "}
                        <span className="tabular-nums font-medium text-foreground">
                          {awards.growth.remainingMinutes.toLocaleString()} min
                        </span>{" "}
                        to {awards.growth.nextStage.name}
                      </>
                    ) : (
                      awards.growth.stage.subtitle
                    )}
                  </p>
                </div>

                {awards.profile.activeKoi.length > 0 && (
                  <button
                    type="button"
                    onClick={awards.resetActiveKoiAuto}
                    className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Auto-select fish
                  </button>
                )}
              </div>

              <div className="mt-2.5 flex items-center gap-2.5">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/12">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-500"
                    style={{ width: `${awards.growth.progressPct}%` }}
                  />
                </div>
                <span className="tabular-nums text-[11px] font-medium text-muted-foreground">
                  {awards.metrics.focusMinutes.toLocaleString()} min
                </span>
              </div>
            </div>

            {/* Koi Collection & Swimmer Picker (up to 5 active in vessel) */}
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">Koi Collection</h3>
                <span className="text-xs text-muted-foreground">
                  Pick up to {MAX_ACTIVE_KOI} unlocked koi styles — 2 fish join per pom
                </span>
              </div>
              <div className="mt-2.5 divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-card">
                {KOI_UNLOCKS.map((koi) => {
                  const unlocked = isKoiUnlocked(
                    koi,
                    awards.unlockedMap,
                    awards.metrics.focusMinutes,
                  );
                  const swimming = awards.activeKoiIds.includes(koi.id);
                  const atMax = awards.activeKoiIds.length >= MAX_ACTIVE_KOI;
                  const isOnlySwimmer = swimming && awards.activeKoiIds.length <= 1;
                  const primaryAward = koi.requiredAwardIds[0]
                    ? getAwardById(koi.requiredAwardIds[0])
                    : undefined;
                  const minuteTarget = koi.requiredMinutes;
                  const currentMin =
                    minuteTarget != null
                      ? Math.min(awards.metrics.focusMinutes, minuteTarget)
                      : 0;
                  const pct =
                    minuteTarget != null
                      ? Math.min(100, Math.round((currentMin / Math.max(1, minuteTarget)) * 100))
                      : 0;

                  return (
                    <div
                      key={koi.id}
                      className={cn(
                        "flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
                        !unlocked && "bg-background/40",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-gradient-to-b from-[#88c0d0]/25 to-[#476e91]/25">
                          <KoiPreviewSvg koi={koi} locked={!unlocked} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground">{koi.name}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">{koi.subtitle}</p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-end pl-[4.75rem] sm:pl-0">
                        {unlocked ? (
                          <Button
                            type="button"
                            size="sm"
                            variant={swimming ? "default" : "outline"}
                            disabled={(!swimming && atMax) || isOnlySwimmer}
                            onClick={() => awards.toggleActiveKoi(koi.id)}
                            title={
                              isOnlySwimmer
                                ? "At least 1 koi style must stay active"
                                : !swimming && atMax
                                  ? `Max ${MAX_ACTIVE_KOI} koi styles active — remove one first`
                                  : undefined
                            }
                            className="h-7 rounded-lg px-2.5 text-xs"
                          >
                            {swimming ? (
                              <>
                                <Check className="h-3 w-3" />
                                Active
                              </>
                            ) : (
                              "Add to pond"
                            )}
                          </Button>
                        ) : (
                          <div className="w-full sm:w-36">
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                              <span className="inline-flex items-center gap-1 tabular-nums font-medium text-foreground/80">
                                <Lock className="h-3 w-3 text-muted-foreground" />
                                {minuteTarget != null
                                  ? `${formatMinutesCompact(currentMin)} / ${formatMinutesCompact(minuteTarget)}`
                                  : primaryAward?.title}
                              </span>
                              {minuteTarget != null && (
                                <span className="tabular-nums">{pct}%</span>
                              )}
                            </div>
                            {minuteTarget != null && (
                              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-foreground/12">
                                <div
                                  className="h-full rounded-full bg-primary/70 transition-all duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            )}
                            {primaryAward && (
                              <p className="mt-1 truncate text-[10px] text-muted-foreground">
                                or earn {primaryAward.title}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Water Sanctuary Themes */}
            <div>
              <h3 className="text-sm font-semibold text-foreground">Water Sanctuary Themes</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Tint the live Focus vessel water shader to match your earned sanctuary palette.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {POND_THEMES.map((theme) => {
                  const reqAward = theme.requiredAwardId
                    ? getAwardById(theme.requiredAwardId)
                    : undefined;
                  const unlocked = !reqAward || Boolean(awards.unlockedMap[reqAward.id]);
                  const active = awards.profile.pondTheme === theme.id;

                  return (
                    <button
                      key={theme.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => awards.equipPondTheme(theme.id)}
                      aria-pressed={active}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors",
                        active
                          ? "border-primary bg-primary/10"
                          : unlocked
                            ? "border-border bg-card hover:border-primary/45 hover:bg-secondary/60"
                            : "cursor-not-allowed border-border/60 bg-background/40 opacity-65",
                      )}
                    >
                      <span
                        className="h-9 w-9 shrink-0 rounded-full border border-foreground/15"
                        style={{
                          background: `linear-gradient(180deg, ${theme.swatchTop} 0%, ${theme.swatchBottom} 100%)`,
                        }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            {theme.name}
                          </span>
                          {active ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#235670] dark:text-primary">
                              <Check className="h-3 w-3" />
                              Active
                            </span>
                          ) : !unlocked ? (
                            <Lock className="h-3 w-3 text-muted-foreground" />
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          {unlocked ? theme.subtitle : `Unlock via ${reqAward?.title}`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppDialog>
  );
}
