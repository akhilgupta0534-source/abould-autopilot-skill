# UI Component, Motion, Cursor & Shader Libraries Reference

Follow the **Ponytail Reuse Ladder**: only install a library below when existing repo components and CSS/platform primitives cannot cleanly deliver the required interaction.

## 1. Core Component Primitives
- **shadcn/ui** (`shadcn-ui/ui`)
  - CLI: `npx shadcn@latest add <component>`
  - Best for: accessible forms, tables, dialogs, sheets, tabs, and token-driven app UI.
- **21st.dev** (`21st-dev/skill`)
  - Skills: `21st`, `21st-ai`, `21st-registry`, `21st-design-sync`
  - Best for: curated production React/Tailwind sections and interactive blocks synced via registry.
- **UI Layouts** (`ui-layouts/uilayouts`)
  - Deps: `npm install motion clsx tailwind-merge`
  - Best for: creative responsive bento grids, image ripples, file uploads, and interactive React layouts.

## 2. Motion & Scroll Choreography
- **GSAP** (`greensock/gsap-skills`)
  - Package: `npm install gsap` (plus `@gsap/react` when using React)
  - Best for: timeline sequences, ScrollTrigger pinning/scrubbing, SVG/text reveals, 60fps transform-only animations (`gsap-performance`).
- **Motion Primitives** (`ibelick/motion-primitives`)
  - Deps: `motion` + Tailwind CSS (copy-paste or CLI primitives)
  - Best for: text morphs, sliding tabs, spring drawers, dock/toolbar micro-interactions.

## 3. Cursors, Shaders & WebGL/Canvas Immersion
- **Paper Shaders** (`paper-design/shaders`)
  - Package: `npm install @paper-design/shaders-react` (or `@paper-design/shaders` for vanilla JS)
  - Best for: lightweight GPU-accelerated `MeshGradient`, `DotOrbit`, and textured hero backgrounds without heavy Three.js bundles.
- **Cursify** (`ui-layouts/cursify`)
  - Best for: React & Next.js custom cursor effects (magnetic cursors, follow text, spotlight/blur-vignette overlays).
- **Canvas UI** (`DavidHDev/canvas-ui`)
  - Best for: WebGL/WebGPU (`vgpu`) fluid simulations, shader effects, and interactive 3D/canvas scenes layered with live DOM UI.
- **Hyperiux Vault** (`Hyperiux-Immersion-Labs/hyperiux-components`)
  - CLI: `npx hyperiux add <effect>` (e.g. `spider-particles`, `immersive-full-screen-nav`)
  - Best for: high-craft interactive particle/navigation immersion effects when explicitly building experiential sites.
