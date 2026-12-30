import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Send, Waves, X } from "lucide-react";
import type { CompanionState } from "@/hooks/use-companion";

const WHISPER_PRESETS = [
  "Thinking of you",
  "Good luck",
  "Miss you",
  "Water break",
] as const;

function formatRemainingShort(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return null;
  if (seconds < 60) return "<1m";
  const mins = Math.ceil(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function formatRelativeAgo(iso: string | null, nowMs: number): string | null {
  if (!iso) return null;
  const ms = nowMs - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "just now";
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

/** Tiny bespoke SVG pairing a delicate pearl-butterfly koi silhouette with a frost-gold koi. */
function TwinKoiMark() {
  return (
    <svg
      viewBox="0 0 36 22"
      aria-hidden="true"
      className="h-5 w-8 shrink-0"
      fill="none"
    >
      {/* Frost-gold koi (upper left swimming right) */}
      <path
        d="M11 7.2c3.2-1.8 6.8-1.5 9.6.3-2.8 1.9-6.4 2.1-9.6.3Z"
        fill="#4c809e"
        fillOpacity="0.9"
      />
      <path
        d="M11 7.5c-2.2-1.5-3.9-2.2-5.4-1.4 1.1 1.1 1.1 1.9 0 3 1.5.7 3.2 0 5.4-1.6Z"
        fill="#e6b87a"
        fillOpacity="0.88"
      />
      <circle cx="18.2" cy="7.2" r="0.65" fill="#fff2cf" />
      {/* Pearl-butterfly koi (lower right swimming left) */}
      <path
        d="M25 14.8c-3.2 1.8-6.8 1.5-9.6-.3 2.8-1.9 6.4-2.1 9.6-.3Z"
        fill="#e7a7bc"
        fillOpacity="0.92"
      />
      <path
        d="M25 14.5c2.2-1.9 4.3-2.4 5.9-1.1-1.3 1.1-1.3 1.9 0 3-1.6 1.2-3.7.6-5.9-1.9Z"
        fill="#f2c4d4"
        fillOpacity="0.88"
      />
      <circle cx="17.8" cy="14.6" r="0.65" fill="#fff8f5" />
    </svg>
  );
}

export function CompanionPondBar({
  companion,
  selfRunning,
}: {
  companion: CompanionState;
  selfRunning: boolean;
}) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [dismissedRippleIds, setDismissedRippleIds] = useState<number[]>([]);

  if (!companion.paired || !companion.partner) return null;

  const { partner, partnerSecondsLeft, nowMs } = companion;
  const isAtiye = companion.selfRole === "atiye";
  const partnerName = partner.displayName;
  const remaining = formatRemainingShort(partnerSecondsLeft);
  const lastSwam = formatRelativeAgo(partner.lastSeenAt, nowMs);

  // Partner accent tokens (WCAG AA across light Fjord Frost & dark Polar Night)
  const partnerIsButterfly = partner.koiStyle === "atiye-pearl-butterfly";
  const accentDot = partnerIsButterfly
    ? "bg-[#c86d8f] dark:bg-[#efb4c8]"
    : "bg-[#b5812f] dark:bg-[#e6b87a]";
  const accentBadge = partnerIsButterfly
    ? "border-[#c86d8f]/28 bg-[#d88aa7]/12 text-[#803351] dark:border-[#efb4c8]/30 dark:bg-[#efb4c8]/12 dark:text-[#f5c7d7]"
    : "border-[#b5812f]/28 bg-[#e6b87a]/14 text-[#745016] dark:border-[#e6b87a]/30 dark:bg-[#e6b87a]/14 dark:text-[#f2d39f]";

  // Show the newest unseen ripple (or most recent ripple within 8 hours if not locally dismissed)
  const activeRipple = companion.ripples.find((r) => {
    if (dismissedRippleIds.includes(r.id)) return false;
    if (!r.seen) return true;
    const ageMs = nowMs - new Date(r.createdAt).getTime();
    return Number.isFinite(ageMs) && ageMs < 8 * 3600_000;
  });

  const handleSend = async (textOverride?: string) => {
    const msg = textOverride !== undefined ? textOverride : draft;
    const ok = await companion.sendRipple(msg);
    if (ok) {
      setDraft("");
      setComposerOpen(false);
    }
  };

  const handleDismissRipple = (id: number) => {
    setDismissedRippleIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    void companion.acknowledgeRipples(id);
  };

  const statusText = partner.isFocusing
    ? selfRunning
      ? `Focusing with ${partnerName}${remaining ? ` · ${remaining}` : ""}`
      : `${partnerName} is in the pond${remaining ? ` · ${remaining}` : ""}`
    : lastSwam
      ? `${partnerName} · swam ${lastSwam}`
      : `Shared pond with ${partnerName}`;

  return (
    <div className="mt-2.5 flex w-full flex-col gap-2">
      {/* One-time welcome card: "Same water, different skies" */}
      <AnimatePresence initial={false}>
        {!companion.welcomeSeen && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, height: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="overflow-hidden rounded-xl border border-primary/25 bg-card px-3 py-2.5 text-left shadow-xs"
          >
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 rounded-lg bg-primary/10 px-1.5 py-1">
                <TwinKoiMark />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold tracking-tight text-foreground">
                  Same water, different skies
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                  {isAtiye
                    ? "Whenever Erfan focuses, his frost-gold koi swims right into your pond. Tap Ripple anytime to send a quiet wave across the distance."
                    : "Whenever Atiye focuses, her pearl-butterfly koi swims right into your pond. Tap Ripple anytime to send a quiet wave across the distance."}
                </p>
                <button
                  type="button"
                  onClick={() => void companion.dismissWelcome()}
                  className="mt-2 inline-flex items-center rounded-md bg-primary/12 px-2.5 py-1 text-[11px] font-medium text-[#235670] transition-colors hover:bg-primary/20 dark:bg-primary/18 dark:text-primary dark:hover:bg-primary/25"
                >
                  Keep swimming
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Incoming ripple & whisper from partner */}
      <AnimatePresence initial={false}>
        {activeRipple && (
          <motion.div
            key={activeRipple.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-left ${accentBadge}`}
          >
            <button
              type="button"
              onClick={() => {
                companion.replayPartnerRipple();
                if (!activeRipple.seen) {
                  void companion.acknowledgeRipples(activeRipple.id);
                }
              }}
              title="Replay ripple in pond"
              aria-label="Replay ripple in pond"
              className="mt-0.5 shrink-0 rounded-md p-0.5 opacity-85 transition-opacity hover:opacity-100"
            >
              <Waves className="h-3.5 w-3.5" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10px] font-medium opacity-85">
                <span>{activeRipple.fromName} sent a ripple</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatRelativeAgo(activeRipple.createdAt, nowMs)}</span>
              </div>
              {activeRipple.message && (
                <p className="mt-0.5 text-xs font-medium leading-snug text-foreground">
                  “{activeRipple.message}”
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => handleDismissRipple(activeRipple.id)}
              aria-label="Dismiss ripple note"
              className="shrink-0 rounded p-0.5 opacity-70 transition-opacity hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quiet status strip + Ripple trigger */}
      <div className="flex items-center justify-between gap-2 rounded-full border border-border/70 bg-secondary/50 px-2.5 py-1 text-[11px]">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
              partner.isFocusing
                ? `${accentDot} animate-pulse`
                : "bg-muted-foreground/45"
            }`}
            aria-hidden="true"
          />
          <span className="truncate font-medium tabular-nums text-foreground/85">
            {statusText}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            companion.clearRippleError();
            setComposerOpen((o) => !o);
          }}
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
            composerOpen
              ? "bg-primary/15 text-[#235670] dark:text-primary"
              : "text-muted-foreground hover:bg-background/80 hover:text-foreground"
          }`}
          aria-expanded={composerOpen}
          aria-label={`Send a ripple to ${partnerName}`}
        >
          {companion.justSentRipple ? (
            <>
              <Check className="h-3 w-3 text-[#2f6f8f] dark:text-primary" />
              <span>Sent</span>
            </>
          ) : (
            <>
              <Waves className="h-3 w-3" />
              <span>Ripple</span>
            </>
          )}
        </button>
      </div>

      {/* Collapsible Ripple & Whisper composer */}
      <AnimatePresence initial={false}>
        {composerOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="rounded-xl border border-border/70 bg-card/80 p-2.5 text-left">
              <div className="flex flex-wrap gap-1">
                {WHISPER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={companion.sendingRipple}
                    onClick={() => void handleSend(preset)}
                    className="rounded-full border border-border/70 bg-background/80 px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-foreground disabled:opacity-50"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSend();
                }}
                className="mt-2 flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value.slice(0, 120))}
                  placeholder="Optional quiet whisper..."
                  maxLength={120}
                  className="h-7 min-w-0 flex-1 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/50 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={companion.sendingRipple}
                  title={draft.trim() ? "Send ripple with whisper" : "Send a silent ripple"}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-primary px-2.5 text-[11px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <Send className="h-3 w-3" />
                  <span>{draft.trim() ? "Send" : "Wave"}</span>
                </button>
              </form>
              {companion.rippleError && (
                <p className="mt-1.5 text-[10px] text-destructive">{companion.rippleError}</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
