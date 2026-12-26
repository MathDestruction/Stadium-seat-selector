# Cape Town Stadium visual fidelity

> **For agentic workers** Use Superpowers subagent-driven development for independent scene work and test-driven development for the shared camera and selection changes.

**Goal** Improve the current four-view journey from Green Point to the seat. The approved baseline is the creative review at febad02, with the daytime procedural scene described in ../specs/2026-12-23-cape-town-stadium-seat-selector-design.md. Keep seat IDs, availability, prices and the interactive journey. Defer booking features, new game modes, Blender and backend work.

**Environment** Next 15, React 19, R3F 9, Three 179 and Zustand. Use the work branch, local assets and deterministic generation. Follow AGENTS.md. Prefer instancing and merged geometry, dispose resources, keep the scene mounted, and keep per-frame work off the React render path.

## Visual direction

Give a visitor a sense of arriving at a sunny Cape Town Test. Preserve the white saddle roof, the open blue water and the recognizable silhouette of Table Mountain. Reserve the crispest edges for the venue. Move the focus from the stadium to a seating block, a selected group, then the field.

Use pearl #f9fbfa on glass, ink #112b28, deep Springbok green #06543e, gold #efb640, available blue #1860b9 and slate #586e74. Use a single humanist sans with clear numerals, 18–20 px for the match, 14 px controls, 13 px details. Keep the scene full bleed. Borrow the green and gold from the scoreboard and give the match its own distinctive small stadium mark. Keep the main action centered. Keep secondary roof/reset actions to the side. Let the hero breathe.

Desktop                              Narrow
~~~
[stadium / match]       [party]      [stadium / match] [roof]

         live stadium                     live stadium

[roof/reset]    [action]             [party] [action]
~~~

## Tasks and checks

- [x] 1. Camera and motion. In tests/camera-math.test.ts project the roof and all section seats at 1440×900, 1280×720 and 390×844. First reproduce weak framing. In src/lib/camera-math.ts derive landing, explore and focus poses from aspect and section bounds. Aim for 55–65% desktop width for the hero and Section 201 with margin for the near tier. In CameraRig.tsx adapt on resize, respect reduced motion and use a level yaw sweep for the seated turn. Preserve eye height, zoom, drag and reset. Check that clamps do not override endpoints.
- [x] 2. Coast and city. In CapeTownBackdrop.tsx and its texture functions in src/lib/procedural-textures.ts, reduce repetitive patterns on rock, windows and trees, create atmospheric depth, integrate the shore, preserve the flat top and inspect both mountain and bay views. Add a deterministic test for new terrain or depth math. Keep the skyline and the palette consistent with the light in StadiumCanvas.tsx.
- [x] 3. Architecture. In StadiumShell.tsx and its texture functions, separate pearl membrane, softer roof seams, shadowed entrances, contact shading, paving and scale cues including supporters. In explore and section, clear the roof above the seats while preserving the outline. Verify entrance alignment and roof states. Test geometry placement or fade thresholds.
- [x] 4. Match and crowd. In RugbyMatchStage.tsx, AmbientCrowd.tsx and their textures, establish an attacking phase, bent silhouettes, subdued turf, visible hoarding and varied spectators. Gate crowd detail by stage and respect reduced motion. Test formation bounds or crowd placement. Preserve sightlines, posts and scoreboard.
- [x] 5. Section and seat visibility. In SeatingBowl.tsx and dedicated helpers, align tinted section surfaces and a high contrast hover perimeter to aisles. Keep available chairs blue, unavailable muted, selected green. Add white-edged selection indicators. Verify with real pointer hits, hover and selection through both roof states. Check first and last rows and grayscale distinction.
- [x] 6. HUD. In StadiumExperience.tsx, globals.css, page.tsx and UI components, replace placeholder controls. Reproduce the white-on-white failure and fix the pressed state with an opaque dark fill. Use “Choose a section”, a seat key and real row and seat identifiers across stages. Fit phone controls and tooltips. Check keyboard focus, reduced motion, loading and readable labels with 4.5:1 contrast. Match initial poster to a render of the revised scene.
- [x] 7. Verify. Run npm test, npm run typecheck and npm run build. Capture a fresh production walk in Chromium and compare the original and revised frames at matching sizes. Inspect the console, draw calls, resources during toggles, resize, orbit and actual seat picking. Report software rendering limitations.

## Review focus

1. Rapid interruption and resize can cause inherited orbit bounds to force a jump or re-enter a stage.
2. Distant terrain must fade without leaving a rectangular edge on the sea.
3. Decorative overlays must never capture a seat click. Distinguish a drag from a deliberate pick.
4. Adjacent seats and split rows must remain identifiable without relying on colour.
5. Fit the smallest screen without obscuring the active group. Test the first frame before and after WebGL has painted.


## Results

See the [visual improvement guide](../../visual-fidelity.md) for framing measurements, reproduction steps and the remaining physical-device checks. The project passed all 84 automated tests, strict type checking and a production build, including a clean installation from the lockfile. Chromium selected the same pair in Section 201 using desktop mouse input and phone touch emulation. The captures use software rendering.
