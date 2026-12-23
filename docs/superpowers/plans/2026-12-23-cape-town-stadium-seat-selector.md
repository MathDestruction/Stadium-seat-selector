# Cape Town Stadium (Green Point) 3D Seat Selector — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a desktop-first interactive 3D seat selector for Cape Town Stadium (Green Point / DHL Stadium) hosting a daytime Springboks vs All Blacks rugby Test match, featuring a muted Cape Town backdrop (Table Mountain, Signal Hill, Lion's Head, Green Point Park, Table Bay), 4-stage camera drill-down (`landing` → `explore` → `section` → `seated`), roof semi-transparent pass-through + Hide Roof toggle, party-size (`1–6`) multi-seat picking, filter-driven discovery, ZAR pricing (`R250–R3,500`), and screen-recorded visual review milestones.

**Architecture:** Next.js App Router + TypeScript (strict) + React Three Fiber + Drei + Tailwind CSS + Zustand following `MathDestruction/webdev-3d-skills`. All 3D modules share a `1 unit = 1 meter` world centered on the pitch spot `(0, 0, 0)` with `+Z` South (Table Mountain) and `-X` West (Signal Hill). `StadiumShell` cleanly isolates the exterior podium, ribbed veil, and named `RoofCanopy` for a future Blender `.glb` swap without affecting `SeatingBowl`, `RugbyMatchStage`, or `CameraRig`.

**Tech Stack:** Next.js App Router, React 19, TypeScript (strict), Tailwind CSS, Three.js, `@react-three/fiber`, `@react-three/drei`, `zustand`, `lucide-react`, `vitest`, Playwright + `google-chrome` + `ffmpeg` (for automated WebGL QA & review screen recordings).

**Spec:** [`docs/superpowers/specs/2026-12-23-cape-town-stadium-seat-selector-design.md`](../specs/2026-12-23-cape-town-stadium-seat-selector-design.md)

## Global Constraints

- **Desktop-first v1:** Primary target viewport `>= 1280px`; bright Cape Town daytime only (no time-of-day toggle in v1).
- **Zero license contamination:** 100% clean-room original code and procedural assets (no code/assets copied from `thebuggeddev/football-stadium-kimi`).
- **Skills pack compliance (`MathDestruction/webdev-3d-skills`):** Copy `AGENTS.md` and `.agents/skills/` into the repo. Isolate `<Canvas>` and all R3F hooks behind `'use client'` and dynamic `{ ssr: false }`. Never call React `setState` inside `useFrame`; clamp `delta <= 0.1`. Dispose manually created geometries, materials, and textures on unmount.
- **WebGL budget:** `<Canvas dpr={[1, 2]}>`, total draw calls `< 100`, zero console errors, zero shader warnings, zero WebGL context loss.
- **HUD pointer-events & modern web standards:** HUD root wrapper uses `pointer-events-none`, interactive controls use `pointer-events-auto`. Native `<dialog>` with `.showModal()` for `ReservationModal`; native `<input type="range">` for price controls; semantic landmarks and keyboard navigation (`Esc`, `R`, `Tab`); restrained sentence-case copy (no ALL-CAPS eyebrow spam or decorative arrows).
- **World coordinate contract:** `1 unit = 1 m`, pitch center `(0, 0, 0)`, `-Z` North (Mouille Point / Table Bay), `+Z` South (Table Mountain), `-X` West Grandstand (Signal Hill), `+X` East Stand (V&A Waterfront). Bowl angle `theta = 0` at `+X` East, `π/2` at `+Z` South, `π` at `-X` West, `3π/2` at `-Z` North.
- **Review recordings:** Record H.264 `.mp4` screen recordings + keyframe `.png`s at **Review Stage 1 (Task 6)** and **Review Stage 2 (Task 9)** into the conversation artifact directory and attach via `attach_project_resource`.

## Review Focus

Five high-impact failure modes implied by the spec that tests and QA must pin explicitly:
1. **Lowering `partySize` below already-selected seats** — must trim excess selected seats from the end and update active POV seat safely without out-of-bounds crashes or stale green pins.
2. **Clicking unavailable seats or hovering near row boundaries with `partySize > 1`** — clicking an unavailable seat must never select or trigger POV; contiguous group search must stay strictly within the same section and row, never wrapping across aisles or jumping over occupied seats.
3. **Roof raycast occlusion during `explore` and `section` stages** — `RoofCanopy` must never intercept pointer hover/click events over 200-level Club or 300-level Upper seats even while semi-transparent (`opacity ≈ 0.18`).
4. **Switching sections or returning via "Change Seats" / `Esc`** — returning from `seated` via **"Change Seats"** must preserve all selected green seats and keep `View from Seat(s)` ready; switching to a *different* section or escaping to `explore` with partial seats must cleanly reset partial selection so users cannot hold phantom seats across sections.
5. **Empty filter match state (impossible ZAR range + stand/tier + party size)** — must render a clear empty-state message with a one-click **"Reset filters"** action instead of crashing or dimming the entire stadium with no escape hatch.

---

### Task 1: Project Bootstrap, Skills Pack Integration & Core Types

**Files:**
- Create: `AGENTS.md`, `.agents/skills/{web3d-architect,threejs-r3f,frontend-design,webgl-qa}/SKILL.md`
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `public/models/.gitkeep`
- Create: `src/types/stadium.ts`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`
- Test: `tests/smoke.test.ts`

- [ ] Copy `AGENTS.md` and `skills/` into `.agents/skills/` from `MathDestruction/webdev-3d-skills`.
- [ ] Scaffold Next.js App Router + React 19 + TypeScript (strict) + Tailwind + Three.js + `@react-three/fiber` + `@react-three/drei` + `zustand` + `lucide-react` + `vitest`.
- [ ] Define shared TypeScript interfaces (`CameraStage`, `StandName`, `TierId`, `SortMode`, `SectionMeta`, `SeatMeta`, `FilterState`, `HoverTarget`, `CameraSnapshot`) in `src/types/stadium.ts`.
- [ ] Configure Cape Town daytime design tokens, `<dialog:modal>` overscroll rules, and native `<input type="range">` styling in `src/app/globals.css`.
- [ ] Verify `npx vitest run && npx tsc --noEmit && npm run build` and commit.

### Task 2: Domain Data, ZAR Pricing & Pure Selection / Camera Logic (TDD)

**Files:**
- Create: `src/lib/stadium-data.ts`, `src/lib/seat-selection.ts`, `src/lib/camera-math.ts`
- Test: `tests/stadium-data.test.ts`, `tests/seat-selection.test.ts`, `tests/camera-math.test.ts`

- [ ] Write failing unit tests covering deterministic generation, saddle rim height, ZAR pricing hierarchy, view score bounds, clustered availability, `filterSections` empty match (Review Focus #5), `findContiguousBlock` boundary safety (Review Focus #2), `clampSelectionToPartySize` (Review Focus #1), `resolvePovSeat`, and `camera-math` poses/arcs.
- [ ] Implement `stadium-data.ts` (76 sections across 100/200/300 tiers, ~22k–25k seats, undulating 300-level row count, `R250–R3,500` pricing, deterministic clustered availability).
- [ ] Implement `seat-selection.ts` and `camera-math.ts`.
- [ ] Run `npx vitest run` to verify PASS and commit.

### Task 3: Zustand Store & Transient 3D Ref Bridge (TDD)

**Files:**
- Create: `src/stores/stadium-store.ts`
- Test: `tests/stadium-store.test.ts`

- [ ] Write failing store tests verifying `landing` → `explore` filter auto-transition, section switching clearing partial seats (Review Focus #4), `changeSeats()` preserving selected seats (Review Focus #4), `setPartySize()` trimming excess seats (Review Focus #1), and `enterSeatedView()` guard + POV seat selection.
- [ ] Implement `transientScene` mutable ref object and `useStadiumStore`.
- [ ] Run `npx vitest run` to verify PASS and commit.

### Task 4: Cape Town Stadium Shell, Rugby Match Stage & Cape Town Backdrop

**Files:**
- Create: `src/lib/procedural-textures.ts`
- Create: `src/components/canvas/StadiumShell.tsx`
- Create: `src/components/canvas/RugbyMatchStage.tsx`
- Create: `src/components/canvas/CapeTownBackdrop.tsx`

- [ ] Build disposable `CanvasTexture` generators for regulation rugby pitch, horizontal PTFE louvered membrane veil, and live North/South LED scoreboards.
- [ ] Build `StadiumShell` with elevated podium (`y = 0..6.5`), 3 ceremonial ramps, 72 instanced outward-bowed ribs, lofted saddle membrane veil, crown fascia, and named `<group name="RoofCanopy">` with `raycast={() => null}` on every roof mesh (Review Focus #3), smooth opacity fade (`0.94 ↔ 0.18`), and `hideRoof` visibility toggle.
- [ ] Build `RugbyMatchStage` with pitch markings, H-posts, perimeter boards, live ticking scoreboards (`RSA 24 — 19 NZL`), and instanced animated Springboks vs All Blacks phase-play loop inside `useFrame`.
- [ ] Build muted `CapeTownBackdrop` outside camera orbit (`r > 175 m`): Green Point Park + instanced trees, coastal roads, Table Bay water + Mouille Point Lighthouse, Table Mountain + Devil's Peak (`+Z`), and Signal Hill + Lion's Head (`-X/+Z`).
- [ ] Verify `npx tsc --noEmit && npm run build` and commit.

### Task 5: Instanced Seating Bowl, Per-Section Fading Crowd & 4-Stage Camera Rig

**Files:**
- Create: `src/components/canvas/SeatingBowl.tsx`
- Create: `src/components/canvas/AmbientCrowd.tsx`
- Create: `src/components/canvas/CameraRig.tsx`
- Create: `src/components/canvas/StadiumCanvas.tsx`
- Create: `src/components/StadiumExperience.tsx`
- Modify: `src/app/page.tsx`

- [ ] Build `SeatingBowl` with 3 merged stepped concrete tier meshes, hospitality balustrade ring, 1 single `InstancedMesh` of pickable seats with imperative color updates (Springbok Gold hover through semi-transparent roof, Springbok Green selected seats + beacon markers), and drag-guarded pointer picking.
- [ ] Build `AmbientCrowd` single `InstancedMesh` with `onBeforeCompile` idle sway, focused-section discard in `section` stage, and `1.8 m` lens clearance discard in `seated` stage.
- [ ] Build `CameraRig` (4-stage cubic-arc flight state machine, `OrbitControls` + zoom thresholds + seated drag-to-look + `window.__STADIUM_DEBUG__` hook).
- [ ] Wire `StadiumCanvas` (offline procedural `<Environment><Lightformer /></Environment>`, coastal daylight sky dome, fog) + dynamic `{ ssr: false }` `StadiumExperience` with temporary Stage 1 review controls.
- [ ] Verify `npx vitest run && npx tsc --noEmit && npm run build` and commit.

### Task 6: Screen-Recording Harness & Review Stage 1

**Files:**
- Create: `scripts/record-review.py`

- [ ] Ensure `ffmpeg` is installed.
- [ ] Write `scripts/record-review.py` supporting `--stage 1` and `--stage 2` using Playwright + headless Chrome SwiftShader at `1280×720`, transcoding `.webm` → H.264 `.mp4`.
- [ ] Record `review-stage-1-3d-stadium.mp4` + 6 keyframes, verify `consoleErrors === 0` and `drawCalls < 100`, visually inspect every keyframe PNG, fix any defects and re-record if needed.
- [ ] Commit script, attach `.mp4` via `attach_project_resource`, publish `review_stage_1_3d_stadium.md`, and pause for Review Stage 1 sign-off.

### Task 7: Daytime Architectural HUD — Header, Filter Panel, Minimap & Tooltip *(Stage 2)*

**Files:**
- Create: `src/components/ui/HudShell.tsx`, `TopHeader.tsx`, `FilterPanel.tsx`, `Minimap.tsx`, `HoverTooltip.tsx`

- [ ] Build `pointer-events-none` `HudShell` with landmarks, `aria-live="polite"` announcer, and global keyboard shortcuts (`Esc`, `R`).
- [ ] Build `TopHeader` (match badge, clickable stage breadcrumb, party size `1–6`), `FilterPanel` (stand, tier, native dual ZAR price range sliders, sort, ranked sections list, empty state + `Reset filters`), interactive SVG `Minimap` synced to `transientScene.camAzimuth` via rAF, and `HoverTooltip`.

### Task 8: Selection Card, Bottom Action Bar & Native `<dialog>` Reservation Modal *(Stage 2)*

**Files:**
- Create: `src/components/ui/SelectionCard.tsx`, `BottomActionBar.tsx`, `ReservationModal.tsx`
- Modify: `src/components/ui/HudShell.tsx`, `src/components/StadiumExperience.tsx`

- [ ] Build adaptive `SelectionCard` (`Keep seats together` toggle, multi-seat slot tracker, ZAR subtotal, perks, `View from Seat(s)` / `Reserve` CTA), `BottomActionBar` (`Select seats`, `Hide roof`, camera tools, `Change seats`, Seat 1·2·3 switcher pills), and native `<dialog>` `ReservationModal`.
- [ ] Swap temporary Stage 1 bar in `StadiumExperience.tsx` for full `HudShell`.

### Task 9: Full End-to-End WebGL QA Audit & Review Stage 2 Recording *(Stage 2)*

**Files:**
- Modify: `scripts/record-review.py`

- [ ] Execute `--stage 2` E2E capture exercising full `landing` → `explore` → filter sync → empty state reset → `section` 3-seat green pick → `seated` middle-seat POV + seat switcher → `Change seats` preserved → `Hide roof` → `<dialog>` Reserve modal + 10-cycle GPU leak check.
- [ ] Inspect all 8 keyframes, fix any polish issues, commit, attach `review-stage-2-full-experience.mp4`, and publish `review_stage_2_full_experience.md`.
