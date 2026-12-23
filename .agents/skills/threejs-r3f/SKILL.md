---
name: threejs-r3f
description: >-
  Three.js, React Three Fiber (R3F), Drei, WebGL/WebGPU, and GLB asset pipeline
  guidance for Next.js projects. Use when building or debugging 3D scenes,
  shaders, lighting, camera rigs, optimizing .glb models with gltf-transform,
  converting models with gltfjsx, or coordinating Blender MCP and Tripo 3D assets.
---

# 3D Scene & Asset Specialist — Three.js / R3F / GLTF Guide

## Core R3F & Next.js Rules
1. **Client-Only Boundary**: Every `<Canvas>` and R3F hook (`useFrame`, `useThree`, `useLoader`) must live inside `'use client'` files. Dynamically import heavy scene wrappers with `{ ssr: false }` from Next.js pages when needed.
2. **Never Call `setState` Inside `useFrame`**: Calling React state setters at 60fps causes severe frame drops. Mutate Three.js refs imperatively inside `useFrame((state, delta) => { ... })` and read shared state via transient Zustand subscriptions (`useStore.getState()`).
3. **Frame-Rate Independence**: Multiply all per-frame motion and damping by `delta` (clamped, e.g. `Math.min(delta, 0.1)`) so animations run identically on 60Hz and 120Hz+ displays.
4. **Memory & GPU Cleanup**: Dispose of manually created `BufferGeometry`, `Material`, `Texture`, and `WebGLRenderTarget` instances on unmount. Prefer `InstancedMesh` or `<Instances>` for repeated objects (10+ copies).
5. **Live API Verification**: Because Three.js, `@react-three/fiber`, and `@react-three/drei` evolve quickly, use the **Context7 MCP** server to verify current signatures (e.g., `WebGPURenderer` / TSL, `Timer`, `HDRLoader`, Drei helpers) instead of guessing deprecated APIs.

## Scene & Lighting Defaults
- Wrap async model/environment loaders in `<Suspense fallback={...}>` so the 2D HUD stays responsive while 3D assets stream in.
- Use physically plausible lighting (`<Environment>` IBL + 1–2 key/rim lights) and clamp `dpr={[1, 2]}` on `<Canvas>` to protect mobile GPUs.
- Keep `OrbitControls` smooth with `enableDamping` and reasonable `minDistance` / `maxDistance` / `maxPolarAngle` bounds.

## 3D Asset Pipeline (Tripo 3D → Blender → Web)
1. **Generate (Optional)**: Use **Tripo 3D** to generate or texture prototype `.glb` models from text or reference images.
2. **Inspect & Clean**: Use **Blender MCP** (`get_objects_summary`, `execute_blender_code`, `render_viewport_to_path`) to check scale, origin pivot, polycount, and materials before exporting `.glb`.
3. **Optimize & Convert for React** (on-demand via `npx.cmd` on Windows PowerShell — no global install required):
   - **Generate typed R3F component + compress in one step**:
     ```powershell
     npx.cmd gltfjsx public/models/model.glb --types --transform --output src/components/canvas/Model.tsx
     ```
   - **Inspect / optimize `.glb` with `gltf-transform`**:
     ```powershell
     npx.cmd --package @gltf-transform/cli gltf-transform inspect public/models/model.glb
     npx.cmd --package @gltf-transform/cli gltf-transform optimize public/models/model.glb public/models/model-opt.glb --compress meshopt --texture-compress webp
     ```
   - **Target Budgets**: Aim for `< 5 MB` per hero `.glb` (ideally `< 2 MB`), textures `<= 2048px` (or `1024px` for secondary props), and minimal draw calls.

## Handoff Return Checklist
Before returning finished 3D work to the Lead Architect:
- Confirm zero TypeScript errors and zero WebGL console warnings.
- Report final `.glb` file size, triangle count, and draw-call count (`renderer.info.render.calls`).
- Confirm `<Canvas>` does not remount or stutter when 2D HUD controls change state.
