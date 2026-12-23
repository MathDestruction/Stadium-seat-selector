---
name: web3d-architect
description: >-
  Architecture reference and multi-agent routing guide for Next.js + React Three
  Fiber (R3F) + Drei + Tailwind CSS projects. Use when planning features,
  scaffolding project structure, delegating tasks across 3D/Frontend/Backend/QA
  specialists, or reviewing architectural decisions in 3D and general web apps.
---

# Lead Web/3D Architect — Stack & Routing Guide

## Default Stack Conventions
- **Framework**: Next.js (App Router) + TypeScript (strict mode)
- **3D Engine**: Three.js + `@react-three/fiber` (R3F) + `@react-three/drei`
- **Styling & UI**: Tailwind CSS + semantic CSS variables + modern HTML/CSS APIs
- **State**: Keep UI state (React/Zustand) cleanly decoupled from 60fps 3D scene state (use refs / transient Zustand subscriptions inside `useFrame`, never `setState` in `useFrame`).
- **Backend & Asset Storage**: Supabase (Postgres, Auth, RLS, Storage) + Vercel Blob / CDN caching with immutable headers for versioned `.glb`, `.ktx2`, and `.hdr` files.
- **Version Control & PRs**: GitHub CLI (`gh`) for PRs, issues, and CI status checks.

## Standard Project Layout
```text
src/
├── app/                 # Next.js App Router pages, layouts, API route handlers
├── components/
│   ├── canvas/          # Client-only R3F <Canvas>, scenes, lights, cameras, shaders
│   ├── ui/              # 2D HUD overlays, modals, controls, forms (Tailwind)
│   └── providers/       # Theme, auth, and store providers
├── lib/                 # Supabase clients, 3D math/disposal helpers, loaders
├── stores/              # Zustand stores (separate UI state from transient 3D refs)
└── types/               # Shared TypeScript types & scene preset schemas
public/
└── models/              # Optimized .glb (Draco/Meshopt) & .ktx2 textures
```

## Critical 3D + Next.js Rules
1. **Client Boundary**: Always isolate `<Canvas>` and R3F components behind `'use client'` and dynamic import with `{ ssr: false }` when needed to avoid SSR/WebGL hydration crashes.
2. **Canvas-UI Decoupling**: Overlay 2D HUD controls in sibling DOM layers (`pointer-events-none` container with `pointer-events-auto` controls) so HUD interactions don't block `OrbitControls` or trigger unnecessary `<Canvas>` re-renders.
3. **Asset Budgets**: Compress `.glb` assets (Draco/Meshopt + KTX2 textures) before committing; lazy-load heavy scenes with `<Suspense>` and a lightweight fallback.
4. **Structured Workflow**: Use **Superpowers** (`brainstorming`, `writing-plans`, `subagent-driven-development`, `verification-before-completion`) for non-trivial features.

## Multi-Agent Delegation Map
When breaking down a feature, split work into clean, non-overlapping slices:
1. **3D Scene & Asset Specialist**: `src/components/canvas/`, shaders, lighting, Blender inspection, `.glb` optimization.
2. **Frontend & UI/UX Engineer**: `src/components/ui/`, Figma design-to-code, responsive HUD, accessibility, React performance.
3. **Backend & Asset Storage**: `src/app/api/`, Supabase schema/RLS/auth, Vercel Blob/CDN caching for 3D assets.
4. **QA, Perf & Visual Debugger**: Live browser verification, LCP/FPS/memory-leak audits, WebGL draw-call/disposal checks, and Vercel deployments.
