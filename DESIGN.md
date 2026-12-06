---
name: Flux — Studio Margin Ledger (Nord Fjord & Frost)
description: Borderless ruled Studio Margin Ledger beside a permanent right-edge Focus Margin holding the PixiJS koi water vessel, styled in crisp Nord Fjord & Frost light mode and Polar Night dark mode.
colors:
  fjord-paper: "#f2f5f8"
  fjord-margin: "#e3ebf1"
  fjord-card: "#f8fafc"
  polar-ink: "#1a2430"
  fjord-slate: "#506070"
  glacial-blue: "#2f6f8f"
  aurora-coral: "#b53e37"
  aurora-amber: "#825915"
  polar-night: "#1d232d"
  polar-margin: "#161b23"
  polar-elevated: "#242b36"
  polar-popover: "#2a3240"
  nord-snow: "#eceff4"
  nord-muted: "#a7b4c6"
  nord-frost: "#88c0d0"
  koi-terracotta: "#d98a6c"
  koi-amber: "#e6b87a"
typography:
  headline:
    fontFamily: "'Geist Variable', sans-serif"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  body:
    fontFamily: "'Geist Variable', sans-serif"
    fontSize: "0.90625rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  label:
    fontFamily: "'Geist Variable', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.08em"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "10px"
  pill: "9999px"
spacing:
  ledger-row: "16px"
  margin-rail: "340px"
components:
  button-primary:
    backgroundColor: "{colors.polar-ink}"
    textColor: "{colors.fjord-paper}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "0 14px"
  ledger-row:
    backgroundColor: "transparent"
    borderBottom: "1px solid rgba(26, 36, 48, 0.12)"
    padding: "16px 0"
  focus-margin:
    backgroundColor: "{colors.fjord-margin}"
    borderLeft: "1px solid rgba(26, 36, 48, 0.12)"
    width: "340px"
---

# Design System: Flux — Studio Margin Ledger (Nord Fjord & Frost)

## Overview

**Creative North Star: "Studio Margin Ledger in Nord Fjord & Frost"**

Flux pairs a borderless, hairline-ruled note ledger on cool ice-paper (`#f2f5f8`) with a permanently docked right-edge **Focus Margin** (`#e3ebf1`) holding the living PixiJS water vessel and upright side-profile koi (`#d98a6c`, `#e6b87a`). By keeping the architectural workspace cool and quiet (glacial blue `#2f6f8f` in light mode, Nord frost `#88c0d0` in Polar Night dark mode), the warm terracotta and amber koi become the unmistakable focal centerpiece of the studio.

**Key Characteristics:**
- **Asymmetric Two-Field Desk:** `1fr` borderless ruled ledger sheet (`max-w-4xl`) anchored by a `2px` masthead rule on the left, paired with a sticky `340px–360px` tinted **Focus Margin** on the right (collapsing to a compact top Focus Strip on mobile `<1024px`).
- **Editorial Ledger Rows (Default View):** Zero white rounded SaaS cards—notes flow across `1px` hairline dividers with fixed-margin priority ink (`HIGH` / `MEDIUM` / `LOW`), comfortable `65ch` Markdown prose, and right-aligned tabular deadlines and logged focus time. `Cards` and `Board` views remain available via underlined editorial tabs.
- **Tactile Koi Focus Ritual:** The PixiJS water vessel with peaceful, always-upright side-profile koi lives permanently in the Focus Margin, paired directly with linked notes, upcoming deadlines, ambient sound, and today's focus progress.
- **Accessible `@base-ui/react` Overlays:** `Dialog`, `Popover`, and `Menu` primitives with `Escape` and click-outside dismissal, mutual exclusion, and WCAG AA contrast across both themes.

## Colors

### Light Mode (Fjord Frost)
- **Canvas & Surfaces:** `#f2f5f8` (`--background`), `#e3ebf1` (`--muted` Focus Margin), `#f8fafc` (`--card`), `#fbfdff` (`--popover`), `#e8eff4` (`--secondary`)
- **Ink:** `#1a2430` (`--foreground`), `#506070` (`--muted-foreground`)
- **Primary Accent:** `#2f6f8f` (`--primary`) with `#f8fbfd` (`--primary-foreground`)
- **Semantic Priority & State Ink:** High/Overdue `#b53e37`, Medium `#825915`, Low/Today `#2f6f8f`, Destructive `#b53e37`
- **Rules & Inputs:** `rgba(26, 36, 48, 0.12)` (`--border`), `rgba(26, 36, 48, 0.22)` (`--input`), `rgba(47, 111, 143, 0.36)` (`--ring`)

### Dark Mode (Polar Night)
- **Canvas & Surfaces:** `#1d232d` (`--background`), `#161b23` (`--muted` Focus Margin), `#242b36` (`--card`), `#2a3240` (`--popover`), `#28303d` (`--secondary`)
- **Ink:** `#eceff4` (`--foreground`), `#a7b4c6` (`--muted-foreground`)
- **Primary Accent:** `#88c0d0` (`--primary`, `--ring`) with `#171d26` (`--primary-foreground`)
- **Semantic Priority & State Ink:** High/Overdue `#e07b72`, Medium `#ebcb8b`, Low/Today `#88c0d0`, Destructive `#d4656e`
- **Rules & Inputs:** `rgba(216, 222, 233, 0.13)` (`--border`), `rgba(216, 222, 233, 0.22)` (`--input`)

### Focus Vessel & Koi Palette
- **Water Shader:** Nord frost `#88c0d0` crest fading to `#476e91` depth.
- **Side-Profile Koi:** Warm terracotta `#d98a6c`, gilded amber `#e6b87a`, peach-coral `#e39b7e`, and deep coral `#c87f68` with cream bellies (`#f7e3d4` / `#faf0dc`).

## Typography

- **Primary Font Stack:** `'Geist Variable', ui-sans-serif, system-ui, sans-serif` via `@fontsource-variable/geist`.
- **Hierarchy:** `1.25rem` (`text-xl`) masthead wordmark, `0.90625rem` (`14.5px`) ledger prose (`max-w-[65ch]`, `leading-relaxed`), `0.625rem–0.6875rem` tracked uppercase margin labels (`tracking-[0.1em]`), and `tabular-nums` on every countdown, date, and focus duration.

## Do's and Don'ts

- **Do** preserve the asymmetric two-field split (`1fr` ruled ledger + sticky tinted Focus Margin) and the `2px` masthead / `1px` ledger rule grammar.
- **Do** keep the cool Nord Fjord & Frost shell calm so the warm terracotta/amber koi and urgent due-date ink carry the visual warmth.
- **Don't** wrap default ledger notes back into uniform white rounded boxes or hide the focus vessel behind a header popup.
