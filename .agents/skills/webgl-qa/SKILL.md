---
name: webgl-qa
description: >-
  WebGL, Three.js, and React Three Fiber QA and performance verification
  checklist. Use when auditing a 3D web app for console/shader errors, GPU
  memory leaks, excessive draw calls, canvas resize bugs, HUD pointer-event
  conflicts, or LCP/FPS regressions before shipping.
---

# QA, Performance & Visual Debugger — WebGL / 3D Checklist

Use this checklist alongside `chrome-devtools`, `debug-optimize-lcp`, `memory-leak-debugging`, `a11y-debugging`, and `verification` whenever verifying a 3D web feature.

## 1. Console & Shader Health
- Open the running page and confirm **zero uncaught errors**, **zero WebGL shader compile warnings**, and **zero `THREE.WebGLRenderer: Context Lost`** events.
- Confirm no Next.js SSR/hydration mismatch warnings around `<Canvas>`.

## 2. GPU Memory & Leak Check
- Trigger state changes repeatedly (e.g., swap materials/models or mount/unmount the 3D route 10–20 times).
- Verify `renderer.info.memory.geometries` and `renderer.info.memory.textures` return to baseline (flat curve, no unbounded growth).
- If memory climbs, report the leaking component/loader back to the 3D Scene Specialist to add `.dispose()` cleanup.

## 3. Render & Frame-Pacing Budget
- Inspect `renderer.info.render.calls` (draw calls) and `renderer.info.render.triangles`:
  - Flag draw calls `> 100` on a simple product/scene view (suggest instancing or mesh merging).
- Verify interacting with 2D HUD sliders/buttons does **not** cause frame drops or `<Canvas>` remounts.
- Check `<Canvas>` uses `dpr={[1, 2]}` and stays smooth on a throttled viewport.

## 4. Layout, Resize & Input Verification
- Resize the browser from desktop to mobile (`~375px` wide) and verify the `<Canvas>` aspect ratio updates cleanly with no stretched geometry or scrollbars.
- Drag/zoom with `OrbitControls` around and behind HUD overlays to confirm `pointer-events-none` wrappers don't block 3D camera interaction while HUD buttons remain clickable and keyboard-accessible.

## 5. Pass/Fail Report Format
Return a concise summary to the Lead Architect:
- **Status**: PASS / FAIL
- **Metrics**: LCP, console error count, draw calls, geometry/texture counts (before vs. after toggles)
- **Blocking Issues**: File + reproduction step for any failure
