# Cape Town Stadium (Green Point) — 3D Interactive Seat Selector Design

**Date:** 2026-12-23  
**Status:** Ready for Approval (builder-reviewed)  
**Target Repo:** `MathDestruction/Stadium-seat-selector`  
**Skills Stack:** `MathDestruction/webdev-3d-skills` (Next.js App Router + React Three Fiber + Drei + Tailwind CSS + Zustand)

---

## 1. Intent & Why

This project is a **desktop-first portfolio piece** showcasing an interactive 3D stadium seat selector for **Cape Town Stadium (Green Point / DHL Stadium)** during a marquee **Springboks vs All Blacks** rugby Test match.

Most online ticketing seat maps are flat 2D SVGs that leave buyers guessing what their view actually looks like. Inspired by the visual impact of [`thebuggeddev/football-stadium-kimi`](https://github.com/thebuggeddev/football-stadium-kimi) (StadiView), this project elevates that concept in four ways:
1. **Unmistakable Cape Town identity:** Instead of floating in a dark void, the stadium sits on its real elevated Green Point podium in bright Cape Town daylight, framed by muted background silhouettes of **Table Mountain, Signal Hill, Lion's Head, Green Point Park, and Table Bay / Atlantic Ocean**.
2. **Architectural fidelity with a Blender upgrade path:** The procedural Three.js exterior faithfully captures Cape Town Stadium's signature silhouette (undulating horizontally-ribbed translucent silver-white membrane veil and saddle-curved glass-and-cable roof) behind a clean swap boundary so a refined Blender `.glb` shell can drop in later with zero rework to seats, picking, or cameras.
3. **Progressive 3-stage zoom + multi-seat party booking:** Visitors orbit freely, choose how many seats they need (`1–6`), click a section to zoom in close enough to inspect individual seats, pick their `N` seats, and fly straight into a first-person seated POV with drag-to-look.
4. **Filter-first alternative navigation:** Visitors who don't want to hunt on the 3D model can filter by **party size, stand/location, tier, or ZAR price range** and click any matching section or suggested seat group to fly straight there.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals (v1)
- Accurate, immediately recognizable **Cape Town Stadium** silhouette and 3-tier seating bowl (`100` Lower, `200` Club/Middle, `300` Upper) rendered at a smooth 60fps on desktop browsers (`>= 1280px` primary viewport).
- **Full daytime Cape Town atmosphere** with compass-accurate, restrained background landmarks (Table Mountain, Signal Hill, Lion's Head, Green Point Park, Atlantic/Table Bay + Mouille Point Lighthouse).
- **Springboks vs All Blacks** rugby matchday inside the bowl: regulation rugby pitch with H-posts, lightweight animated players, and an ambient seated crowd.
- **3-stage drill-down camera flow** (`Overview` → `Section Focus` → `Seated POV`) with smooth interpolated camera flights and keyboard/button escape hatches.
- **Party-size (`1–6`) multi-seat selection** with clear selection progress, smart contiguous-seat assistance, and intelligent Seated POV camera placement (middle seat for contiguous groups, first seat for split selections, plus seat-switcher pills).
- **Alternative filter & discovery UI** (location/stand, tier, ZAR price slider, party size) synchronized bidirectionally with the 3D bowl and a 2D stadium minimap.
- **Realistic ZAR pricing (`R250 – R3,500`)** and computed view-quality scores reflecting proximity, halfway-line centrality, elevation, and roof cover.
- Clean **mock reservation summary / confirmation flow** (no live payment backend).
- Full adoption of `MathDestruction/webdev-3d-skills` (`AGENTS.md` + `.agents/skills/`).

### Non-Goals (Deferred to v2+)
- **Time-of-day lighting toggles** (Golden Hour / Sunset / Night glowing-lantern mode) — deferred to a later phase; v1 is bright Cape Town daytime only.
- **Blender-sculpted hero `.glb` exterior** — deferred until Blender MCP access is available; v1 builds a clean procedural `StadiumShell` with a drop-in swap interface.
- **Mobile & narrow-tablet UX** — desktop-first for v1; responsive mobile controls will follow in a later phase.
- **Real ticketing backend, user auth, or payment gateway** — seats, availability, and checkout are deterministic client-side mock data.
- **Multi-event switching (Football / Concerts)** — v1 is exclusively Springboks Rugby.

### Anti-Goals (Failure Modes to Avoid)
- **Background overpowering the hero:** Cape Town landmarks must never look cartoonishly close, overly saturated, or draw-call heavy—they provide spatial context in soft aerial haze while the stadium remains the focal point.
- **Skipping the section zoom stage:** Clicking a section from full orbit must *never* jump straight into a first-person seat (that breaks the progressive drill-down experience).
- **Sluggish 3D interaction or React jank:** Never call React `setState` inside `useFrame`, never let 2D HUD wrappers block `OrbitControls`, and never exceed the WebGL draw-call budget by rendering individual seat meshes without instancing.
- **License contamination:** Do not copy source code or assets from `thebuggeddev/football-stadium-kimi` (PolyForm Noncommercial License 1.0.0); build 100% clean-room original code.

---

## 3. Approaches Considered & Selected Architecture

| Approach | Summary | Trade-Offs | Verdict |
| :--- | :--- | :--- | :--- |
| **A. Modular Procedural R3F + Blender-Ready Shell Boundary** | Next.js App Router + R3F + Drei + Tailwind + Zustand. Decouples `StadiumShell` (procedural approximation of podium, ribbed facade, saddle roof) from `SeatingBowl`, `RugbyMatchStage`, and `CapeTownBackdrop` along a strict 1 unit = 1 m coordinate contract. | Crisp procedural v1 exterior without sculpted micro-detail until Blender pass; fastest path to an accurate, 60fps interactive portfolio piece with zero rework when swapping in a `.glb` shell later. | **Selected** |
| **B. Heavy Parametric / Custom-Shader All-in-Code Shell** | Same R3F stack, investing heavily upfront in custom GLSL fiberglass refraction, full cable-net tension geometry, and dense urban massing so Blender is never needed. | Higher v1 standalone detail, but significantly slower delivery, higher shader risk, and duplicated effort given the planned Blender pass. | Rejected |
| **C. Imperative Vanilla Three.js + GSAP Engine** | Wrap a monolithic Three.js class (mirroring `football-stadium-kimi`) inside a single React canvas component. | Familiar to the reference repo, but conflicts with `webdev-3d-skills` (R3F/Drei conventions) and makes `gltfjsx` Blender asset integration awkward. | Rejected |

---

## 4. Technical Stack & Repository Setup

- **Framework:** Next.js (App Router) + TypeScript (`strict: true`)
- **3D Engine:** `three` + `@react-three/fiber` + `@react-three/drei` (with `<Canvas dpr={[1, 2]}>`, ACES Filmic tone mapping, shadows tuned for daytime performance)
- **Animation:** Frame-rate-independent `useFrame` interpolation (clamped `delta <= 0.1`) with eased cubic/bezier camera flight curves (optionally `maath` or lightweight custom easing—no React re-renders per frame)
- **Styling:** Tailwind CSS + semantic CSS variables
- **State Management:** `zustand` with clean separation between:
  - **Reactive UI store** (camera stage, party size, active filters, selected seats, hovered section/seat metadata, reservation modal state)
  - **Transient 3D refs** (camera flight progress, current camera azimuth/radius for 2D minimap, animated player/crowd state read via `useStore.getState()` inside `useFrame`)
- **Skills Pack Integration:** Copy `AGENTS.md` and `skills/` (`web3d-architect`, `threejs-r3f`, `frontend-design`, `webgl-qa`) from `MathDestruction/webdev-3d-skills` into the repo root and `.agents/skills/` in Phase 0.

### Coordinate System & Blender Swap Contract *(Architect Call)*
Every 3D module and any future Blender `.glb` export MUST obey this shared world contract:
- **Scale:** `1 Three.js unit = 1 meter`
- **Origin `(0, 0, 0)`:** Center spot of the rugby pitch at turf surface level (`y = 0`)
- **Compass Orientation (matching real Green Point, Cape Town):**
  - **Pitch long axis:** North–South along the `Z` axis (`-Z` = North try-line toward Mouille Point / Atlantic Ocean; `+Z` = South try-line toward Table Mountain)
  - **Sidelines:** `-X` = West Grandstand (facing Signal Hill / Green Point Park); `+X` = East Stand (facing V&A Waterfront / Table Bay harbour)
  - **Elevation:** `+Y` = Up; podium deck sits around `y = 6.5 m` outside the bowl perimeter, stadium rim peaks around `y = 48–50 m` on East/West sidelines and dips to `y = 36–38 m` over North/South ends.
- **Exact Ownership Split across Swap Boundary (`src/components/canvas/StadiumShell.tsx`):**
  - **`StadiumShell` (swappable procedural / future Blender `.glb`):** Strictly owns the **exterior architectural envelope** — elevated podium + ceremonial ramps, undulating horizontally-ribbed membrane veil, exterior structural ribs, and a **separately named `RoofCanopy` sub-group** (outer translucent glass/membrane roof + inner clear glass ring + integrated floodlight tension ring). Keeping `RoofCanopy` as a distinct named sub-group ensures a future Blender `.glb` automatically supports the semi-transparent roof cutaway and "Hide Roof" toggle.
  - **`SeatingBowl` (stays procedural / never replaced by shell `.glb`):** Owns the **stepped concrete bowl terraces, tier slabs, vomitories, balustrades, hospitality lounge fascia, and instanced seats**. Because the stepped concrete bowl and instanced seats share one parametric source of truth (`stadium-data.ts`), swapping the exterior `.glb` shell can never cause seats to float or clip.
  - **`RugbyMatchStage` (stays procedural):** Owns the rugby pitch, H-posts, instanced players, ambient crowd, and the **two dynamic North/South LED scoreboards** with the live match clock (so a static `.glb` never breaks the live scoreboard).

---

## 5. Cape Town Stadium & Environment Specification

### 5.1 Architectural Reference Grounding (Mandatory Pre-Build Step)
Before finalizing procedural geometry in Phase 2, the 3D specialist must cross-check public reference photos of Cape Town Stadium (aerial bowl view, Signal Hill overlook view, close-up facade louver profile, and interior roof-ring view) to verify:
1. **Elevated Podium:** Concrete-and-stone trapezoidal/organic concourse deck (~290 m × 265 m stadium footprint on a wider podium) with broad ceremonial ramps/steps on North, East, and South approaches.
2. **Undulating Facade Veil:** Horizontally banded silver-white translucent fiberglass membrane wrapping the stadium's outward-curved ribs. Top edge forms a smooth continuous saddle wave (`y ≈ 48–50 m` at East/West midpoints, dipping to `y ≈ 36–38 m` at North/South ends). Subtle warm structural ribs visible behind the semi-translucent outer bands.
3. **Saddle-Curved Dual-Ring Glass Roof (`RoofCanopy`):** Suspended tensioned roof following the saddle contour, featuring an **outer enamelled translucent silver-grey ring** and a **16 m clear inner glass ring** overlooking the bowl, with **integrated floodlight banks** mounted along the inner tension ring (no external corner floodlight towers).
   - **Roof Opacity & Raycast Pass-Through Rules:**
     - **Establishing Landing (`overview` zoomed out):** Roof renders **solid/realistic** so Cape Town Stadium's architectural silhouette is unmistakably crisp in its surroundings.
     - **Seat-Selection Orbit (`explore` — after clicking "Select Seats", scrolling in past the zoom threshold, or interacting with filters) & Section Focus (`section`):** Roof transitions smoothly to **semi-transparent (~18–22% opacity, `depthWrite: false`)** AND **disables pointer raycasting** (`raycast={() => null}`) so users can clearly see section highlights right through the roof and click straight through it onto any tier—including 300-level Upper and 200-level Club sections.
     - **Manual "Hide Roof" Toggle:** Available in Camera Controls at any time to completely hide the roof (`visible = false`) on demand.
     - **Seated POV (`seated`):** Unless the user explicitly toggled "Hide Roof" on, the roof restores to **full realistic solidity** so looking up from your seat reveals Cape Town Stadium's iconic suspended glass canopy overhead.
4. **Bowl & Seating Geometry (`SeatingBowl`):** Parabolic 3-tier stepped concrete bowl + instanced seats matching Cape Town Stadium's real layout (~55,000 real capacity; rendered as a crisp, dense instanced bowl of ~18,000–45,000 pickable seats tuned for 60fps and `< 100` draw calls):
   - **Lower Bowl (100-level — Blocks 101–128):** 4 stands (West, North, East, South), ~20–24 rows, closest to touchline/in-goal.
   - **Club / Middle Tier (200-level — Blocks 201–224):** Elevated mid-ring with hospitality/business lounge fascia along East & West sidelines, ~10–12 rows.
   - **Upper Tier (300-level — Blocks 301–332):** Steep dramatic upper bowl whose outer row count rises slightly on the East & West sidelines to mirror the stadium's iconic undulating rim, ~18–22 rows.

### 5.2 Rugby Match Stage (Springboks vs All Blacks)
- **Pitch:** Regulation rugby union turf (`120 m × 68 m` total including two `10 m` in-goals; `100 m` field of play along `Z`, `68 m` wide along `X`), mowed grass stripes, crisp white markings (try lines, dead-ball lines, 22m lines, 10m dashed lines, halfway line, 5m & 15m dashed lines), padded sponsor-free touchline hoardings, and tall white **H-shaped rugby goalposts** at both try lines.
- **Stadium Big Screens:** Two dynamic canvas-textured LED scoreboards mounted inside the North & South ends displaying `RSA 24 — 19 NZL · 64:12` (subtle live match clock).
- **Animated Match:** Lightweight instanced low-poly players (15 Springboks in forest green & gold vs 15 All Blacks in black + 1 referee + rugby ball) running a continuous, deterministic scripted phase-play loop (passes, ruck clusters, kicks) purely in `useFrame` (zero React state).
- **Ambient Crowd *(Architect Call for Stage 2 Visibility)*:** Single-draw-call instanced low-poly/sprite spectators occupying unavailable/sold seats (predominantly Springbok green & gold with pockets of black jerseys) with subtle idle sway. Built with a custom per-instance `aSectionId` attribute and shader fade uniform so that:
  - In **Stage 1 (`landing`/`explore`)**, the whole stadium feels packed and alive.
  - In **Stage 2 (`section` focus)**, spectators inside the **currently focused section** smoothly fade out (`alpha → 0`) while the rest of the stadium remains populated—leaving every available and unavailable seat in the focused section 100% unobstructed for crisp seat-by-seat inspection and picking.
  - In **Stage 3 (`seated` POV)**, spectators smoothly fade back in around the user, while staying cleared from all user-selected seats and fading gently within `1.5 m` of the camera lens so heads never clip the view.

### 5.3 Cape Town Daytime Environment (Muted Background Context)
- **Lighting:** Bright, crisp Cape Town afternoon sunlight (`DirectionalLight` positioned northwest-high for realistic Southern Hemisphere afternoon shadows + sky/ground `HemisphereLight` + subtle `<Environment>` IBL). Soft horizon fog (`#cfe3f5` / coastal sky blend) to naturally push background landforms into atmospheric depth.
- **Background Landmarks (Compass-Accurate, Low-Poly & Desaturated):**
  - **South / South-East (`+Z`, distant):** Iconic flat-topped **Table Mountain** massif flanked by **Devil's Peak** to the east, sculpted with clean low-poly cliff facets and muted fynbos/sandstone tones softened by aerial haze.
  - **West / South-West (`-X / +Z`):** **Signal Hill** ridge rising smoothly into **Lion's Head**'s unmistakable peak behind the West Grandstand.
  - **Immediate Surroundings (Restrained Ground Plane):** Stylized **Green Point Park** green lawns/trees and curved access boulevards (Helen Suzman Blvd / Fritz Sonnenberg Rd silhouette) framing the podium so the stadium feels grounded, not floating.
  - **North / North-East (`-Z / +X`):** Calm, sunlit **Atlantic Ocean / Table Bay** water plane extending to the horizon, accented by a small, recognizable red-and-white **Mouille Point Lighthouse** landmark on the northern coastal point.
- **Visual Restraint Rule:** All backdrop meshes use matte/low-contrast materials and stay well outside the camera's orbit sphere so they frame the stadium beautifully without ever competing visually with the seating bowl or HUD.

---

## 6. Interaction, Camera State Machine & Multi-Seat Flow

### 6.1 Camera State Machine (`landing` → `explore` → `section` → `seated`)

| Stage | Roof State | Camera Behavior | 3D Hover & Click Semantics | Escape / Navigation |
| :--- | :--- | :--- | :--- | :--- |
| **0. `landing`** *(Establishing Hero View)* | **Solid / realistic** (unless user toggled "Hide Roof"). | Zoomed-out hero orbit framing Cape Town Stadium in the center with Table Mountain, Signal Hill, Green Point Park, and Table Bay visible around it. User can freely orbit to admire the venue. | Clean arrival HUD with prominent **"Select Seats"** CTA (plus Filter Panel access). Clicking **"Select Seats"**, scrolling in past the zoom threshold, or picking a filter smoothly transitions to `explore` (zooming closer to the bowl). | — |
| **1. `explore`** *(Seat-Selection Orbit)* | **Semi-transparent (~20% opacity) with raycast pass-through** (or completely hidden if "Hide Roof" toggled). | Closer 360° stadium orbit focused on the seating bowl; user can still orbit freely or zoom back out to `landing`. | Hovering any seating block highlights the entire **Section** vividly right through the semi-transparent roof, with a floating cursor tooltip showing section name, tier, ZAR price range, available seats, and whether it fits the current `partySize`. **Clicking a section** flies smoothly to Stage 2 (`section`). | **"Reset View"** (`R`) returns to `landing`. |
| **2. `section`** *(Section Focus)* | **Semi-transparent with raycast pass-through** (or hidden if toggled); focused section's crowd fades out for unobstructed picking. | Camera smoothly flies along a cubic/bezier arc (clearing the roof rim cleanly) to an angled close-up framing the chosen section so individual rows and seats are large and effortlessly clickable. Restricted local orbit/pan lets the user nudge their angle without losing the section. | Hovering individual seats shows a tooltip: `Section 108 · Row 6 · Seat 14 · R2,450 · 94% View` (or `Unavailable`). Clicking selects seats (turning all selected seats **vibrant Springbok green**). Once all `N` seats are selected (`N of N`), the user confirms by clicking the prominent **"View from Seat(s)"** button—no abrupt auto-jump, so seats can be reviewed or swapped first. | **"Back to Stadium"** button or `Esc` returns to `explore` (preserves party size; clears or prompts on partial selection). |
| **3. `seated`** *(First-Person POV)* | **Solid / realistic** overhead canopy (unless "Hide Roof" is toggled on); ambient crowd visible with `1.5 m` lens clearance. | Triggered explicitly when the user clicks **"View from Seat(s)"** after filling `N of N` seats. Camera flies smoothly down into eye height (`+1.15 m` above seat floor) facing the rugby center spot. Drag-to-look (clamped yaw ±85°, pitch -35° to +40°) + scroll FOV zoom (`38°–68°`). | **Multi-seat landing rule:**<br>• **Contiguous seats (same section & row, consecutive seat numbers):** Camera lands in the **middle seat** (`selectedSeats[Math.floor((N - 1) / 2)]`).<br>• **Split / non-contiguous seats:** Camera lands in the **first selected seat** (`selectedSeats[0]`).<br>• Bottom **Seat Switcher pills** (`Seat 1 · Seat 2 · …`) glide smoothly between every seat in the group. | **"Change Seats"** returns smoothly to Stage 2 (`section`) with selected seats preserved in green for easy editing; **"Back to Stadium"** or `Esc` returns to `explore`. |

### 6.2 Party-Size & Multi-Seat Selection Rules
- **Party Size Control (`1 – 6` seats, default `1`):** Always accessible in `landing`, `explore`, and `section` stages via a clean segmented stepper in the top/filter HUD.
- **Changing Party Size Mid-Selection:** If a user lowers `partySize` below their current selected count, trim excess seats from the end; if they raise `partySize`, keep existing selections and update the progress indicator (`2 of 4 seats selected`).
- **One-Click Contiguous Group Pick vs Custom Pick:**
  - When `partySize > 1` and `selectedSeats.length === 0`, hovering an available seat in Stage 2 automatically checks if `partySize` contiguous seats exist starting/centered at that seat in the same row. If yes, a luminous gold outline previews all `N` seats together, and **one click selects the entire contiguous block** (turning all `N` seats green immediately).
  - A subtle toggle (`Keep seats together` ON by default, switchable to `Pick individually`) lets users intentionally pick split/custom seats one by one until `selectedSeats.length === partySize`.
  - Clicking an already-selected green seat deselects it (letting the user swap any seat effortlessly before clicking **"View from Seat(s)"**).
- **Selected Seat Visuals:**
  - Available seat: subtle tier-coded architectural tone
  - Unavailable / sold seat: muted cool slate (non-clickable)
  - Hovered preview seat(s): luminous Springbok gold ring/emissive highlight
  - Selected seat(s): **vibrant Springbok green** (`#16A34A` / `#0F7A52`) with a crisp highlight beacon so the chosen group pops unmistakably against the section

### 6.3 Alternative Filter-Driven Seat Discovery
A collapsible left-side **Find Seats** panel gives users a complete non-3D path to locate seats:
- **Party Size:** `1 – 6` stepper (synced globally).
- **Price Range (ZAR):** Dual-thumb slider (`R250` to `R3,500`) + quick budget chips (`Under R600`, `Mid-Range`, `Prime Halfway`).
- **Location / Stand:** Filter chips for `All Stands`, `West Grandstand`, `East Stand`, `North End`, `South End`.
- **Tier:** Filter chips for `All Tiers`, `Lower Bowl (100s)`, `Club Tier (200s)`, `Upper Tier (300s)`.
- **Live 3D Sync:** Adjusting any filter from `landing` automatically transitions into `explore` (semi-transparent roof), dims non-matching sections in the 3D bowl, and brightly highlights matching sections that have at least `partySize` available seats right through the roof.
- **Ranked Matching Results List:** Shows top matching sections sorted by **Best Value**, **Lowest Price**, or **Highest View Score**, displaying section name, stand/tier, price per seat (and total for `partySize`), view score, and roof cover badge. Clicking any result flies the camera straight to **Stage 2 (`section`)** focused on that section.

### 6.4 Pricing (ZAR) & View Score Model
Deterministic, realistic Springboks vs All Blacks Test pricing in South African Rand (`R`):

| Zone | Blocks | Approx. Price / Seat | Typical Perks |
| :--- | :--- | :--- | :--- |
| **Club / Hospitality Halfway** | 200-level East/West center | `R2,400 – R3,500` | Padded club seat, lounge access, covered roof, prime halfway line |
| **Lower Bowl Halfway** | 100-level East/West center | `R1,650 – R2,600` | Pitchside atmosphere, close to action, partial/full roof cover |
| **Club Corners & Ends** | 200-level North/South & corners | `R1,200 – R1,950` | Elevated panoramic angle, covered roof, club concourse |
| **Lower Bowl Corners & Ends** | 100-level North/South & corners | `R750 – R1,450` | Behind try-lines & corners, electric atmosphere |
| **Upper Tier Sidelines** | 300-level East/West | `R650 – R1,150` | Tactical birds-eye view, sheltered under glass roof |
| **Upper Tier Ends** | 300-level North/South | `R250 – R550` | Budget-friendly Test seats, full-bowl panorama |

- **View Score (`40% – 99%`):** Weighted function of halfway-line centrality (`|cos(angle)|` relative to East/West sidelines), radial distance from center spot, tier sightline elevation, and whether the seat sits beneath the stadium roof canopy.
- **Availability Seeding:** Deterministic pseudo-random generator seeded per block/row so ~68% of seats are sold (populating the ambient crowd) and ~32% are available in realistic clusters of 1–6 adjacent seats (guaranteeing every section has valid multi-seat options when matching filters).

---

## 7. 2D HUD & Visual Direction

### Visual Language (Daytime Cape Town Architectural)
- **Theme:** Bright, crisp **daytime translucent architectural glass** (`rgba(255, 255, 255, 0.84)` with `backdrop-blur-md` and delicate `1px` cool-slate hairline borders) paired with **Springbok Forest Green (`#0B4F3A`)** primary actions, **Springbok Gold (`#D4A73A`)** active/highlight accents, and **Table Mountain Slate (`#16202A`)** crisp typography.
- **Restraint:** No thick comic-book borders or heavy opaque boxes obscuring the sunlit stadium. Cards sit neatly at the viewport perimeter so the center ~65–70% of the desktop screen is unobstructed 3D canvas.
- **Pointer-Events Discipline:** The HUD root container uses `pointer-events-none`; only interactive panels, buttons, and tooltips apply `pointer-events-auto`.

### Desktop Layout Wireframe (`>= 1280px`)
```text
+---------------------------------------------------------------------------------+
| [Cape Town Stadium · Springboks vs All Blacks]   [Stage Breadcrumb]   [Party: 2]|
+---------------------------------------------------------------------------------+
| +--------------------+                                   +--------------------+ |
| | FIND SEATS (Filter)|                                   | 2D STADIUM MINIMAP | |
| | - Party: [1..6]    |                                   | (Camera cone +     | |
| | - Stand / Tier     |        3D INTERACTIVE CANVAS      |  active section)   | |
| | - ZAR Price Slider |     (Cape Town Stadium +          +--------------------+ |
| | - Matching Blocks  |      Table Mountain backdrop)     +--------------------+ |
| |   [Click -> Zoom]  |                                   | SELECTION CARD     | |
| +--------------------+                                   | Block / Row / Seat | |
|                                                          | ZAR Total · View % | |
|                                                          | Perks & Roof Badge | |
|                                                          | [View from Seat(s)]| |
|                                                          +--------------------+ |
| +-------------------------+  +-----------------------------+                    |
| | CAMERA CONTROLS         |  | STAGE ACTION BAR            |                    |
| | [Reset][+][-][Hide Roof]|  | [Select Seats] / [View Seat]|                    |
| +-------------------------+  | / [Change Seats · 1 · 2 · 3]|                    |
|                              +-----------------------------+                    |
+---------------------------------------------------------------------------------+
```
- **Stage Breadcrumb (Top Center):** `1. Stadium` → `2. Section 108` → `3. Seat View` (clickable to step back at any time).
- **Stage Action Bar (Bottom Center):**
  - In `landing`: prominent **"Select Seats →"** button (also triggered automatically by scrolling in).
  - In `explore`: subtle prompt (`Click any section to zoom in`).
  - In `section`: **"← Back to Stadium"** + live selection pill (`2 of 2 seats selected`) + highlighted green **"View from Seat(s)"** button once `N of N` seats are chosen.
  - In `seated`: **"← Change Seats"** button (keeps seats highlighted in green in Stage 2) + **"Back to Stadium"** + **Seat Switcher pills** (`Seat 1 · Seat 2 · …`) when `partySize > 1`.
- **Selection Card (Right):** Adapts smoothly per stage:
  - In `landing`/`explore`: shows a curated **"Best Available"** suggestion for the chosen `partySize` (or hovered section summary).
  - In `section`: shows live multi-seat slot tracker (`Seat 1 ✓ · Seat 2 ✓`), ZAR subtotal, perks, and **"View from Seat(s)"** CTA enabled once `N of N` seats are filled.
  - In `seated`: shows currently viewed seat details, group total in ZAR, perks checklist, and **"Reserve X Seat(s)"** CTA opening a clean mock Booking Confirmation modal (booking reference code, seat breakdown, ZAR total, and "Start New Search").

---

## 8. Module Map & Agent Ownership (`webdev-3d-skills`)

```text
src/
├── app/
│   ├── layout.tsx                  # Fonts, metadata, semantic CSS tokens
│   ├── page.tsx                    # Server shell dynamically importing client StadiumExperience
│   └── globals.css                 # Tailwind + Cape Town daytime design tokens
├── components/
│   ├── canvas/                     # [3D Scene Specialist — 'use client']
│   │   ├── StadiumCanvas.tsx       # R3F <Canvas>, lighting, fog, sky, Suspense boundary
│   │   ├── StadiumShell.tsx        # Procedural exterior shell + named RoofCanopy (Blender GLB slot)
│   │   ├── SeatingBowl.tsx         # Stepped concrete bowl + instanced 100/200/300 seats & picking
│   │   ├── RugbyMatchStage.tsx     # Regulation rugby pitch, H-posts, scoreboards, players & crowd
│   │   ├── CapeTownBackdrop.tsx    # Table Mountain, Signal Hill, Lion's Head, park & Table Bay
│   │   └── CameraRig.tsx           # 4-state camera machine (landing/explore/section/seated)
│   └── ui/                         # [Frontend & UI/UX Engineer — 'use client']
│       ├── HudShell.tsx            # pointer-events-none overlay container & keyboard shortcuts
│       ├── TopHeader.tsx           # Match badge, stage breadcrumb, party-size stepper
│       ├── FilterPanel.tsx         # Location, tier, ZAR price slider & matching sections list
│       ├── SelectionCard.tsx       # Section/seat summary, multi-seat slots, perks & Reserve CTA
│       ├── Minimap.tsx             # 2D interactive bowl overview synced with camera & highlights
│       ├── HoverTooltip.tsx        # Floating 3D-projected section/seat tooltip
│       ├── BottomActionBar.tsx     # Select Seats, View from Seat(s), Change Seats, Hide Roof
│       └── ReservationModal.tsx    # Mock booking confirmation receipt
├── lib/
│   ├── stadium-data.ts             # Cape Town Stadium block geometry config, ZAR pricing, view score
│   ├── seat-selection.ts           # Pure unit-tested multi-seat contiguous search & POV seat picker
│   └── camera-math.ts              # Pure unit-tested camera targets & cubic bezier flight paths
├── stores/
│   └── stadium-store.ts            # Zustand UI store (incl. hideRoof toggle) + transient 3D refs
└── types/
    └── stadium.ts                  # Shared TypeScript interfaces for sections, seats, filters, stages
public/
└── models/                         # Reserved for future Blender-exported cape-town-stadium-shell.glb
```

---

## 9. Phased Build Roadmap

- **Phase 0 — Project Bootstrap & Skills Integration:** Scaffold Next.js App Router + TypeScript + Tailwind + R3F + Drei + Zustand + Vitest, copy `AGENTS.md` and `skills/` from `MathDestruction/webdev-3d-skills`, verify clean build & lint.
- **Phase 1 — Domain Data, Pricing & Pure Logic (TDD):** Define Cape Town Stadium's 100/200/300 section layout, ZAR pricing/view-score engine, deterministic availability generator, contiguous multi-seat helper, POV landing-seat resolver, and camera target math—all verified with unit tests.
- **Phase 2 — Architectural 3D Stadium & Cape Town Environment:** Cross-check reference photos of Cape Town Stadium, build `StadiumShell` (podium, ramps, undulating ribbed membrane veil, named `RoofCanopy` with smooth semi-transparent fade + raycast pass-through + Hide Roof support), `RugbyMatchStage` (pitch, H-posts, dynamic North/South scoreboards, animated Springboks vs All Blacks players), and muted `CapeTownBackdrop` (Table Mountain, Signal Hill, Lion's Head, Green Point Park, Table Bay + Mouille Point Lighthouse) in full Cape Town daylight.
- **Phase 3 — Instanced Seating Bowl, Crowd & Camera Rig:** Build stepped concrete tiers + high-density instanced `SeatingBowl` (section-level hover visible through semi-transparent roof in `explore`; unobstructed green multi-seat selection in `section`), single-draw-call ambient crowd with per-section Stage 2 fade & `1.5 m` POV lens fade, and smooth `CameraRig` (`landing` → `explore` → `section` → `seated` with drag-to-look & group seat-switcher flights).
- **Phase 4 — Daytime Architectural HUD, Filter Panel & Minimap:** Build `TopHeader`, `FilterPanel` (location/tier/price/party-size synced to 3D bowl), `SelectionCard`, `Minimap`, `HoverTooltip`, `BottomActionBar` (`Select Seats`, `View from Seat(s)`, `Change Seats`, multi-seat POV switcher pills, `Hide Roof` toggle), and `ReservationModal`.
- **Phase 5 — Polish, WebGL QA & Portfolio Verification:** Run the `webgl-qa` audit in live headless browser (zero console/shader errors, draw-call count `< 100`, GPU geometry/texture disposal verification, HUD pointer-events check, full `landing` → `explore` → `section` → `seated` E2E & multi-seat verification, visual screenshot review from all angles).

### Future Phases (Post-v1)
- **v2.1 — Blender Hero Shell Pass:** Replace procedural exterior/roof inside `StadiumShell.tsx` with a compressed `cape-town-stadium-shell.glb` (`gltf-transform` + `gltfjsx`) containing the named `RoofCanopy` group and adhering to the Phase 1 coordinate contract.
- **v2.2 — Time-of-Day Lighting:** Add Golden Hour & Night modes (illuminated translucent lantern facade + floodlight cones).
- **v2.3 — Mobile & Tablet Responsive Experience:** Bottom-sheet filters and touch-friendly pinch/tap picking.

---

## 10. What's Left to the Builder

To keep planning nimble, the following implementation details are intentionally left to the engineering builder:
- Exact instanced seat count tuning (within ~18,000–45,000 seats) to guarantee 60fps and `< 100` draw calls while keeping rows/blocks visually dense and true to Cape Town Stadium's proportions.
- Exact easing curves, flight durations (`0.7s – 1.4s`), and FOV ranges for camera transitions.
- Procedural texture generation (canvas textures for turf stripes, facade louver normal/roughness maps, scoreboard canvas) vs lightweight PBR shaders.
- Font pairing (modern geometric sans + crisp tabular numerals for ZAR prices/seat numbers) and exact Tailwind spacing/animation polish.
- Choice of test runner setup (Vitest for pure logic + Playwright/Chrome DevTools MCP for live WebGL QA).
