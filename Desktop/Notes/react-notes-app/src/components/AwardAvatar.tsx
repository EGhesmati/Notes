import {
  Anchor,
  Award,
  Calendar,
  CheckCircle2,
  Compass,
  Crown,
  Droplets,
  Feather,
  Flame,
  Gem,
  Layers,
  Mountain,
  Orbit,
  Shield,
  Sparkles,
  Sun,
  Target,
  Trophy,
  Waves,
  Zap,
} from "lucide-react";
import { TIER_STYLES, type AwardDefinition, type KoiUnlockDefinition } from "@/lib/awards";
import { cn } from "@/lib/utils";

/** Maps an award's icon identifier to its crisp Lucide icon component. */
export function AwardIcon({
  icon,
  className = "h-4 w-4",
}: {
  icon: AwardDefinition["icon"];
  className?: string;
}) {
  switch (icon) {
    case "droplets":
      return <Droplets className={className} />;
    case "waves":
      return <Waves className={className} />;
    case "compass":
      return <Compass className={className} />;
    case "flame":
      return <Flame className={className} />;
    case "crown":
      return <Crown className={className} />;
    case "anchor":
      return <Anchor className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    case "feather":
      return <Feather className={className} />;
    case "check-circle":
      return <CheckCircle2 className={className} />;
    case "layers":
      return <Layers className={className} />;
    case "sun":
      return <Sun className={className} />;
    case "mountain":
      return <Mountain className={className} />;
    case "trophy":
      return <Trophy className={className} />;
    case "shield":
      return <Shield className={className} />;
    case "zap":
      return <Zap className={className} />;
    case "calendar":
      return <Calendar className={className} />;
    case "target":
      return <Target className={className} />;
    case "gem":
      return <Gem className={className} />;
    case "orbit":
      return <Orbit className={className} />;
    case "award":
    default:
      return <Award className={className} />;
  }
}

/** Calm, WCAG-AA pill for an equipped user badge. */
export function EquippedBadgePill({
  award,
  compact = false,
  className,
}: {
  award: AwardDefinition;
  compact?: boolean;
  className?: string;
}) {
  const tier = TIER_STYLES[award.tier];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full font-medium leading-none",
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-[11px]",
        tier.pill,
        className,
      )}
    >
      <AwardIcon icon={award.icon} className={compact ? "h-2.5 w-2.5 shrink-0" : "h-3 w-3 shrink-0"} />
      <span className="truncate">{award.badgeLabel}</span>
    </span>
  );
}

/**
 * Authored minimalist Nord & Koi vector SVG avatars.
 * Every avatar uses consistent 1.5–1.8px stroke geometry and calm Nord tones.
 */
export function AwardAvatar({
  avatarId,
  size = 24,
  className,
}: {
  avatarId: string;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("shrink-0 rounded-full", className)}
    >
      {avatarId === "terracotta-koi" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#dcebf2" stroke="#2f6f8f" strokeOpacity="0.28" strokeWidth="1.5" />
          <path d="M5 23C10 20.5 14 25 19 22.5C24 20 27 23.5 31 22" stroke="#476e91" strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round" />
          {/* Side-profile terracotta koi */}
          <path d="M11 18L7.5 14.2C8.4 16.4 8.4 19.6 7.5 21.8L11 18Z" fill="#ebb096" />
          <path d="M27.2 18C27.2 14.7 22.5 13 17.6 13.5C14.1 13.9 11.4 16.2 10.6 18C11.4 19.8 14.1 22.1 17.6 22.5C22.5 23 27.2 21.3 27.2 18Z" fill="#d98a6c" />
          <path d="M24.8 19.3C22.2 21.5 16.8 21.7 13.2 19.6C16.5 20.3 21.3 20.1 24.8 19.3Z" fill="#f7e3d4" />
          <circle cx="23.4" cy="17.1" r="1.25" fill="#2e3440" />
          <circle cx="23.8" cy="16.7" r="0.45" fill="#ffffff" />
        </>
      ) : avatarId === "compass-rose" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#e2ecf2" stroke="#2f6f8f" strokeOpacity="0.3" strokeWidth="1.5" />
          <circle cx="18" cy="18" r="11" stroke="#2f6f8f" strokeOpacity="0.28" strokeWidth="1.25" />
          <path d="M18 7.5L20.8 15.2L28.5 18L20.8 20.8L18 28.5L15.2 20.8L7.5 18L15.2 15.2L18 7.5Z" fill="#2f6f8f" fillOpacity="0.18" stroke="#2f6f8f" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M18 9.2L19.9 16.1L18 18L16.1 16.1L18 9.2Z" fill="#2f6f8f" />
          <circle cx="18" cy="18" r="2" fill="#f8fafc" stroke="#2f6f8f" strokeWidth="1.4" />
        </>
      ) : avatarId === "aurora-flame" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#f3eadc" stroke="#9e7023" strokeOpacity="0.32" strokeWidth="1.5" />
          <path d="M18.6 8.5C18.6 8.5 25.5 13.8 25.5 20C25.5 24.2 22.1 27.5 18 27.5C13.9 27.5 10.5 24.2 10.5 20C10.5 16.7 12.6 13.8 14.3 12.2C14.1 14.4 15.4 15.6 16.2 15.9C15.8 12.9 17.2 10.2 18.6 8.5Z" fill="#d98a6c" />
          <path d="M18 15.5C18 15.5 21.6 18.3 21.6 21.6C21.6 23.8 20 25.4 18 25.4C16 25.4 14.4 23.8 14.4 21.6C14.4 19.6 16.1 17.3 18 15.5Z" fill="#f2d1a0" />
        </>
      ) : avatarId === "glacial-pine" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#e1ece7" stroke="#3b6e52" strokeOpacity="0.3" strokeWidth="1.5" />
          <path d="M18 7.5L24.5 16.2H20.8L25.8 23.4H10.2L15.2 16.2H11.5L18 7.5Z" fill="#467356" />
          <path d="M18 7.5L24.5 16.2H18V7.5Z" fill="#639475" fillOpacity="0.55" />
          <rect x="16.6" y="23.4" width="2.8" height="4.8" rx="1" fill="#6b523e" />
        </>
      ) : avatarId === "golden-lantern" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#253042" stroke="#ebcb8b" strokeOpacity="0.4" strokeWidth="1.5" />
          <circle cx="18" cy="18.5" r="8.5" fill="#ebcb8b" fillOpacity="0.16" />
          <path d="M14.5 11.5H21.5M15.5 25.5H20.5" stroke="#ebcb8b" strokeWidth="1.5" strokeLinecap="round" />
          <rect x="13" y="13.5" width="10" height="10" rx="4.5" fill="#ebcb8b" fillOpacity="0.28" stroke="#ebcb8b" strokeWidth="1.4" />
          <path d="M18 15.6C19.3 17.1 19.9 18.2 19.9 19.4C19.9 20.5 19 21.4 18 21.4C17 21.4 16.1 20.5 16.1 19.4C16.1 18.2 16.7 17.1 18 15.6Z" fill="#fff2cc" />
          <path d="M18 8.5V11.5" stroke="#ebcb8b" strokeWidth="1.4" strokeLinecap="round" />
        </>
      ) : avatarId === "northern-crown" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#2b2638" stroke="#b48ead" strokeOpacity="0.45" strokeWidth="1.5" />
          <path d="M9.5 23.5L11.2 13.8L15.4 17.8L18 11.2L20.6 17.8L24.8 13.8L26.5 23.5H9.5Z" fill="#b48ead" fillOpacity="0.34" stroke="#d8bfd3" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="18" cy="10.2" r="1.4" fill="#ebcb8b" />
          <circle cx="10.8" cy="12.8" r="1.15" fill="#88c0d0" />
          <circle cx="25.2" cy="12.8" r="1.15" fill="#88c0d0" />
        </>
      ) : avatarId === "morning-dew" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#dfeee9" stroke="#3b756b" strokeOpacity="0.3" strokeWidth="1.5" />
          <path d="M10.5 24.5C11.5 16.5 17.5 11.2 25.5 10.5C24.8 18.5 19.5 24.5 10.5 24.5Z" fill="#5e9688" fillOpacity="0.88" />
          <path d="M11 24.2L22 13.8" stroke="#e4f3ee" strokeWidth="1.35" strokeLinecap="round" />
          <circle cx="21.5" cy="22.5" r="3.2" fill="#88c0d0" stroke="#f8fafc" strokeWidth="1.1" />
          <circle cx="20.6" cy="21.5" r="0.85" fill="#ffffff" />
        </>
      ) : avatarId === "paper-boat" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#dcebf2" stroke="#2f6f8f" strokeOpacity="0.3" strokeWidth="1.5" />
          <path d="M7.5 24.5C11 22.8 14.5 25.8 18 24.1C21.5 22.4 25 25.4 28.5 23.8" stroke="#476e91" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M18 9.2L24.5 19.2H18V9.2Z" fill="#f8fafc" stroke="#2f6f8f" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M18 11.2L12.5 19.2H18V11.2Z" fill="#88c0d0" stroke="#2f6f8f" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M10 19.4H26L23.2 23H12.8L10 19.4Z" fill="#2f6f8f" />
        </>
      ) : avatarId === "aurora-whale" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#223042" stroke="#88c0d0" strokeOpacity="0.38" strokeWidth="1.5" />
          <path d="M7 13.5C12.5 9.2 23.5 9.2 29 13.5" stroke="#8fbcbb" strokeOpacity="0.6" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M9.5 21.5C9.5 16.5 14.2 14.5 19.8 15.2C23.8 15.7 26.2 18.2 26.5 20.6C24.2 22.4 20.2 23.2 15.8 22.6L11.5 24.8L12.2 21.8L8.8 20.4L11.8 19.8C10.4 20.3 9.5 20.9 9.5 21.5Z" fill="#81a1c1" />
          <path d="M16.5 21.8C19.8 22.6 23.2 22.2 25.6 20.6C22.6 20.8 19.2 20.8 16.5 21.8Z" fill="#d8dee9" />
          <circle cx="22.8" cy="18.3" r="1" fill="#1d232d" />
        </>
      ) : avatarId === "silver-fox" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#f1eae3" stroke="#b55a3c" strokeOpacity="0.28" strokeWidth="1.5" />
          <path d="M11 11.2L15.4 15.2L11.4 17.6L11 11.2Z" fill="#d98a6c" />
          <path d="M25 11.2L20.6 15.2L24.6 17.6L25 11.2Z" fill="#d98a6c" />
          <path d="M11.2 16.6C11.2 14.5 14.2 13.4 18 13.4C21.8 13.4 24.8 14.5 24.8 16.6L18 25.4L11.2 16.6Z" fill="#d98a6c" />
          <path d="M12.2 18L18 25.4L15.8 19.6L12.2 18Z" fill="#f8fafc" />
          <path d="M23.8 18L18 25.4L20.2 19.6L23.8 18Z" fill="#f8fafc" />
          <circle cx="15.3" cy="18.2" r="1.15" fill="#2e3440" />
          <circle cx="20.7" cy="18.2" r="1.15" fill="#2e3440" />
          <circle cx="18" cy="24.2" r="1.35" fill="#2e3440" />
        </>
      ) : avatarId === "glacier-owl" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#222a38" stroke="#a7b4c6" strokeOpacity="0.38" strokeWidth="1.5" />
          <path d="M12 12.2L14.8 14.4C15.8 13.9 16.9 13.6 18 13.6C19.1 13.6 20.2 13.9 21.2 14.4L24 12.2L23.6 16.4C24.5 17.8 25 19.4 25 21.2C25 24.8 21.9 27.2 18 27.2C14.1 27.2 11 24.8 11 21.2C11 19.4 11.5 17.8 12.4 16.4L12 12.2Z" fill="#d8dee9" />
          <circle cx="15.2" cy="18.6" r="2.6" fill="#242b36" />
          <circle cx="20.8" cy="18.6" r="2.6" fill="#242b36" />
          <circle cx="15.2" cy="18.6" r="1.35" fill="#ebcb8b" />
          <circle cx="20.8" cy="18.6" r="1.35" fill="#ebcb8b" />
          <path d="M18 19.8L19.4 22L18 23.2L16.6 22L18 19.8Z" fill="#d98a6c" />
        </>
      ) : avatarId === "nordic-sun" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#2a2836" stroke="#ebcb8b" strokeOpacity="0.45" strokeWidth="1.5" />
          <circle cx="18" cy="15.5" r="5.6" fill="#ebcb8b" />
          <circle cx="18" cy="15.5" r="8.2" stroke="#ebcb8b" strokeOpacity="0.35" strokeWidth="1.25" strokeDasharray="2.5 2.5" />
          <path d="M6.5 25.5L13.5 17.8L18.2 22.5L22.8 18.6L29.5 25.5H6.5Z" fill="#4c5d78" />
          <path d="M13.5 17.8L16 20.3L13.5 21L11.6 19.8L13.5 17.8Z" fill="#eceff4" fillOpacity="0.82" />
        </>
      ) : avatarId === "celestial-stag" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#231f33" stroke="#b48ead" strokeOpacity="0.45" strokeWidth="1.5" />
          <circle cx="11.5" cy="10.5" r="0.9" fill="#ebcb8b" />
          <circle cx="25" cy="11.5" r="1.1" fill="#88c0d0" />
          <path d="M14.5 16.5L11 11.2M13 14.2L10.5 14M13.6 12.6L14.2 10" stroke="#d8bfd3" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M21.5 16.5L25 11.2M23 14.2L25.5 14M22.4 12.6L21.8 10" stroke="#d8bfd3" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M14.5 16.5H21.5L20.5 22.2L18 26.2L15.5 22.2L14.5 16.5Z" fill="#eceff4" fillOpacity="0.92" />
          <circle cx="18" cy="24.8" r="1" fill="#231f33" />
        </>
      ) : avatarId === "midnight-lotus" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#1e2f38" stroke="#8fbcbb" strokeOpacity="0.42" strokeWidth="1.5" />
          <path d="M8.5 24.5C12.5 23.2 23.5 23.2 27.5 24.5" stroke="#88c0d0" strokeOpacity="0.55" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M18 10.5C20.6 13.8 21.2 18.2 18 22.2C14.8 18.2 15.4 13.8 18 10.5Z" fill="#eceff4" />
          <path d="M18 22.2C13.8 21.4 11.2 18.2 10.8 14.5C14.2 15.2 16.8 17.8 18 22.2Z" fill="#8fbcbb" fillOpacity="0.88" />
          <path d="M18 22.2C22.2 21.4 24.8 18.2 25.2 14.5C21.8 15.2 19.2 17.8 18 22.2Z" fill="#8fbcbb" fillOpacity="0.88" />
        </>
      ) : avatarId === "starlight-crane" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#1f2c3d" stroke="#8fbcbb" strokeOpacity="0.42" strokeWidth="1.5" />
          <circle cx="25.5" cy="11.5" r="1.2" fill="#ebcb8b" />
          <circle cx="11" cy="12" r="0.9" fill="#88c0d0" />
          <path d="M8.5 21.5L17.5 17L26.5 13L21.5 20.5L26 24.5L16.5 21.2L8.5 21.5Z" fill="#eceff4" fillOpacity="0.9" />
          <path d="M17.5 17L13.5 10.5L19.5 15.2L17.5 17Z" fill="#8fbcbb" />
        </>
      ) : avatarId === "obsidian-monolith" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#1d2633" stroke="#88c0d0" strokeOpacity="0.4" strokeWidth="1.5" />
          <path d="M13 27.2L14.5 10.2L18 7.8L21.5 10.2L23 27.2H13Z" fill="#324154" stroke="#88c0d0" strokeOpacity="0.5" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M18 7.8L21.5 10.2L23 27.2H18V7.8Z" fill="#465a73" fillOpacity="0.7" />
          <path d="M18 11.5V23.5" stroke="#ebcb8b" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="18" cy="11.5" r="1.4" fill="#fff2cc" />
        </>
      ) : avatarId === "glacial-peak" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#213142" stroke="#88c0d0" strokeOpacity="0.42" strokeWidth="1.5" />
          <circle cx="24.5" cy="11.5" r="2.2" fill="#ebcb8b" fillOpacity="0.88" />
          <path d="M6.5 25.5L14.2 12.2L20.5 22.4L23.8 16.8L29.5 25.5H6.5Z" fill="#4c6b88" />
          <path d="M14.2 12.2L17.3 17.5L14.8 16.6L12.6 18.2L10.8 17.4L14.2 12.2Z" fill="#eceff4" />
          <path d="M23.8 16.8L26.2 20.6L23.9 19.9L22.1 20.9L23.8 16.8Z" fill="#d8dee9" />
          <path d="M9.5 27.8H26.5" stroke="#88c0d0" strokeOpacity="0.55" strokeWidth="1.3" strokeLinecap="round" />
        </>
      ) : avatarId === "frost-phoenix" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#2a2232" stroke="#e39b7e" strokeOpacity="0.44" strokeWidth="1.5" />
          <path d="M18 22.8C13.5 21.8 9.2 18.5 8.2 13.4C11.4 14.4 14.2 16 16.8 18.6L18 11.2L19.2 18.6C21.8 16 24.6 14.4 27.8 13.4C26.8 18.5 22.5 21.8 18 22.8Z" fill="#d98a6c" />
          <path d="M18 20.6C15.2 19.6 12.6 17.6 11.4 14.6C13.8 15.6 16 17.1 18 19.2C20 17.1 22.2 15.6 24.6 14.6C23.4 17.6 20.8 19.6 18 20.6Z" fill="#ebcb8b" fillOpacity="0.88" />
          <path d="M18 22.8L16 27.2L18 25.8L20 27.2L18 22.8Z" fill="#88c0d0" />
          <circle cx="18" cy="10.2" r="1.25" fill="#eceff4" />
        </>
      ) : avatarId === "fjord-lighthouse" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#223244" stroke="#ebcb8b" strokeOpacity="0.4" strokeWidth="1.5" />
          <path d="M18 13.2L6.5 10.2V16.2L18 13.2Z" fill="#ebcb8b" fillOpacity="0.24" />
          <path d="M18 13.2L29.5 10.2V16.2L18 13.2Z" fill="#ebcb8b" fillOpacity="0.24" />
          <path d="M15.6 15.2H20.4L21.6 25.5H14.4L15.6 15.2Z" fill="#eceff4" />
          <path d="M15.1 19.2H20.9L21.2 21.6H14.8L15.1 19.2Z" fill="#c95a46" />
          <rect x="16" y="11.5" width="4" height="3.7" rx="0.8" fill="#ebcb8b" />
          <path d="M15 11.5L18 8.8L21 11.5H15Z" fill="#c95a46" />
          <path d="M8.5 26.2C12 24.8 15 27.2 18 25.8C21 24.4 24 26.8 27.5 25.5" stroke="#88c0d0" strokeOpacity="0.6" strokeWidth="1.35" strokeLinecap="round" />
        </>
      ) : avatarId === "aurora-crown" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#241e2e" stroke="#e07b72" strokeOpacity="0.48" strokeWidth="1.5" />
          <path d="M7.5 13.5C12.5 8.5 23.5 8.5 28.5 13.5" stroke="#8fbcbb" strokeOpacity="0.68" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M10.2 15.2C14.2 11.6 21.8 11.6 25.8 15.2" stroke="#b48ead" strokeOpacity="0.58" strokeWidth="1.35" strokeLinecap="round" />
          <path d="M9.5 25L11.4 16.5L15.4 20.2L18 13.6L20.6 20.2L24.6 16.5L26.5 25H9.5Z" fill="#ebcb8b" fillOpacity="0.32" stroke="#ebcb8b" strokeWidth="1.45" strokeLinejoin="round" />
          <circle cx="18" cy="21.4" r="1.55" fill="#e07b72" />
          <circle cx="18" cy="12.2" r="1.2" fill="#eceff4" />
        </>
      ) : avatarId === "starlight-astrolabe" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#20253a" stroke="#b48ead" strokeOpacity="0.44" strokeWidth="1.5" />
          <circle cx="18" cy="18" r="10.5" stroke="#ebcb8b" strokeOpacity="0.72" strokeWidth="1.3" />
          <ellipse cx="18" cy="18" rx="10.5" ry="4.5" transform="rotate(-30 18 18)" stroke="#88c0d0" strokeOpacity="0.72" strokeWidth="1.2" />
          <ellipse cx="18" cy="18" rx="10.5" ry="4.5" transform="rotate(30 18 18)" stroke="#b48ead" strokeOpacity="0.65" strokeWidth="1.2" />
          <path d="M18 14L19.4 16.6L22 18L19.4 19.4L18 22L16.6 19.4L14 18L16.6 16.6L18 14Z" fill="#eceff4" />
          <circle cx="18" cy="7.5" r="1.1" fill="#ebcb8b" />
          <circle cx="18" cy="28.5" r="1.1" fill="#ebcb8b" />
        </>
      ) : avatarId === "solar-eclipse" ? (
        <>
          <circle cx="18" cy="18" r="17" fill="#1d1c29" stroke="#e07b72" strokeOpacity="0.5" strokeWidth="1.5" />
          <circle cx="18" cy="18" r="9.4" fill="#e07b72" fillOpacity="0.22" />
          <circle cx="18" cy="18" r="7.4" stroke="#ebcb8b" strokeWidth="1.7" />
          <circle cx="18" cy="18" r="6.2" fill="#1d1c29" />
          <path d="M18 7.6V9.4M18 26.6V28.4M7.6 18H9.4M26.6 18H28.4" stroke="#e07b72" strokeWidth="1.35" strokeLinecap="round" />
          <circle cx="10.8" cy="10.8" r="0.9" fill="#eceff4" />
          <circle cx="25.6" cy="11.2" r="1.05" fill="#88c0d0" />
          <circle cx="24.8" cy="25.4" r="0.85" fill="#ebcb8b" />
        </>
      ) : (
        /* Default: fjord-drop */
        <>
          <circle cx="18" cy="18" r="17" fill="#e2edf3" stroke="#2f6f8f" strokeOpacity="0.28" strokeWidth="1.5" />
          <path d="M18 8.2C18 8.2 25 16.1 25 20.8C25 24.7 21.9 27.8 18 27.8C14.1 27.8 11 24.7 11 20.8C11 16.1 18 8.2 18 8.2Z" fill="#2f6f8f" fillOpacity="0.86" />
          <path d="M14.7 21.2C14.7 23.1 16.1 24.6 17.9 24.8" stroke="#e5f4f8" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

/** Side-profile koi preview SVG matching PixiWater's gentle koi silhouette. */
export function KoiPreviewSvg({
  koi,
  locked = false,
}: {
  koi: KoiUnlockDefinition;
  locked?: boolean;
}) {
  const body = locked ? "#8b98a8" : koi.hexBody;
  const fin = locked ? "#a4b0be" : koi.hexFin;
  const belly = locked ? "#cbd5e1" : koi.hexBelly;
  const spot = locked ? "#6b7785" : koi.hexSpot;
  const isButterfly = koi.markings === "butterfly" || koi.markings === "tancho";
  const isShimmer = koi.markings === "shimmer";
  const isTancho = koi.markings === "tancho";
  return (
    <svg
      width="56"
      height="32"
      viewBox="0 0 56 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={locked ? "opacity-55" : ""}
    >
      {!locked && isShimmer && (
        <ellipse cx="30" cy="16" rx="22" ry="11" fill={belly} fillOpacity="0.22" />
      )}
      {/* Silk veil tail (extra long flowing ribbons for butterfly species) */}
      <path
        d={
          isButterfly
            ? "M18 16C11.5 8.5 5 7 2.5 12.2C6.5 14 11 15.2 18 16Z"
            : "M17 16C12 10.5 7 9.5 5 13.5C8 14.8 11.5 15.5 17 16Z"
        }
        fill={fin}
        fillOpacity="0.76"
      />
      <path
        d={
          isButterfly
            ? "M18 16C11.5 23.5 5 25 2.5 19.8C6.5 18 11 16.8 18 16Z"
            : "M17 16C12 21.5 7 22.5 5 18.5C8 17.2 11.5 16.5 17 16Z"
        }
        fill={fin}
        fillOpacity="0.66"
      />
      {/* Dorsal fin */}
      <path d="M32 10.5C28 6.8 21.5 7.5 18.5 13C23 11.6 28 11.2 32 10.5Z" fill={fin} fillOpacity="0.66" />
      {/* Rounded koi body */}
      <path d="M49 16C49 10.6 40.5 8.5 31.5 9.6C24.5 10.5 19.5 13.4 16.5 16C19.5 18.6 24.5 21.5 31.5 22.4C40.5 23.5 49 21.4 49 16Z" fill={body} />
      {/* Kohaku / Tancho / Spirit markings */}
      {spot && isTancho ? (
        <ellipse cx="40.2" cy="12.3" rx="3.2" ry="2.2" fill={spot} fillOpacity="0.92" />
      ) : spot ? (
        <>
          <ellipse cx="36" cy="13.2" rx="4.2" ry="2.4" fill={spot} fillOpacity={koi.markings === "kohaku" ? 0.85 : 0.45} />
          <ellipse cx="26" cy="14" rx="3.4" ry="2" fill={spot} fillOpacity={koi.markings === "kohaku" ? 0.78 : 0.4} />
        </>
      ) : null}
      {/* Cream belly glow */}
      <path d="M45 18.2C40.5 21.6 31.5 21.9 24.5 19.2C30.5 20.1 38.5 19.7 45 18.2Z" fill={belly} fillOpacity="0.78" />
      {/* Eye */}
      <circle cx="42.5" cy="14.5" r="1.7" fill="#2e3440" />
      <circle cx="43.1" cy="14" r="0.6" fill="#ffffff" />
    </svg>
  );
}
