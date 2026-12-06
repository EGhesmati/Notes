---
name: Kousha — Category Standard (Nord Fjord & Frost)
description: Clean top-bar notes and focus workspace with a centered card composer, 3-column rounded card grid, and header Focus popover housing the PixiJS koi water vessel, styled in Nord Fjord & Frost light mode and Polar Night dark mode.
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
  sm: "8px"
  md: "10px"
  lg: "12px"
  xl: "14px"
  pill: "9999px"
spacing:
  card-gap: "16px"
  header-height: "56px"
components:
  button-primary:
    backgroundColor: "{colors.polar-ink}"
    textColor: "{colors.fjord-paper}"
    rounded: "8px"
    height: "36px"
    padding: "0 14px"
  note-card:
    backgroundColor: "{colors.fjord-card}"
    border: "1px solid rgba(26, 36, 48, 0.12)"
    rounded: "12px"
  top-bar:
    backgroundColor: "{colors.fjord-card}"
    borderBottom: "1px solid rgba(26, 36, 48, 0.12)"
    height: "56px"
---

# Design System: Kousha — Category Standard (Nord Fjord & Frost)

## Overview

**Creative North Star: "Category Standard in Nord Fjord & Frost"**

Kousha pairs a familiar, calm top-bar layout—elevated rounded card composer, segmented `Grid · List · Board` switcher, and 3-column rounded cards—with the crisp **Nord Fjord & Frost** light palette (`#f2f5f8` ice-paper, `#f8fafc` cards, `#1a2430` Polar Night ink, `#2f6f8f` glacial accent) and **Polar Night** dark palette (`#1d232d` slate, `#242b36` elevated cards, `#eceff4` snow ink, `#88c0d0` frost). The PixiJS water vessel with peaceful upright side-profile koi opens cleanly from the top-bar **Focus** popover (and shows the live countdown in the header while running).

**Key Characteristics:**
- **Single-Column Top-Bar Shell:** Sticky `h-14` header (`bg-card/95 border-b border-border`) holding `Kousha`, `Focus` popover, `Sound`, `Stats`, `Reminders`, `Trash`, and `Account` menu over a centered `max-w-6xl` workspace.
- **3-Column Rounded Card Grid (Default `Grid` View):** Crisp `rounded-xl` cards (`bg-card border border-border shadow-xs`) with inline Markdown prose, `#tags`, priority badges, due countdowns, logged focus duration, and quiet hover actions—plus `List` and `Board` views.
- **Tactile Koi Focus Popover:** Clicking `Focus` in the top bar (or the timer button on any note card) opens the `@base-ui/react` Focus popover with the live PixiJS koi vessel, linked-note strip, `Start`/`Pause` pill, cycle progress, and settings.
- **Accessible `@base-ui/react` Overlays:** `Dialog`, `Popover`, and `Menu` primitives with `Escape` and click-outside dismissal, mutual exclusion, and WCAG AA contrast across both themes.

## Colors

### Light Mode (Fjord Frost)
- **Canvas & Surfaces:** `#f2f5f8` (`--background`), `#e3ebf1` (`--muted`), `#f8fafc` (`--card`), `#fbfdff` (`--popover`), `#e8eff4` (`--secondary`)
- **Ink:** `#1a2430` (`--foreground`), `#506070` (`--muted-foreground`)
- **Primary Accent:** `#2f6f8f` (`--primary`) with `#f8fbfd` (`--primary-foreground`)
- **Semantic Priority & State Ink:** High/Overdue `#b53e37`, Medium `#825915`, Low/Today `#2f6f8f`, Destructive `#b53e37`
- **Rules & Inputs:** `rgba(26, 36, 48, 0.12)` (`--border`), `rgba(26, 36, 48, 0.22)` (`--input`), `rgba(47, 111, 143, 0.36)` (`--ring`)

### Dark Mode (Polar Night)
- **Canvas & Surfaces:** `#1d232d` (`--background`), `#161b23` (`--muted`), `#242b36` (`--card`), `#2a3240` (`--popover`), `#28303d` (`--secondary`)
- **Ink:** `#eceff4` (`--foreground`), `#a7b4c6` (`--muted-foreground`)
- **Primary Accent:** `#88c0d0` (`--primary`, `--ring`) with `#171d26` (`--primary-foreground`)
- **Semantic Priority & State Ink:** High/Overdue `#e07b72`, Medium `#ebcb8b`, Low/Today `#88c0d0`, Destructive `#e88682`
- **Rules & Inputs:** `rgba(216, 222, 233, 0.13)` (`--border`), `rgba(216, 222, 233, 0.22)` (`--input`)

### Focus Vessel & Koi Palette
- **Water Shader:** Nord frost `#88c0d0` crest fading to `#476e91` depth.
- **Side-Profile Koi:** Warm terracotta `#d98a6c`, gilded amber `#e6b87a`, peach-coral `#e39b7e`, and deep coral `#c87f68` with cream bellies (`#f7e3d4` / `#faf0dc`).

## Typography

- **Primary Font Stack:** `'Geist Variable', ui-sans-serif, system-ui, sans-serif` via `@fontsource-variable/geist`.
- **Hierarchy:** `1rem` (`text-base`) top-bar wordmark, `0.875rem` (`14px`) card Markdown prose (`leading-relaxed`), `0.625rem–0.75rem` priority/meta labels, and `tabular-nums` on every countdown, date, and focus duration.

## Do's and Don'ts

- **Do** keep the single-column `max-w-6xl` canvas airy with crisp `rounded-xl` Nord Fjord cards (`bg-card border border-border shadow-xs`), a clean `h-14` top bar, and the PixiJS koi Focus popover accessible in one click.
- **Do** keep the cool Nord Fjord & Frost shell calm so the warm terracotta/amber koi and urgent due-date ink carry the visual warmth.
- **Don't** add heavy multi-ring shadows, colored halos, or low-contrast tinted pills (`text-primary` on `bg-primary/15` in light mode should use `#235670` for WCAG AA contrast).
