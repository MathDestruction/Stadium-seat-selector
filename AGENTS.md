# WebDev 3D — Project Architecture & Multi-Agent Rules

This repository uses the **WebDev 3D** multi-agent conventions for **Next.js (App Router) + React Three Fiber (R3F) + Drei + Tailwind CSS + Supabase / Vercel**.

## Default Stack
- **Framework**: Next.js (App Router) + TypeScript (strict mode)
- **3D Engine**: Three.js + `@react-three/fiber` + `@react-three/drei`
- **Styling**: Tailwind CSS + semantic CSS variables
- **State**: Decouple React UI state from 60fps 3D scene state (never call `setState` inside `useFrame`; read transient Zustand refs via `useStore.getState()`).
- **Backend & Storage**: Supabase (Postgres, Auth, RLS, Storage) + Vercel Blob / immutable CDN caching for versioned `.glb`, `.ktx2`, and `.hdr` files.

## Standard Layout & Agent Ownership
- `src/components/canvas/` & `public/models/` → **3D Scene & Asset Specialist** (`threejs-r3f`)
- `src/components/ui/` → **Frontend & UI/UX Engineer** (`frontend-design`)
- `src/app/api/` & `supabase/` → **Backend & Asset Storage**
- Live preview & performance audits → **QA, Perf & Visual Debugger** (`webgl-qa`)

## Non-Negotiable Rules
1. Isolate `<Canvas>` and all R3F hooks behind `'use client'` (and dynamic `{ ssr: false }` where needed).
2. Wrap 2D HUD overlays in `pointer-events-none` containers with `pointer-events-auto` only on interactive controls so `OrbitControls` stays responsive.
3. Optimize `.glb` assets (`gltf-transform` / `gltfjsx --types --transform`) and dispose manually created geometries, materials, and textures on unmount.
4. Load the matching skill from `.agents/skills/` (or `skills/`) before starting specialist work.
