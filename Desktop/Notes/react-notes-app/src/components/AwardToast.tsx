import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import {
  AVATAR_CATALOG,
  KOI_UNLOCKS,
  POND_THEMES,
  TIER_STYLES,
  type AwardDefinition,
} from "@/lib/awards";
import { AwardIcon } from "@/components/AwardAvatar";
import { cn } from "@/lib/utils";

export function AwardToast({
  award,
  onDismiss,
  onOpenAwards,
}: {
  award: AwardDefinition | null;
  onDismiss: () => void;
  onOpenAwards: () => void;
}) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!award || paused) return;
    const id = window.setTimeout(onDismiss, 6500);
    return () => window.clearTimeout(id);
  }, [award, paused, onDismiss]);

  const unlockSummary = award
    ? [
        award.unlocksAvatarId &&
          `${AVATAR_CATALOG.find((a) => a.id === award.unlocksAvatarId)?.name} avatar`,
        award.unlocksKoiId &&
          `${KOI_UNLOCKS.find((k) => k.id === award.unlocksKoiId)?.name} koi`,
        award.unlocksPondThemeId &&
          `${POND_THEMES.find((t) => t.id === award.unlocksPondThemeId)?.name} water`,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-50 flex max-w-sm flex-col items-end"
    >
      <AnimatePresence>
        {award && (
          <motion.div
            key={award.id}
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            className="pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-border bg-popover p-3.5 text-popover-foreground shadow-lg"
          >
            <div
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border",
                TIER_STYLES[award.tier].surface,
                TIER_STYLES[award.tier].ink,
              )}
            >
              <AwardIcon icon={award.icon} className="h-4 w-4" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground">
                Award earned: {award.title}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {unlockSummary ? `Unlocked ${unlockSummary}` : award.description}
              </p>
              <button
                type="button"
                onClick={() => {
                  onDismiss();
                  onOpenAwards();
                }}
                className="mt-1.5 text-xs font-medium text-[#235670] transition-colors hover:underline dark:text-primary"
              >
                Open Awards & Profile
              </button>
            </div>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
