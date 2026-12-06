# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Individual makers, students, and knowledge workers doing deep-work sessions who want their task notes, focus timer, and ambient environment in one lightweight workspace.

## Product Purpose

Help users capture actionable notes, run structured focus sessions linked directly to those notes, and build sustainable daily focus habits with immediate visual feedback. Success means a user can open the app, pick or create a note, start a focus climb/Pomodoro session with optional ambient audio, and see their progress recorded—whether online or offline.

## Positioning

Unlike standalone note apps or generic Pomodoro timers, Kousha pairs note management directly with a calm focus-vessel ritual (Pomodoro timer with PixiJS water vessel and built-in ambient sound) backed by full offline `localStorage` fallback alongside PostgreSQL sync.

## Operating Context

- **Environment:** Desktop and mobile web browsers (hosted on GitHub Pages with an Express + Neon PostgreSQL backend on Render).
- **Workflows:**
  - Create, edit, pin, prioritize (`Low` / `Medium` / `High`), set due dates/times, and search notes.
  - Run focus/break cycles (25/60/90 min focus; 5/10/15 min short break; 30 min long break every 4th cycle), link sessions to a specific note, and save partial focus sessions to resume later.
  - Toggle ambient soundscapes during focus sessions and review 7-day focus stats, streaks, completion rate, and daily goals.
  - Authenticate via passcode-based login/registration (no email required) or Google OAuth, with an admin panel for user management.

## Capabilities and Constraints

- **Stack:** React 19, TypeScript 6, Vite 8, Tailwind CSS 4, shadcn/ui (`base-nova` / `@base-ui/react`), Lucide icons, Framer Motion, GSAP, PixiJS, and Rive (`@rive-app/react-canvas`).
- **Offline-first resilience:** Must remain usable without backend connectivity via `localStorage` fallback.
- **App location:** Frontend and Express server live under `Desktop/Notes/react-notes-app/`.

## Evidence on Hand

- Live application codebase at `Desktop/Notes/react-notes-app/src/` and `Desktop/Notes/react-notes-app/server/`.
- Feature documentation in `Desktop/Notes/react-notes-app/README.md`.
- No external customer testimonials or press quotes exist; future work must not fabricate them.

## Product Principles

1. **Focus-linked capture:** Notes and time tracking reinforce each other—every focus session can tie back to a concrete note.
2. **Calm, tactile ritual:** Ambient sound, mountain ascent visuals, and crisp typography support deep work without noisy gamification.
3. **Offline-capable by default:** Core note-taking and timer workflows never block on network availability.
4. **Low-friction entry:** Passcode login (no email required) and inline note editing keep setup and daily use fast.
