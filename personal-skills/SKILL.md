---
name: personal-skills
description: Use when designing, building, animating, converting screenshots/Figma frames, or reviewing any web app, SaaS dashboard, landing page, design system, or interactive UI. Synthesizes Abould-Design craft, Ponytail reuse-first engineering, automatic UI skill routing, and Web Interface Guidelines without asking for permission.
argument-hint: "[lite|full|ultra]"
metadata:
  category: ui-design-engineering
  triggers: ui, frontend, dashboard, landing-page, gsap, motion, shader, figma, screenshot, shadcn, 21st, taste, design-system
---

# Personal UI Skills (`personal-skills`)

Unified UI design & engineering skill combining **Abould-Design** visual rigor, **Ponytail** minimal-diff reuse discipline, and automatic routing across installed specialized UI skills and component libraries.

**Operating Rule:** Select and apply the matching skills from [references/routing-matrix.md](references/routing-matrix.md) automatically based on the UI surface—never ask the user for permission to load relevant UI skills.

## 1. Ponytail UI Ladder (Before Installing or Writing Code)

Take the first rung that fully satisfies the design:
1. **Does this element need to exist?** Cut decorative chrome, duplicate cards, and unrequested widgets.
2. **Already in the repo?** Reuse existing components (`web/components/**`, `components/ui/**`) and tokens (`design/tokens.json`, `DESIGN.md`, CSS variables).
3. **Platform / CSS native?** Prefer CSS Grid, Flexbox, `:has()`, `scroll-behavior`, CSS transitions, or native `<dialog>` before adding JS animation libraries.
4. **Already installed dependency?** Use installed Tailwind / Radix / shadcn / Motion packages before installing anything new.
5. **Only when justified by the brief:** Pull a focused primitive from [references/component-libraries.md](references/component-libraries.md) (`shadcn`, `21st.dev`, `motion-primitives`, `gsap`, `@paper-design/shaders-react`, `cursify`, `canvas-ui`, `hyperiux`, `uilayouts`).

**Never cut:** color contrast, keyboard navigation, focus-visible states, touch targets (>= 44px), loading/empty/error/offline states, or responsive reflow (375px mobile → 1440px desktop).

## 2. Abould-Design Quality Floor

- **Tokens Only:** Every color, spacing, radius, and type scale value comes from one token source (`design/tokens.json` or `DESIGN.md`), supporting both light and dark modes where applicable.
- **One Job Per Screen:** Clear visual hierarchy, one primary CTA per view, real domain copy (zero lorem ipsum or generic AI clichés).
- **All States Complete:** Every data view ships loading (skeleton), empty (with next action), filled, error (with recovery), and confirmation for destructive actions.
- **Visual & Accessibility Bar (3.7+):** Verify rendered UI against `web-design-guidelines` and `impeccable` (`audit` / `critique` / `polish`), fixing overlaps, clipping, low contrast, and broken mobile layouts before handoff.

## 3. Automatic Skill Routing by UI Task

Consult [references/routing-matrix.md](references/routing-matrix.md) and load the matching skills automatically:

- **SaaS / Admin / Telemetry Dashboards:** `ui-ux-pro-max`, `shadcn`, `21st`, `21st-ai`, `superdesign`, `web-design-guidelines`
- **Brand / Landing / Editorial Pages:** `taste-skill`, `design-taste` (pick 1 genre identity), `design-taste-frontend`, `refactoring-ui`, `web-typography`
- **Design System / `DESIGN.md` / Figma Sync:** `awesome-design-md`, `design-md`, `21st-design-sync`, `abould-design` (`tokens.json` + `screens.json`)
- **GSAP & Scroll Choreography:** `gsap-core`, `gsap-scrolltrigger`, `gsap-timeline`, `gsap-performance`, `gsap-react`, `taste-gsap`
- **Micro-Interactions / Cursors / Shaders / 3D Canvas:** `microinteractions`, `cinematic-motion`, `taste-motion`, plus `motion-primitives` / `@paper-design/shaders-react` / `cursify` / `canvas-ui` / `hyperiux` / `uilayouts`
- **Screenshot / Mockup to Code:** `design-taste-frontend` + `taste-skill` + `web-design-guidelines` + `personal-skills` (extract palette/grid/type scale from reference image first, map to repo tokens, verify via screenshot)
- **iOS / Mobile Native & Responsive:** `ios-hig-design`, `antislop-layoutmobile`, `abould-design` mobile rules
- **Final QA & Anti-Slop Pass:** `impeccable`, `antislop`, `antislop-ui`, `antislop-pixel`, `better-design`

## 4. Intensity Levels (`lite | full | ultra`)

| Level | Behavior |
|---|---|
| `lite` | Match existing repo tokens/components with minimal diff; skip extra motion/shader packages. |
| `full` | Default. Full token alignment, complete states, responsive QA, tasteful motion, Web Interface Guidelines check. |
| `ultra` | Also audit and strip redundant UI chrome, enforce strict visual-rubric review, and verify in headless browser/screenshots. |

## 5. Reply Contract

End UI tasks concisely with: (1) tokens/components reused vs created, (2) checks/screenshots verified, and (3) anything skipped or needing visual confirmation.
