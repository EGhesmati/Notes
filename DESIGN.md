---
name: Flux — Calm Nord Focus Studio
description: Crisp Nord-toned dark mode and clean slate light mode with Geist Variable typography, separated tonal surfaces, standardized Base UI overlays, and the tactile PixiJS water-vessel focus ritual.
colors:
  slate-canvas: "#f5f7fa"
  ink-midnight: "#0f1724"
  ink-primary: "#1a2433"
  pure-paper: "#ffffff"
  mist-surface: "#eaeff5"
  slate-muted: "#525d6d"
  ice-tint: "#e6eef8"
  signal-red: "#dc2626"
  nord-polar-night: "#2b303b"
  nord-well: "#242933"
  nord-elevated: "#353c49"
  nord-popover: "#3b4252"
  nord-slate: "#3e4654"
  nord-snow: "#eceff4"
  nord-frost-muted: "#c4cddb"
  nord-frost-cyan: "#88c0d0"
  nord-frost-blue: "#81a1c1"
  nord-deep-blue: "#5e81ac"
  nord-aurora-red: "#c94a57"
typography:
  headline:
    fontFamily: "'Geist Variable', sans-serif"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  body:
    fontFamily: "'Geist Variable', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  label:
    fontFamily: "'Geist Variable', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  sm: "calc(0.5rem - 2px)"
  md: "0.5rem"
  lg: "calc(0.5rem + 2px)"
  xl: "calc(0.5rem + 4px)"
  pill: "9999px"
spacing:
  card: "16px"
  card-sm: "12px"
components:
  button-primary:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.pure-paper}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "0 14px"
  button-primary-dark:
    backgroundColor: "{colors.nord-frost-cyan}"
    textColor: "#1e232c"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "0 14px"
  card-default:
    backgroundColor: "{colors.pure-paper}"
    textColor: "{colors.ink-midnight}"
    rounded: "{rounded.xl}"
    padding: "16px"
  input-default:
    backgroundColor: "rgba(245, 247, 250, 0.7)"
    textColor: "{colors.ink-midnight}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "6px 12px"
  badge-default:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.pure-paper}"
    rounded: "{rounded.pill}"
    height: "20px"
    padding: "2px 8px"
---

# Design System: Flux — Calm Nord Focus Studio

## Overview

**Creative North Star: "Calm Nord Focus Studio"**

Flux pairs distraction-free utility in light mode with a Nord polar-night dark mode (`#2b303b` ground / `#88c0d0` frost-cyan accent). The signature product ritual is the **Focus Flow water vessel** (`ClimbTimer` + `PixiWater`), echoed in the circular Nord water-vessel `AppIcon`. Every surface uses distinct tonal steps so inputs, sliders, popovers, and nested controls remain legible without heavy drop shadows or neon gradients.

**Key Characteristics:**
- Dual-theme polarity synced across authentication (`LoginPage`) and workspace (`AppShell`) via root `useTheme()`.
- Clean `Geist Variable` sans-serif typography with tight heading tracking (`-0.02em`), generous body line-height (`1.6`), and `tabular-nums` on timers, badges, and counts.
- Distinct surface hierarchy: recessed wells (`--muted`), canvas (`--background`), elevated cards (`--card`), and floating overlays (`--popover`), plus visible `--input` border contrast in both themes.
- Built on `@base-ui/react` primitives (`Button`, `Input`, `Dialog`, `Popover`, `Menu`) and Tailwind CSS v4.

## Colors

### Light Mode
- **Primary / Ink:** `#1a2433` (`--primary`), `#0f1724` (`--foreground`) with `#ffffff` (`--primary-foreground`)
- **Canvas & Surfaces:** `#f5f7fa` (`--background`), `#ffffff` (`--card`, `--popover`), `#eaeff5` (`--muted`), `#eef2f6` (`--secondary`)
- **Muted Text:** `#525d6d` (`--muted-foreground`, WCAG AA ≥ 5.7:1 on white/slate)
- **Accent:** `#e6eef8` (`--accent`)
- **Destructive:** `#dc2626` (`--destructive`) with `#ffffff` (`--destructive-foreground`)
- **Borders & Inputs:** `rgba(15, 23, 36, 0.10)` (`--border`), `rgba(15, 23, 36, 0.20)` (`--input`), `rgba(26, 36, 51, 0.32)` (`--ring`)

### Dark Mode (Nord Polar Night)
- **Primary:** `#88c0d0` (`--primary`, `--ring`) with `#1e232c` (`--primary-foreground`)
- **Canvas & Surfaces:** `#242933` (`--muted` recessed well), `#2b303b` (`--background`), `#353c49` (`--card`), `#3b4252` (`--popover`), `#3e4654` (`--secondary`), `#434c5e` (`--accent`)
- **Text:** `#eceff4` (`--foreground`, `--card-foreground`), `#c4cddb` (`--muted-foreground`)
- **Destructive:** `#c94a57` (`--destructive`) with `#ffffff` (`--destructive-foreground`)
- **Borders & Inputs:** `rgba(216, 222, 233, 0.14)` (`--border`), `rgba(216, 222, 233, 0.24)` (`--input`)
- **Chart / Focus Breakdown Palette:** `#88c0d0`, `#81a1c1`, `#5e81ac`, `#a3be8c`, `#ebcb8b`

## Typography

- **Primary Font Stack:** `'Geist Variable', ui-sans-serif, system-ui, sans-serif` loaded via `@fontsource-variable/geist`.
- **Headings (`h1`–`h4`):** `line-height: 1.25`, `letter-spacing: -0.02em`.
- **Body & Notes:** `0.875rem` (`text-sm`), `line-height: 1.6`, multi-line Markdown rendered via `src/lib/markdown.tsx`.
- **Controls & Metadata:** `0.875rem` (`text-sm`) for primary inputs/buttons; `0.75rem` (`text-xs`) for secondary actions and metadata; `tabular-nums` for countdowns, counts, and analytics.

## Layout & Interaction

- **Header:** Brand mark + offline status badge on the left; primary Focus studio controls (`Focus` with live countdown when running, `Sound`, `Stats`, `Trash`) and a single consolidated Account/Preferences `Menu` on the right.
- **Progressive Note Composer:** Auto-resizing multi-line `AutoTextarea` that expands metadata controls (`Priority`, `Due`, `Tags`) on focus or input; supports `#hashtag` extraction, `Shift+Enter` newlines, and `Ctrl/⌘+Enter` save.
- **Card Ergonomics:** Clean header rows without raw numeric IDs; inline `Pin` indicator beside due-date urgency badges; keyboard-accessible actions (`group-focus-within:opacity-100`) including direct `"Focus on this note"` launch.
- **Touch & Keyboard Standards:** ≥40–44px mobile touch targets on primary controls, global shortcuts (`/` search, `n` new note), and `Escape` + click-outside dismissal on all dialogs and popovers.

## Components

- **Button (`src/components/ui/button.tsx`):** `@base-ui/react/button` with `default`, `outline`, `secondary`, `ghost`, `destructive`, and `link` variants.
- **Input (`src/components/ui/input.tsx`) & AutoTextarea (`src/components/ui/textarea.tsx`):** Visible `--input` borders in both themes, AA-contrast placeholders, and auto-growing height for multi-line Markdown notes.
- **AppDialog (`src/components/ui/dialog.tsx`):** `@base-ui/react/dialog` wrapper providing `role="dialog"`, focus trap, backdrop click, and `Escape` dismissal for Account, Trash, Sign Out, Users, Ambient Sound, Note Picker, and Daily Goal Recap modals.
- **AppPopover (`src/components/ui/popover.tsx`):** `@base-ui/react/popover` wrapper with mutual exclusion for `PomodoroTimer` and `PomodoroStats`.
- **AppIcon (`src/components/AppIcon.tsx`):** Circular Nord Polar Night vessel (`#2b303b`) with frost-cyan water wave (`#88c0d0` → `#5e81ac`) and minimal note lines.

## Do's and Don'ts

- **Do** keep distinct tonal values for `--muted`, `--background`, `--card`, `--popover`, and `--input` across both themes.
- **Do** use `AppDialog`, `AppPopover`, and `@base-ui/react/menu` for all overlays rather than raw fixed divs.
- **Do** keep offline mode (`id: 0`) first-class across notes, trash, and focus-session note linking.
- **Don't** introduce rainbow or indigo-violet gradients, heavy drop shadows, or hover-only actions without `focus-within`.
