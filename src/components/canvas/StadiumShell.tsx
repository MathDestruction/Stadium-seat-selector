'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createFacadeBumpTexture,
  createFacadeMembraneTexture,
  createPodiumPlazaTexture,
  createRoofOuterTexture,
} from '@/lib/procedural-textures';
import { createConcourseTexture } from '@/lib/bowl-textures';
import { hash01, stadiumRimHeight } from '@/lib/stadium-data';
import type { CameraStage } from '@/types/stadium';
import { useReducedMotion } from '@/lib/use-reduced-motion';
import { buildPlazaGeometry, createGateSignsTexture, PODIUM_Y } from '@/lib/stadium-plaza';
import { transientScene, useStadiumStore } from '@/stores/stadium-store';

export interface StadiumShellProps {
  /** Swap boundary for future Blender-exported cape-town-stadium-shell.glb */
  variant?: 'procedural' | 'glb';
}

const SEGMENTS = 144;
const VEIL_BASE = PODIUM_Y + 5.6;

// GMP Architekten vessel proportions (~265m × 290m crown flaring smoothly from podium base)
const BASE_RX = 104.0;
const BASE_RZ = 123.0;
const FACADE_EXP = 2.32;
const MID_RX = 66.0;
const MID_RZ = 90.0;
const MID_EXP = 2.15;
const INNER_RX = 50.0;
const INNER_RZ = 74.0;
const INNER_EXP = 2.05;

/** No-op raycast so pointer events pass directly through the roof canopy & shell to SeatingBowl. */
const passThroughRaycast = () => null;

/** Signed superellipse point giving Cape Town Stadium's rounded-rectangle architectural planform. */
function superellipseXZ(theta: number, rx: number, rz: number, exp: number): [number, number] {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const p = 2 / exp;
  return [Math.sign(c) * Math.pow(Math.abs(c), p) * rx, Math.sign(s) * Math.pow(Math.abs(s), p) * rz];
}

/** Smooth outward flare from podium base (v=0) up to saddle crown ring (v=1). */
function vesselFlare(v: number): number {
  return 20.5 * Math.pow(v, 0.74) - 1.8 * Math.pow(v, 2.2);
}

/** Point on chamfered-rectangular podium perimeter matching Green Point's real elevated plinth. */
function chamferRectPoint(theta: number, halfX: number, halfZ: number, chamfer: number): [number, number] {
  const dx = Math.cos(theta);
  const dz = Math.sin(theta);
  // Ray-intersection against octagon defined by |x|<=halfX, |z|<=halfZ, |x|+|z|<=halfX+halfZ-chamfer
  const ax = Math.abs(dx) || 1e-6;
  const az = Math.abs(dz) || 1e-6;
  const tx = halfX / ax;
  const tz = halfZ / az;
  const td = (halfX + halfZ - chamfer) / (ax + az);
  const t = Math.min(tx, tz, td);
  return [dx * t, dz * t];
}

function appendBox(
  positions: number[],
  normals: number[],
  indices: number[],
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  yaw = 0
): void {
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);

  const faces: Array<{ n: [number, number, number]; verts: Array<[number, number, number]> }> = [
    { n: [0, 1, 0], verts: [[-hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz]] },
    { n: [0, -1, 0], verts: [[-hx, -hy, hz], [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz]] },
    { n: [1, 0, 0], verts: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
    { n: [-1, 0, 0], verts: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
    { n: [0, 0, 1], verts: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
    { n: [0, 0, -1], verts: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
  ];

  for (const face of faces) {
    const start = positions.length / 3;
    const nx = face.n[0] * cos + face.n[2] * sin;
    const nz = -face.n[0] * sin + face.n[2] * cos;
    for (const [vx, vy, vz] of face.verts) {
      const rx = vx * cos + vz * sin;
      const rz = -vx * sin + vz * cos;
      positions.push(cx + rx, cy + vy, cz + rz);
      normals.push(nx, face.n[1], nz);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
}

function buildFlaredFacadeGeometry(): THREE.BufferGeometry {
  const verticalSegs = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= verticalSegs; iv++) {
    const v = iv / verticalSegs;
    const f = vesselFlare(v);
    for (let iu = 0; iu <= SEGMENTS; iu++) {
      const u = iu / SEGMENTS;
      const theta = u * Math.PI * 2;
      const rimH = stadiumRimHeight(theta);
      const y = VEIL_BASE + (rimH - VEIL_BASE) * v;
      // A slight billow between anchors catches sunlight without hard vertical mullions.
      const billow = 0.14 * Math.sin(Math.PI * v) * Math.sin(36 * theta) ** 2;
      const [x, z] = superellipseXZ(theta, BASE_RX + f + billow, BASE_RZ + f + billow, FACADE_EXP);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const rowLen = SEGMENTS + 1;
  for (let iv = 0; iv < verticalSegs; iv++) {
    for (let iu = 0; iu < SEGMENTS; iu++) {
      const a = iv * rowLen + iu;
      const b = a + 1;
      const c = a + rowLen;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds 72 angled concrete structural raker columns visible behind the translucent PTFE veil
 * and framing the iconic interior clerestory view of Table Mountain under the roof canopy.
 */
function buildInnerRakerColumnsGeometry(count = 72): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const rimH = stadiumRimHeight(theta) - 2.8;
    const topF = vesselFlare(1.0);
    const [bx, bz] = superellipseXZ(theta, BASE_RX - 5.2, BASE_RZ - 5.2, FACADE_EXP);
    const [tx, tz] = superellipseXZ(theta, BASE_RX + topF - 3.6, BASE_RZ + topF - 3.6, FACADE_EXP);
    const [bxIn, bzIn] = superellipseXZ(theta, BASE_RX - 7.8, BASE_RZ - 7.8, FACADE_EXP);
    const [txIn, tzIn] = superellipseXZ(theta, BASE_RX + topF - 6.0, BASE_RZ + topF - 6.0, FACADE_EXP);

    // Tangent half-width
    const [x0, z0] = superellipseXZ(theta, 1, 1, FACADE_EXP);
    const [x1, z1] = superellipseXZ(theta + 0.01, 1, 1, FACADE_EXP);
    const tLen = Math.hypot(x1 - x0, z1 - z0) || 1;
    const halfW = 0.55;
    const wx = ((x1 - x0) / tLen) * halfW;
    const wz = ((z1 - z0) / tLen) * halfW;

    // 8 vertices of true sloped beam prism (never sticks above rim or outside veil)
    const v = positions.length / 3;
    positions.push(
      bx - wx, PODIUM_Y, bz - wz, // 0
      bx + wx, PODIUM_Y, bz + wz, // 1
      bxIn + wx, PODIUM_Y, bzIn + wz, // 2
      bxIn - wx, PODIUM_Y, bzIn - wz, // 3
      tx - wx, rimH, tz - wz, // 4
      tx + wx, rimH, tz + wz, // 5
      txIn + wx, rimH, tzIn + wz, // 6
      txIn - wx, rimH, tzIn - wz // 7
    );
    indices.push(
      // outer face
      v + 0, v + 4, v + 1, v + 1, v + 4, v + 5,
      // inner face (seen from inside bowl)
      v + 2, v + 6, v + 3, v + 3, v + 6, v + 7,
      // side +
      v + 1, v + 5, v + 2, v + 2, v + 5, v + 6,
      // side -
      v + 3, v + 7, v + 0, v + 0, v + 7, v + 4
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Sweep a vertical section around a plan. Discrete glass panels catch slightly different light. */
function buildGalleryProfile(
  rows: [offset: number, height: number, tint: string][],
  podium = false
) {
  const positions: number[] = [];
  const colours: number[] = [];
  const indices: number[] = [];
  const segments = podium ? SEGMENTS : SEGMENTS * 2;
  const swatches = rows.map(([, , tint]) => new THREE.Color(tint));
  for (let panel = 0; panel < segments; panel++) {
    const start = positions.length / 3;
    const brightness = podium ? 1 : 0.81 + 0.36 * hash01(panel);
    rows.forEach(([offset, height], row) => {
      const colour = swatches[row];
      for (const side of [0, 1]) {
        const theta = (panel + side) * Math.PI * 2 / segments;
        const [x, z] = podium
          ? chamferRectPoint(theta, 154 + offset, 174 + offset, 46)
          : superellipseXZ(theta, BASE_RX + offset, BASE_RZ + offset, FACADE_EXP);
        positions.push(x, height, z);
        colours.push(colour.r * brightness, colour.g * brightness, colour.b * brightness);
      }
      if (row) {
        const a = start + (row - 1) * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function buildGalleryColumns() {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const theta = i * Math.PI * 2 / SEGMENTS;
    const [x, z] = superellipseXZ(theta, BASE_RX, BASE_RZ, FACADE_EXP);
    if (Math.abs(x) < 17 || Math.abs(z) < 17) continue; // open bays at the four entrances
    const width = i % 2 === 0 ? 0.84 : 0.22;
    const depth = i % 2 === 0 ? 1.32 : 0.36;
    appendBox(positions, normals, indices, x, (PODIUM_Y + VEIL_BASE) / 2, z,
      width, VEIL_BASE - PODIUM_Y, depth, Math.atan2(x, z));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

function buildSaddleSuperRingGeometry(
  rxOut: number,
  rzOut: number,
  expOut: number,
  rxIn: number,
  rzIn: number,
  expIn: number,
  yDropOut: number,
  yDropIn: number,
  radialSegs = 8
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ir = 0; ir <= radialSegs; ir++) {
    const v = ir / radialSegs;
    const rx = rxOut + (rxIn - rxOut) * v;
    const rz = rzOut + (rzIn - rzOut) * v;
    const exp = expOut + (expIn - expOut) * v;
    const drop = yDropOut + (yDropIn - yDropOut) * v + Math.sin(v * Math.PI) * 0.65;

    for (let iu = 0; iu <= SEGMENTS; iu++) {
      const u = iu / SEGMENTS;
      const theta = u * Math.PI * 2;
      const y = stadiumRimHeight(theta) - drop;
      const [x, z] = superellipseXZ(theta, rx, rz, exp);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const rowLen = SEGMENTS + 1;
  for (let ir = 0; ir < radialSegs; ir++) {
    for (let iu = 0; iu < SEGMENTS; iu++) {
      const a = ir * rowLen + iu;
      const b = a + 1;
      const c = a + rowLen;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSuperRimTubeGeometry(
  rx: number,
  rz: number,
  exp: number,
  yDrop: number,
  radius: number
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const count = 112;
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const [x, z] = superellipseXZ(theta, rx, rz, exp);
    pts.push(new THREE.Vector3(x, stadiumRimHeight(theta) - yDrop, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  return new THREE.TubeGeometry(curve, 144, radius, 8, true);
}

/**
 * Merges 3 concentric steel purlin rings underneath the roof membrane into 1 single draw call.
 */
function buildRoofPurlinsGeometry(): THREE.BufferGeometry {
  const topF = vesselFlare(1.0);
  const outerRX = BASE_RX + topF - 0.7;
  const outerRZ = BASE_RZ + topF - 0.7;
  const fracs = [0.28, 0.54, 0.78];

  const positions: number[] = [];
  const indices: number[] = [];

  for (const frac of fracs) {
    const rx = outerRX + (MID_RX - outerRX) * frac;
    const rz = outerRZ + (MID_RZ - outerRZ) * frac;
    const exp = FACADE_EXP + (MID_EXP - FACADE_EXP) * frac;
    const drop = 0.4 + 2.1 * frac + Math.sin(frac * Math.PI) * 0.65;
    const halfH = 0.19;
    const start = positions.length / 3;
    const segs = 120;

    for (let i = 0; i <= segs; i++) {
      const theta = (i / segs) * Math.PI * 2;
      const [x, z] = superellipseXZ(theta, rx, rz, exp);
      const y = stadiumRimHeight(theta) - drop - 0.3;
      positions.push(x, y + halfH, z);
      positions.push(x, y - halfH, z);
    }
    for (let i = 0; i < segs; i++) {
      const a = start + i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Chamfered-rectangular Green Point stone podium deck with inner superellipse stadium cutout.
 */
function buildChamferedPodiumDeck(): THREE.BufferGeometry {
  const segs = 144;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const [ox, oz] = chamferRectPoint(theta, 154, 174, 46);
    const [ix, iz] = superellipseXZ(theta, BASE_RX - 2.0, BASE_RZ - 2.0, FACADE_EXP);
    positions.push(ox, PODIUM_Y, oz);
    uvs.push((ox + 160) / 320, (180 - oz) / 360);
    positions.push(ix, PODIUM_Y, iz);
    uvs.push((ix + 160) / 320, (180 - iz) / 360);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildFlatRingGeometry(rxIn: number, rzIn: number, yLevel: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const segs = SEGMENTS;
  const uvs: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    // Sample the veil at the actual slab elevation. Fixed radii clip the saddle at its peaks.
    const v = (yLevel - VEIL_BASE) / (stadiumRimHeight(theta) - VEIL_BASE);
    const flare = v > 0 ? vesselFlare(v) - 0.17 : 0;
    const [ox, oz] = v > 0
      ? superellipseXZ(theta, BASE_RX + flare, BASE_RZ + flare, FACADE_EXP)
      : superellipseXZ(theta, 50, 76, 2);
    const ix = rxIn * Math.cos(theta);
    const iz = rzIn * Math.sin(theta);
    positions.push(ox, yLevel, oz);
    positions.push(ix, yLevel, iz);
    const u = (i / segs) * 72;
    uvs.push(u, 1, u, 0);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function advanceRoofOpacity(current: number, stage: CameraStage, dt: number, reducedMotion: boolean) {
  const target = stage === 'landing' || stage === 'seated' ? 0.94 : 0;
  if (reducedMotion) return target;
  const next = THREE.MathUtils.damp(current, target, 8, Math.min(dt, 0.1));
  return Math.abs(next - target) < 0.005 ? target : next;
}

const topF = vesselFlare(1.0);
const crownRX = BASE_RX + topF;
const crownRZ = BASE_RZ + topF;

export function roofBeamMatrix(index: number) {
  const theta = (index / 72) * Math.PI * 2;
  const rimH = stadiumRimHeight(theta);
  const [ox, oz] = superellipseXZ(theta, crownRX - 1.0, crownRZ - 1.0, FACADE_EXP);
  const [ix, iz] = superellipseXZ(theta, INNER_RX, INNER_RZ, INNER_EXP);
  const outer = new THREE.Vector3(ox, rimH - 1.5, oz);
  const inner = new THREE.Vector3(ix, rimH - 4.1, iz);
  const matrix = new THREE.Matrix4().lookAt(inner, outer, THREE.Object3D.DEFAULT_UP);
  matrix.scale(new THREE.Vector3(1, 1, outer.distanceTo(inner)));
  return matrix.setPosition(outer.lerp(inner, 0.5));
}

export function buildShellGeometry() {
  const facadeOuter = buildFlaredFacadeGeometry();
  const rakerColumns = buildInnerRakerColumnsGeometry(72);
  const concourseGlazing = buildGalleryProfile([
    [-1.1, PODIUM_Y, '#172932'], [-1.1, 7.4, '#364b52'], [-1.1, 9.65, '#607883'],
    [-1.1, 11.2, '#192e39'], [-1.1, 11.68, '#132631'], [0.78, 11.68, '#6d7e7e'],
    [0.78, VEIL_BASE, '#f1f4ed'], [0, VEIL_BASE, '#cad5dc'],
  ]);

  const roofOuter = buildSaddleSuperRingGeometry(
    crownRX - 0.6,
    crownRZ - 0.6,
    FACADE_EXP,
    MID_RX,
    MID_RZ,
    MID_EXP,
    0.15,
    2.3,
    8
  );
  const roofInnerGlass = buildSaddleSuperRingGeometry(
    MID_RX,
    MID_RZ,
    MID_EXP,
    INNER_RX,
    INNER_RZ,
    INNER_EXP,
    2.3,
    3.0,
    4
  );
  const outerCrown = buildSuperRimTubeGeometry(crownRX - 0.8, crownRZ - 0.8, FACADE_EXP, 0.0, 0.95);
  const innerTensionRing = buildSuperRimTubeGeometry(INNER_RX, INNER_RZ, INNER_EXP, 2.95, 0.6);
  const purlins = buildRoofPurlinsGeometry();

  const podiumTopDeck = buildChamferedPodiumDeck();
  const podiumWall = buildGalleryProfile([
    [2, -0.25, '#4f5856'], [1.8, 0.72, '#777d76'], [0.1, 4.8, '#a9aaa3'],
    [-0.17, 5.35, '#676f6b'], [0, 5.6, '#5f6866'], [0, 5.72, '#dfdfd6'], [0, PODIUM_Y, '#f4f1e5'],
  ], true);
  const upperConcourse = buildFlatRingGeometry(91.5, 114.5, 30.4);
  const midConcourse = buildFlatRingGeometry(72.5, 98.5, 14.3);
  const lowerApron = buildFlatRingGeometry(38.5, 64.5, 0.02);

  const trussGeo = new THREE.BoxGeometry(0.25, 0.48, 1);
  const floodlightGeo = new THREE.BoxGeometry(2.5, 0.72, 1.2);

  return {
    facadeOuter,
    rakerColumns,
    concourseGlazing,
    roofOuter,
    roofInnerGlass,
    outerCrown,
    innerTensionRing,
    purlins,
    podiumTopDeck,
    podiumWall,
    galleryColumns: buildGalleryColumns(),
    ...buildPlazaGeometry(),
    upperConcourse,
    midConcourse,
    lowerApron,
    trussGeo,
    floodlightGeo,
  };
}

export function StadiumShell({ variant = 'procedural' }: StadiumShellProps) {
  void variant; // Future v2.1 GLB loader mounts cape-town-stadium-shell.glb using the same world contract.

  const reducedMotion = useReducedMotion();
  const spanRef = useRef<THREE.Group>(null);
  const roofGroupRef = useRef<THREE.Group>(null);
  const trussesRef = useRef<THREE.InstancedMesh>(null);
  const floodlightsRef = useRef<THREE.InstancedMesh>(null);

  const outerRoofMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const innerGlassMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const trussMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const purlinMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const crownMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const innerRingMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const floodlightMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const textures = useMemo(
    () => ({
      facade: createFacadeMembraneTexture(),
      facadeBump: createFacadeBumpTexture(),
      roofOuter: createRoofOuterTexture(),
      podiumPlaza: createPodiumPlazaTexture(),
      gateSigns: createGateSignsTexture(),
      concourse: createConcourseTexture(),
    }),
    []
  );

  const geometries = useMemo(buildShellGeometry, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (trussesRef.current) {
      for (let i = 0; i < 72; i++) {
        trussesRef.current.setMatrixAt(i, roofBeamMatrix(i));
      }
      trussesRef.current.instanceMatrix.needsUpdate = true;
      trussesRef.current.computeBoundingSphere();
    }

    if (floodlightsRef.current) {
      const count = 36;
      const center = new THREE.Vector3(0, 0, 0);
      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2;
        const rimH = stadiumRimHeight(theta);
        const [fx, fz] = superellipseXZ(theta, INNER_RX + 1.2, INNER_RZ + 1.2, INNER_EXP);
        dummy.position.set(fx, rimH - 3.65, fz);
        dummy.lookAt(center);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        floodlightsRef.current.setMatrixAt(i, dummy.matrix);
      }
      floodlightsRef.current.instanceMatrix.needsUpdate = true;
      floodlightsRef.current.computeBoundingSphere();
    }
  }, []);

  useEffect(() => {
    return () => {
      textures.facade.dispose();
      textures.facadeBump.dispose();
      textures.roofOuter.dispose();
      textures.podiumPlaza.dispose();
      textures.gateSigns.dispose();
      textures.concourse.dispose();
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [geometries, textures]);

  // Smooth RoofCanopy fade across ALL roof children (outer, glass, trusses, purlins, crown, inner ring, pods)
  useFrame((_, rawDelta) => {
    const { stage, hideRoof } = useStadiumStore.getState();

    if (roofGroupRef.current) {
      roofGroupRef.current.visible = !hideRoof;
    }

    const next = advanceRoofOpacity(transientScene.roofOpacityCurrent, stage, rawDelta, reducedMotion);
    transientScene.roofOpacityCurrent = next;

    if (spanRef.current) spanRef.current.visible = next > 0;
    const solidEnough = next > 0.6;
    const showStructure = next > 0.04;

    if (outerRoofMatRef.current) {
      outerRoofMatRef.current.opacity = next;
      outerRoofMatRef.current.depthWrite = solidEnough;
    }
    if (innerGlassMatRef.current) {
      innerGlassMatRef.current.opacity = Math.min(next * 0.45, 0.38);
      innerGlassMatRef.current.depthWrite = false;
    }
    if (trussMatRef.current) {
      trussMatRef.current.opacity = next * 0.8;
      trussMatRef.current.depthWrite = solidEnough;
    }
    if (purlinMatRef.current) {
      purlinMatRef.current.opacity = next * 0.72;
      purlinMatRef.current.depthWrite = solidEnough;
    }
    if (crownMatRef.current) {
      crownMatRef.current.opacity = Math.max(0.78, next);
      crownMatRef.current.depthWrite = solidEnough;
    }
    if (innerRingMatRef.current) {
      innerRingMatRef.current.opacity = next;
      innerRingMatRef.current.depthWrite = solidEnough;
    }
    if (floodlightMatRef.current) {
      floodlightMatRef.current.opacity = showStructure ? next : 0.0;
    }
    if (trussesRef.current) trussesRef.current.visible = showStructure;
    if (floodlightsRef.current) floodlightsRef.current.visible = showStructure;
  });

  return (
    <group name="StadiumShell">
      {/* Chamfered Green Point granite podium and glazed concourse gallery */}
      <mesh geometry={geometries.podiumTopDeck} receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial
          map={textures.podiumPlaza}
          color="#fffdf8"
          roughness={0.88}
          metalness={0.04}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh geometry={geometries.podiumWall} castShadow receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial vertexColors roughness={0.86} />
      </mesh>
      <mesh geometry={geometries.galleryColumns} castShadow receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#c8ccc7" roughness={0.84} />
      </mesh>

      <mesh geometry={geometries.arrivalPlaza} castShadow receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial vertexColors roughness={0.8} />
      </mesh>
      <mesh geometry={geometries.gateSigns} raycast={passThroughRaycast}>
        <meshBasicMaterial map={textures.gateSigns} toneMapped={false} />
      </mesh>
      <mesh geometry={geometries.contactShadows} raycast={passThroughRaycast}>
        <meshBasicMaterial vertexColors transparent depthWrite={false} />
      </mesh>

      {/* Internal concourse slab rings sealing gaps cleanly between tiers and flared facade */}
      <mesh geometry={geometries.upperConcourse} receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial map={textures.concourse} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geometries.midConcourse} receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial map={textures.concourse} roughness={0.88} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geometries.lowerApron} receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#3c4f44" roughness={0.92} side={THREE.DoubleSide} />
      </mesh>

      {/* Recessed dark glazed turnstile/concourse gallery at podium level */}
      <mesh geometry={geometries.concourseGlazing} raycast={passThroughRaycast}>
        <meshStandardMaterial vertexColors roughness={0.3} metalness={0.12} side={THREE.DoubleSide} />
      </mesh>

      {/* 72 angled concrete structural raker columns (visible behind PTFE veil & open clerestory) */}
      <mesh geometry={geometries.rakerColumns} castShadow receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#bdc6ce" roughness={0.78} metalness={0.12} />
      </mesh>

      {/* Diffuse light through the woven fabric, with a soft grazing sheen as the camera orbits. */}
      <mesh geometry={geometries.facadeOuter} castShadow raycast={passThroughRaycast}>
        <meshPhysicalMaterial
          map={textures.facade}
          emissiveMap={textures.facade}
          emissive="#edf6ff"
          emissiveIntensity={0.22}
          bumpMap={textures.facadeBump}
          bumpScale={0.1}
          sheen={0.85}
          sheenColor="#eff8ff"
          sheenRoughness={0.64}
          roughness={0.47}
          transparent
          opacity={0.96}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* The crown outlines the open bowl until the whole roof is explicitly hidden. */}
      <group ref={roofGroupRef} name="RoofCanopy">
        <mesh geometry={geometries.outerCrown} raycast={passThroughRaycast}>
          <meshStandardMaterial
            ref={crownMatRef}
            color="#f2f6fa"
            roughness={0.32}
            metalness={0.28}
            transparent
            opacity={0.96}
          />
        </mesh>

        <group ref={spanRef} name="RoofSpan">
          <mesh geometry={geometries.roofOuter} renderOrder={2} castShadow raycast={passThroughRaycast}>
            <meshStandardMaterial
              ref={outerRoofMatRef}
              map={textures.roofOuter}
              color="#fffefb"
              roughness={0.37}
              metalness={0.08}
              transparent
              opacity={0.94}
              side={THREE.DoubleSide}
              forceSinglePass
            />
          </mesh>

          <mesh geometry={geometries.roofInnerGlass} renderOrder={2} raycast={passThroughRaycast}>
            <meshStandardMaterial
              ref={innerGlassMatRef}
              color="#b5d6e1"
              roughness={0.12}
              metalness={0.38}
              transparent
              opacity={0.38}
              depthWrite={false}
              side={THREE.DoubleSide}
              forceSinglePass
            />
          </mesh>

          <mesh geometry={geometries.innerTensionRing} raycast={passThroughRaycast}>
            <meshStandardMaterial
              ref={innerRingMatRef}
              color="#c6d2de"
              roughness={0.34}
              metalness={0.58}
              transparent
              opacity={0.92}
            />
          </mesh>

          <mesh geometry={geometries.purlins} raycast={passThroughRaycast}>
            <meshStandardMaterial
              ref={purlinMatRef}
              color="#bccbd1"
              roughness={0.4}
              metalness={0.5}
              transparent
              opacity={0.85}
              side={THREE.DoubleSide}
              forceSinglePass
            />
          </mesh>

          <instancedMesh ref={trussesRef} args={[geometries.trussGeo, undefined, 72]} raycast={passThroughRaycast}>
            <meshStandardMaterial
              ref={trussMatRef}
              color="#b7c5cd"
              roughness={0.4}
              metalness={0.52}
              transparent
              opacity={0.9}
            />
          </instancedMesh>

          <instancedMesh ref={floodlightsRef} args={[geometries.floodlightGeo, undefined, 36]} raycast={passThroughRaycast}>
            <meshStandardMaterial
              ref={floodlightMatRef}
              color="#eef4f9"
              emissive="#f8fbff"
              emissiveIntensity={0.38}
              roughness={0.26}
              metalness={0.42}
              transparent
              opacity={0.94}
            />
          </instancedMesh>
        </group>
      </group>
    </group>
  );
}
