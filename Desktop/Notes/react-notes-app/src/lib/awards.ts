import type { NoteItem } from "@/types";
import type { PomoStat } from "@/hooks/use-pomodoro-stats";
import { calculateStreak, todaysFocus } from "@/hooks/use-pomodoro-stats";

export type AwardCategory = "focus" | "rhythm" | "notes";
export type AwardTier = "frost" | "glacial" | "aurora";

export const TIER_STYLES: Record<
  AwardTier,
  { surface: string; ink: string; pill: string; label: string }
> = {
  frost: {
    surface: "bg-[#2f6f8f]/12 border-[#2f6f8f]/25 dark:bg-[#88c0d0]/14 dark:border-[#88c0d0]/28",
    ink: "text-[#235670] dark:text-[#9bd0df]",
    pill: "bg-[#2f6f8f]/12 text-[#235670] dark:bg-[#88c0d0]/16 dark:text-[#9bd0df]",
    label: "Frost",
  },
  glacial: {
    surface: "bg-[#9e7023]/12 border-[#9e7023]/28 dark:bg-[#ebcb8b]/14 dark:border-[#ebcb8b]/28",
    ink: "text-[#7d5717] dark:text-[#f0d6a1]",
    pill: "bg-[#9e7023]/12 text-[#7d5717] dark:bg-[#ebcb8b]/16 dark:text-[#f0d6a1]",
    label: "Glacial",
  },
  aurora: {
    surface: "bg-[#73537d]/14 border-[#73537d]/28 dark:bg-[#b48ead]/16 dark:border-[#b48ead]/30",
    ink: "text-[#5c3e66] dark:text-[#d1b4cc]",
    pill: "bg-[#73537d]/14 text-[#5c3e66] dark:bg-[#b48ead]/18 dark:text-[#d1b4cc]",
    label: "Aurora",
  },
};

export interface AwardMetrics {
  focusSessions: number;
  focusMinutes: number;
  linkedFocusSessions: number;
  streakDays: number;
  todayFocusMinutes: number;
  dailyGoalMinutes: number;
  dailyGoalReached: boolean;
  totalNotes: number;
  completedNotes: number;
  uniqueTags: number;
}

export interface AwardDefinition {
  id: string;
  title: string;
  badgeLabel: string;
  description: string;
  category: AwardCategory;
  tier: AwardTier;
  icon:
    | "droplets"
    | "waves"
    | "compass"
    | "flame"
    | "crown"
    | "anchor"
    | "sparkles"
    | "feather"
    | "check-circle"
    | "layers"
    | "sun"
    | "award";
  unlocksAvatarId?: string;
  unlocksKoiId?: string;
  unlocksPondThemeId?: string;
  progress: (m: AwardMetrics) => { current: number; target: number; unit: string };
}

export interface AvatarDefinition {
  id: string;
  name: string;
  subtitle: string;
  requiredAwardId?: string;
  requiredMinutes?: number;
  accentLight: string;
  accentDark: string;
}

export type KoiMarkingStyle = "classic" | "kohaku" | "butterfly" | "shimmer";

export interface KoiUnlockDefinition {
  id: string;
  name: string;
  subtitle: string;
  requiredAwardIds: readonly string[];
  requiredMinutes?: number;
  markings: KoiMarkingStyle;
  lane: number;
  size: number;
  frac: number;
  speed: number;
  phase: number;
  alpha: number;
  palette: {
    body: number;
    belly: number;
    fin: number;
    highlight: number;
    eye: number;
    spot?: number;
  };
  hexBody: string;
  hexFin: string;
  hexBelly: string;
  hexSpot?: string;
}

export interface KoiGrowthStage {
  level: 1 | 2 | 3 | 4;
  id: "hatchling" | "young" | "flowing" | "elder";
  name: string;
  subtitle: string;
  minMinutes: number;
  scaleMod: number;
  tailMod: number;
  shimmer: boolean;
}

export const MAX_ACTIVE_KOI = 5;

export const KOI_GROWTH_STAGES: readonly KoiGrowthStage[] = [
  {
    level: 1,
    id: "hatchling",
    name: "Hatchling",
    subtitle: "Small, nimble koi settling into calm water",
    minMinutes: 0,
    scaleMod: 0.84,
    tailMod: 0.88,
    shimmer: false,
  },
  {
    level: 2,
    id: "young",
    name: "Young Koi",
    subtitle: "Full silhouette and gentle silk veil tail",
    minMinutes: 60,
    scaleMod: 0.96,
    tailMod: 1.0,
    shimmer: false,
  },
  {
    level: 3,
    id: "flowing",
    name: "Flowing Koi",
    subtitle: "Graceful ribbon fins with pearlescent sheen",
    minMinutes: 300,
    scaleMod: 1.06,
    tailMod: 1.18,
    shimmer: false,
  },
  {
    level: 4,
    id: "elder",
    name: "Elder Spirit",
    subtitle: "Unhurried elder koi with soft frost-gold glow",
    minMinutes: 1500,
    scaleMod: 1.15,
    tailMod: 1.32,
    shimmer: true,
  },
] as const;

export function getKoiGrowthStage(focusMinutes: number): {
  stage: KoiGrowthStage;
  nextStage: KoiGrowthStage | null;
  remainingMinutes: number;
  progressPct: number;
} {
  let idx = 0;
  for (let i = 0; i < KOI_GROWTH_STAGES.length; i++) {
    if (focusMinutes >= KOI_GROWTH_STAGES[i].minMinutes) idx = i;
  }
  const stage = KOI_GROWTH_STAGES[idx];
  const nextStage = KOI_GROWTH_STAGES[idx + 1] ?? null;
  if (!nextStage) {
    return { stage, nextStage: null, remainingMinutes: 0, progressPct: 100 };
  }
  const span = Math.max(1, nextStage.minMinutes - stage.minMinutes);
  const into = Math.max(0, focusMinutes - stage.minMinutes);
  return {
    stage,
    nextStage,
    remainingMinutes: Math.max(0, nextStage.minMinutes - focusMinutes),
    progressPct: Math.min(100, Math.round((into / span) * 100)),
  };
}

export interface PondThemeDefinition {
  id: string;
  name: string;
  subtitle: string;
  requiredAwardId?: string;
  /** RGBA floats [0..1] for PixiWater shader surface (uColorA) and depth (uColorB) */
  colorA: [number, number, number, number];
  colorB: [number, number, number, number];
  swatchTop: string;
  swatchBottom: string;
}

export const AWARD_CATALOG: readonly AwardDefinition[] = [
  {
    id: "first-ripple",
    title: "First Ripple",
    badgeLabel: "First Ripple",
    description: "Complete your first focus session in the koi vessel.",
    category: "focus",
    tier: "frost",
    icon: "droplets",
    unlocksAvatarId: "terracotta-koi",
    unlocksKoiId: "amber-fry",
    progress: (m) => ({ current: Math.min(m.focusSessions, 1), target: 1, unit: "session" }),
  },
  {
    id: "first-hour",
    title: "First Hour",
    badgeLabel: "First Hour",
    description: "Log 60 minutes of focused work to grow Young Koi & unlock Morning Dew.",
    category: "focus",
    tier: "frost",
    icon: "droplets",
    unlocksAvatarId: "morning-dew",
    progress: (m) => ({ current: Math.min(m.focusMinutes, 60), target: 60, unit: "min" }),
  },
  {
    id: "steady-current",
    title: "Steady Current",
    badgeLabel: "Steady Current",
    description: "Complete 3 focus sessions to welcome Peach Coral Koi & river pebbles.",
    category: "focus",
    tier: "frost",
    icon: "waves",
    unlocksKoiId: "peach-coral-koi",
    progress: (m) => ({ current: Math.min(m.focusSessions, 3), target: 3, unit: "sessions" }),
  },
  {
    id: "three-hour-drift",
    title: "Three-Hour Drift",
    badgeLabel: "Fjord Sailor",
    description: "Accumulate 180 minutes (3 hours) of deep focus.",
    category: "focus",
    tier: "frost",
    icon: "waves",
    unlocksAvatarId: "paper-boat",
    unlocksKoiId: "gilded-kohaku",
    progress: (m) => ({ current: Math.min(m.focusMinutes, 180), target: 180, unit: "min" }),
  },
  {
    id: "linked-focus",
    title: "Anchored Thought",
    badgeLabel: "Anchored",
    description: "Complete 3 focus sessions linked directly to a note.",
    category: "focus",
    tier: "frost",
    icon: "anchor",
    progress: (m) => ({ current: Math.min(m.linkedFocusSessions, 3), target: 3, unit: "linked" }),
  },
  {
    id: "deep-current",
    title: "Deep Current",
    badgeLabel: "Deep Current",
    description: "Accumulate 300 minutes (5 hours) of focused deep work.",
    category: "focus",
    tier: "glacial",
    icon: "sun",
    unlocksAvatarId: "golden-lantern",
    unlocksKoiId: "nord-frost-koi",
    unlocksPondThemeId: "twilight-fjord",
    progress: (m) => ({ current: Math.min(m.focusMinutes, 300), target: 300, unit: "min" }),
  },
  {
    id: "ten-hour-basin",
    title: "Ten-Hour Basin",
    badgeLabel: "Deep Diver",
    description: "Log 600 minutes (10 hours) of total focus time across your workspace.",
    category: "focus",
    tier: "glacial",
    icon: "award",
    unlocksAvatarId: "aurora-whale",
    unlocksKoiId: "aurora-gold-koi",
    progress: (m) => ({ current: Math.min(m.focusMinutes, 600), target: 600, unit: "min" }),
  },
  {
    id: "still-waters",
    title: "Master of Stillness",
    badgeLabel: "Stillness",
    description: "Reach 1,500 minutes (25 hours) of sustained focus sessions.",
    category: "focus",
    tier: "aurora",
    icon: "sparkles",
    unlocksAvatarId: "starlight-crane",
    unlocksKoiId: "jade-fjord-koi",
    progress: (m) => ({ current: Math.min(m.focusMinutes, 1500), target: 1500, unit: "min" }),
  },
  {
    id: "fifty-hour-fjord",
    title: "Fjord Keeper",
    badgeLabel: "Fjord Keeper",
    description: "Reach 3,000 minutes (50 hours) of cumulative focus.",
    category: "focus",
    tier: "aurora",
    icon: "crown",
    unlocksAvatarId: "glacier-owl",
    unlocksKoiId: "midnight-starlight-koi",
    progress: (m) => ({ current: Math.min(m.focusMinutes, 3000), target: 3000, unit: "min" }),
  },
  {
    id: "hundred-hour-horizon",
    title: "Nordic Horizon",
    badgeLabel: "100h Horizon",
    description: "Log 6,000 minutes (100 hours) of focused work in Kousha.",
    category: "focus",
    tier: "aurora",
    icon: "sun",
    unlocksAvatarId: "nordic-sun",
    unlocksKoiId: "aurora-spirit-koi",
    progress: (m) => ({ current: Math.min(m.focusMinutes, 6000), target: 6000, unit: "min" }),
  },
  {
    id: "daily-goal-met",
    title: "Full Vessel",
    badgeLabel: "Full Vessel",
    description: "Meet your daily focus goal in a single day.",
    category: "rhythm",
    tier: "frost",
    icon: "check-circle",
    unlocksAvatarId: "midnight-lotus",
    unlocksPondThemeId: "glacial-emerald",
    progress: (m) => ({
      current: Math.min(m.todayFocusMinutes, m.dailyGoalMinutes),
      target: m.dailyGoalMinutes,
      unit: "min today",
    }),
  },
  {
    id: "three-day-rhythm",
    title: "Three-Day Rhythm",
    badgeLabel: "Steady Flame",
    description: "Focus on 3 consecutive days to build lasting momentum.",
    category: "rhythm",
    tier: "glacial",
    icon: "flame",
    unlocksAvatarId: "aurora-flame",
    unlocksKoiId: "nord-frost-koi",
    progress: (m) => ({ current: Math.min(m.streakDays, 3), target: 3, unit: "days" }),
  },
  {
    id: "seven-day-current",
    title: "Seven-Day Current",
    badgeLabel: "Unbroken",
    description: "Maintain a 7-day daily focus streak.",
    category: "rhythm",
    tier: "aurora",
    icon: "crown",
    unlocksAvatarId: "northern-crown",
    unlocksKoiId: "midnight-starlight-koi",
    unlocksPondThemeId: "amber-dawn",
    progress: (m) => ({ current: Math.min(m.streakDays, 7), target: 7, unit: "days" }),
  },
  {
    id: "first-capture",
    title: "First Ink",
    badgeLabel: "First Ink",
    description: "Capture 3 notes in your workspace.",
    category: "notes",
    tier: "frost",
    icon: "feather",
    progress: (m) => ({ current: Math.min(m.totalNotes, 3), target: 3, unit: "notes" }),
  },
  {
    id: "clear-desk",
    title: "Clear Desk",
    badgeLabel: "Clear Desk",
    description: "Check off 5 completed notes.",
    category: "notes",
    tier: "glacial",
    icon: "compass",
    unlocksAvatarId: "compass-rose",
    progress: (m) => ({ current: Math.min(m.completedNotes, 5), target: 5, unit: "done" }),
  },
  {
    id: "note-architect",
    title: "Note Architect",
    badgeLabel: "Architect",
    description: "Curate 15 notes or organize across 4 distinct #tags.",
    category: "notes",
    tier: "glacial",
    icon: "layers",
    unlocksAvatarId: "glacial-pine",
    progress: (m) => {
      if (m.uniqueTags >= 4) {
        return { current: 4, target: 4, unit: "tags" };
      }
      if (m.totalNotes / 15 >= m.uniqueTags / 4) {
        return { current: Math.min(m.totalNotes, 15), target: 15, unit: "notes" };
      }
      return { current: Math.min(m.uniqueTags, 4), target: 4, unit: "tags" };
    },
  },
] as const;

export const AVATAR_CATALOG: readonly AvatarDefinition[] = [
  {
    id: "fjord-drop",
    name: "Fjord Drop",
    subtitle: "Default Kousha crest",
    accentLight: "#2f6f8f",
    accentDark: "#88c0d0",
  },
  {
    id: "terracotta-koi",
    name: "Terracotta Koi",
    subtitle: "First focus session",
    requiredAwardId: "first-ripple",
    accentLight: "#b55a3c",
    accentDark: "#d98a6c",
  },
  {
    id: "morning-dew",
    name: "Morning Dew",
    subtitle: "60 min (1h) focus",
    requiredAwardId: "first-hour",
    requiredMinutes: 60,
    accentLight: "#3b756b",
    accentDark: "#8fbcbb",
  },
  {
    id: "paper-boat",
    name: "Fjord Sail",
    subtitle: "180 min (3h) focus",
    requiredAwardId: "three-hour-drift",
    requiredMinutes: 180,
    accentLight: "#2f6f8f",
    accentDark: "#88c0d0",
  },
  {
    id: "golden-lantern",
    name: "Golden Lantern",
    subtitle: "300 min (5h) focus",
    requiredAwardId: "deep-current",
    requiredMinutes: 300,
    accentLight: "#8a621c",
    accentDark: "#ebcb8b",
  },
  {
    id: "aurora-whale",
    name: "Aurora Whale",
    subtitle: "600 min (10h) focus",
    requiredAwardId: "ten-hour-basin",
    requiredMinutes: 600,
    accentLight: "#365c7d",
    accentDark: "#81a1c1",
  },
  {
    id: "silver-fox",
    name: "Arctic Fox",
    subtitle: "1,000 min focus",
    requiredMinutes: 1000,
    accentLight: "#a6643c",
    accentDark: "#d98a6c",
  },
  {
    id: "starlight-crane",
    name: "Starlight Crane",
    subtitle: "1,500 min (25h) focus",
    requiredAwardId: "still-waters",
    requiredMinutes: 1500,
    accentLight: "#2c5475",
    accentDark: "#8fbcbb",
  },
  {
    id: "glacier-owl",
    name: "Glacier Owl",
    subtitle: "3,000 min (50h) focus",
    requiredAwardId: "fifty-hour-fjord",
    requiredMinutes: 3000,
    accentLight: "#4c5a78",
    accentDark: "#a7b4c6",
  },
  {
    id: "nordic-sun",
    name: "Nordic Sun",
    subtitle: "6,000 min (100h) focus",
    requiredAwardId: "hundred-hour-horizon",
    requiredMinutes: 6000,
    accentLight: "#9e6820",
    accentDark: "#ebcb8b",
  },
  {
    id: "celestial-stag",
    name: "Celestial Stag",
    subtitle: "12,000 min (200h) focus",
    requiredMinutes: 12000,
    accentLight: "#5c4270",
    accentDark: "#b48ead",
  },
  {
    id: "midnight-lotus",
    name: "Frost Lotus",
    subtitle: "Daily focus goal reached",
    requiredAwardId: "daily-goal-met",
    accentLight: "#3e6e6e",
    accentDark: "#8fbcbb",
  },
  {
    id: "compass-rose",
    name: "Compass Rose",
    subtitle: "Navigator of clear desks",
    requiredAwardId: "clear-desk",
    accentLight: "#2f6f8f",
    accentDark: "#81a1c1",
  },
  {
    id: "aurora-flame",
    name: "Aurora Flame",
    subtitle: "Keeper of daily rhythm",
    requiredAwardId: "three-day-rhythm",
    accentLight: "#a66424",
    accentDark: "#e6b87a",
  },
  {
    id: "glacial-pine",
    name: "Glacial Pine",
    subtitle: "Order across many notes",
    requiredAwardId: "note-architect",
    accentLight: "#3b6e52",
    accentDark: "#a3be8c",
  },
  {
    id: "northern-crown",
    name: "Northern Crown",
    subtitle: "Seven days unbroken",
    requiredAwardId: "seven-day-current",
    accentLight: "#6a4c7d",
    accentDark: "#b48ead",
  },
] as const;

export const KOI_UNLOCKS: readonly KoiUnlockDefinition[] = [
  {
    id: "terracotta-koi",
    name: "Terracotta Koi",
    subtitle: "Starter companion — always swimming in your vessel",
    requiredAwardIds: [],
    markings: "classic",
    lane: -0.22,
    size: 0.82,
    frac: 0.48,
    speed: 0.68,
    phase: 1.1,
    alpha: 0.9,
    palette: {
      body: 0xd98a6c,
      belly: 0xf7e3d4,
      fin: 0xebb096,
      highlight: 0xfbeee4,
      eye: 0x3b4252,
    },
    hexBody: "#d98a6c",
    hexFin: "#ebb096",
    hexBelly: "#f7e3d4",
  },
  {
    id: "amber-fry",
    name: "Amber Fry",
    subtitle: "Gentle gilded cream-amber companion",
    requiredAwardIds: ["first-ripple"],
    requiredMinutes: 30,
    markings: "classic",
    lane: 0.3,
    size: 0.72,
    frac: 0.66,
    speed: 0.8,
    phase: 3.7,
    alpha: 0.84,
    palette: {
      body: 0xe6b87a,
      belly: 0xfaf0dc,
      fin: 0xf2d1a0,
      highlight: 0xfff7e8,
      eye: 0x3b4252,
    },
    hexBody: "#e6b87a",
    hexFin: "#f2d1a0",
    hexBelly: "#faf0dc",
  },
  {
    id: "peach-coral-koi",
    name: "Peach Coral Koi",
    subtitle: "Soft peach-coral swimmer with silk fins",
    requiredAwardIds: ["steady-current"],
    requiredMinutes: 90,
    markings: "classic",
    lane: -0.06,
    size: 0.76,
    frac: 0.34,
    speed: 0.75,
    phase: 2.3,
    alpha: 0.86,
    palette: {
      body: 0xe39b7e,
      belly: 0xfae9de,
      fin: 0xf2bfa8,
      highlight: 0xfff3eb,
      eye: 0x3b4252,
    },
    hexBody: "#e39b7e",
    hexFin: "#f2bfa8",
    hexBelly: "#fae9de",
  },
  {
    id: "gilded-kohaku",
    name: "Gilded Kohaku",
    subtitle: "Porcelain cream koi with crimson-coral saddle spots",
    requiredAwardIds: ["three-hour-drift"],
    requiredMinutes: 180,
    markings: "kohaku",
    lane: 0.16,
    size: 0.82,
    frac: 0.4,
    speed: 0.71,
    phase: 0.8,
    alpha: 0.92,
    palette: {
      body: 0xf4ede4,
      belly: 0xffffff,
      fin: 0xe39b7e,
      highlight: 0xffe9dc,
      eye: 0x2e3440,
      spot: 0xc95a46,
    },
    hexBody: "#f4ede4",
    hexFin: "#e39b7e",
    hexBelly: "#ffffff",
    hexSpot: "#c95a46",
  },
  {
    id: "nord-frost-koi",
    name: "Nord Frost Koi",
    subtitle: "Glacial silver-blue koi shimmering through calm water",
    requiredAwardIds: ["deep-current", "three-day-rhythm"],
    requiredMinutes: 300,
    markings: "classic",
    lane: -0.32,
    size: 0.78,
    frac: 0.58,
    speed: 0.76,
    phase: 2.9,
    alpha: 0.88,
    palette: {
      body: 0x88c0d0,
      belly: 0xe5f4f8,
      fin: 0xb4dde8,
      highlight: 0xf0fbff,
      eye: 0x2e3440,
    },
    hexBody: "#88c0d0",
    hexFin: "#b4dde8",
    hexBelly: "#e5f4f8",
  },
  {
    id: "aurora-gold-koi",
    name: "Aurora Gold Butterfly",
    subtitle: "Sunlit gold koi with extra-long flowing veil tail",
    requiredAwardIds: ["ten-hour-basin"],
    requiredMinutes: 600,
    markings: "butterfly",
    lane: -0.16,
    size: 0.84,
    frac: 0.3,
    speed: 0.65,
    phase: 4.4,
    alpha: 0.92,
    palette: {
      body: 0xebcb8b,
      belly: 0xfff8e6,
      fin: 0xf5dfa9,
      highlight: 0xffffff,
      eye: 0x3b4252,
    },
    hexBody: "#ebcb8b",
    hexFin: "#f5dfa9",
    hexBelly: "#fff8e6",
  },
  {
    id: "jade-fjord-koi",
    name: "Jade Fjord Koi",
    subtitle: "Alpine emerald-teal koi with pale frost ribbon fins",
    requiredAwardIds: ["still-waters"],
    requiredMinutes: 1500,
    markings: "butterfly",
    lane: 0.24,
    size: 0.82,
    frac: 0.72,
    speed: 0.69,
    phase: 5.1,
    alpha: 0.88,
    palette: {
      body: 0x5c968b,
      belly: 0xdff2ee,
      fin: 0x8fbcbb,
      highlight: 0xeffaf7,
      eye: 0x243038,
    },
    hexBody: "#5c968b",
    hexFin: "#8fbcbb",
    hexBelly: "#dff2ee",
  },
  {
    id: "midnight-starlight-koi",
    name: "Midnight Starlight",
    subtitle: "Deep twilight-indigo koi with pearlescent frost glow",
    requiredAwardIds: ["seven-day-current", "fifty-hour-fjord"],
    requiredMinutes: 3000,
    markings: "shimmer",
    lane: 0.36,
    size: 0.82,
    frac: 0.54,
    speed: 0.68,
    phase: 5.8,
    alpha: 0.92,
    palette: {
      body: 0x5e719c,
      belly: 0xd8dee9,
      fin: 0x9cb3de,
      highlight: 0xeceff4,
      eye: 0x1d232d,
    },
    hexBody: "#5e719c",
    hexFin: "#9cb3de",
    hexBelly: "#d8dee9",
  },
  {
    id: "aurora-spirit-koi",
    name: "Aurora Spirit Koi",
    subtitle: "Luminous frost-gold elder koi earned at 100 hours",
    requiredAwardIds: ["hundred-hour-horizon"],
    requiredMinutes: 6000,
    markings: "shimmer",
    lane: 0.0,
    size: 0.88,
    frac: 0.42,
    speed: 0.6,
    phase: 0.3,
    alpha: 0.94,
    palette: {
      body: 0xdbe9f2,
      belly: 0xfff8ea,
      fin: 0xebcb8b,
      highlight: 0xffffff,
      eye: 0x2f4860,
      spot: 0x88c0d0,
    },
    hexBody: "#dbe9f2",
    hexFin: "#ebcb8b",
    hexBelly: "#fff8ea",
    hexSpot: "#88c0d0",
  },
] as const;

export const POND_THEMES: readonly PondThemeDefinition[] = [
  {
    id: "nord-frost",
    name: "Nord Frost",
    subtitle: "Signature glacial crest to fjord depth",
    colorA: [0.53, 0.75, 0.82, 0.34],
    colorB: [0.28, 0.43, 0.57, 0.5],
    swatchTop: "#88c0d0",
    swatchBottom: "#476e91",
  },
  {
    id: "glacial-emerald",
    name: "Glacial Emerald",
    subtitle: "Calm alpine lagoon — unlocked on daily goal",
    requiredAwardId: "daily-goal-met",
    colorA: [0.56, 0.74, 0.73, 0.35],
    colorB: [0.24, 0.45, 0.45, 0.52],
    swatchTop: "#8fbcbb",
    swatchBottom: "#3d7272",
  },
  {
    id: "twilight-fjord",
    name: "Twilight Fjord",
    subtitle: "Dusk periwinkle waters — unlocked at 5h focus",
    requiredAwardId: "deep-current",
    colorA: [0.56, 0.65, 0.83, 0.35],
    colorB: [0.25, 0.32, 0.5, 0.52],
    swatchTop: "#8fa6d4",
    swatchBottom: "#405280",
  },
  {
    id: "amber-dawn",
    name: "Amber Dawn",
    subtitle: "Warm horizon reflection — unlocked on 7-day streak",
    requiredAwardId: "seven-day-current",
    colorA: [0.85, 0.67, 0.52, 0.34],
    colorB: [0.36, 0.38, 0.52, 0.5],
    swatchTop: "#d9aa85",
    swatchBottom: "#5c6185",
  },
] as const;

export function getAwardById(id: string | null | undefined): AwardDefinition | undefined {
  if (!id) return undefined;
  return AWARD_CATALOG.find((a) => a.id === id);
}

export function getAvatarById(id: string | null | undefined): AvatarDefinition {
  return AVATAR_CATALOG.find((a) => a.id === id) ?? AVATAR_CATALOG[0];
}

export function getPondThemeById(id: string | null | undefined): PondThemeDefinition {
  return POND_THEMES.find((t) => t.id === id) ?? POND_THEMES[0];
}

export function isAvatarUnlocked(
  avatar: AvatarDefinition,
  unlockedMap: Record<string, string>,
  focusMinutes: number,
): boolean {
  if (!avatar.requiredAwardId && avatar.requiredMinutes == null) return true;
  if (avatar.requiredAwardId && unlockedMap[avatar.requiredAwardId]) return true;
  if (avatar.requiredMinutes != null && focusMinutes >= avatar.requiredMinutes) return true;
  return false;
}

export function isKoiUnlocked(
  koi: KoiUnlockDefinition,
  unlockedMap: Record<string, string>,
  focusMinutes: number,
): boolean {
  if (koi.requiredAwardIds.length === 0 && koi.requiredMinutes == null) return true;
  if (koi.requiredAwardIds.some((id) => Boolean(unlockedMap[id]))) return true;
  if (koi.requiredMinutes != null && focusMinutes >= koi.requiredMinutes) return true;
  return false;
}

export function resolveActiveKoiIds(
  unlockedIds: readonly string[],
  savedActiveKoi: readonly string[],
): string[] {
  const unlockedSet = new Set(unlockedIds);
  const manual = savedActiveKoi.filter((id) => unlockedSet.has(id)).slice(0, MAX_ACTIVE_KOI);
  if (manual.length > 0) return manual;

  // Auto mode: keep starter koi + newest unlocked fish (up to MAX_ACTIVE_KOI)
  if (unlockedIds.length <= MAX_ACTIVE_KOI) return [...unlockedIds];
  const starter = unlockedIds[0];
  const latest = unlockedIds.slice(-(MAX_ACTIVE_KOI - 1));
  return Array.from(new Set([starter, ...latest])).slice(0, MAX_ACTIVE_KOI);
}

export function formatMinutesCompact(minutes: number): string {
  if (minutes >= 1000) {
    const k = minutes / 1000;
    return Number.isInteger(k) ? `${k}k min` : `${k.toFixed(1)}k min`;
  }
  return `${minutes} min`;
}

export function formatHoursLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function computeAwardMetrics(
  notes: readonly NoteItem[],
  stats: readonly PomoStat[],
  dailyGoalMinutes: number,
): AwardMetrics {
  const focusOnly = stats.filter((s) => s.phase === "focus");
  const focusSessions = focusOnly.length;
  const focusMinutes = Math.round(focusOnly.reduce((sum, s) => sum + s.duration, 0) / 60);
  const linkedFocusSessions = focusOnly.filter((s) => s.noteId != null).length;
  const streakDays = calculateStreak([...focusOnly]);
  const today = todaysFocus([...focusOnly]);
  const safeGoal = Math.max(1, dailyGoalMinutes);

  const uniqueTagSet = new Set<string>();
  let completedNotes = 0;
  for (const n of notes) {
    if (n.completed) completedNotes += 1;
    if (n.tags) {
      for (const t of n.tags) {
        const clean = t.trim().toLowerCase();
        if (clean) uniqueTagSet.add(clean);
      }
    }
  }

  return {
    focusSessions,
    focusMinutes,
    linkedFocusSessions,
    streakDays,
    todayFocusMinutes: today.minutes,
    dailyGoalMinutes: safeGoal,
    dailyGoalReached: today.minutes >= safeGoal,
    totalNotes: notes.length,
    completedNotes,
    uniqueTags: uniqueTagSet.size,
  };
}

export function evaluateQualifiedAwardIds(metrics: AwardMetrics): string[] {
  const earned: string[] = [];
  for (const award of AWARD_CATALOG) {
    const p = award.progress(metrics);
    if (p.current >= p.target) {
      earned.push(award.id);
    }
  }
  return earned;
}
