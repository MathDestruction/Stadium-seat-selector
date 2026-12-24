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
import { stadiumRimHeight } from '@/lib/stadium-data';
import { transientScene, useStadiumStore } from '@/stores/stadium-store';

export interface StadiumShellProps {
  /** Swap boundary for future Blender-exported cape-town-stadium-shell.glb */
  variant?: 'procedural' | 'glb';
}

const SEGMENTS = 144;
const PODIUM_Y = 6.5;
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

function buildFlaredFacadeGeometry(
  baseRX: number,
  baseRZ: number,
  baseY: number,
  heightScale = 1,
  inset = 0,
  verticalSegs = 16
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= verticalSegs; iv++) {
    const v = iv / verticalSegs;
    const f = vesselFlare(v);
    for (let iu = 0; iu <= SEGMENTS; iu++) {
      const u = iu / SEGMENTS;
      const theta = u * Math.PI * 2;
      const rimH = stadiumRimHeight(theta) * heightScale;
      const y = baseY + (rimH - baseY) * v;
      const [x, z] = superellipseXZ(theta, baseRX + f - inset, baseRZ + f - inset, FACADE_EXP);
      positions.push(x, y, z);
      uvs.push(u, 1 - v);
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
 * Builds 72 slender exterior curved vertical mullions hugging the outward-flaring superellipse PTFE veil.
 */
function buildCurvedRibsGeometry(ribCount = 72): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const vSegs = 12;
  const halfW = 0.28;
  const depth = 0.42;

  for (let r = 0; r < ribCount; r++) {
    const theta = (r / ribCount) * Math.PI * 2;
    const rimH = stadiumRimHeight(theta);
    const [x0, z0] = superellipseXZ(theta, 1, 1, FACADE_EXP);
    const [x1, z1] = superellipseXZ(theta + 0.01, 1, 1, FACADE_EXP);
    const txLen = Math.hypot(x1 - x0, z1 - z0) || 1;
    const tx = (x1 - x0) / txLen;
    const tz = (z1 - z0) / txLen;

    const startIdx = positions.length / 3;
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      const f = vesselFlare(v);
      const [cx, cz] = superellipseXZ(theta, BASE_RX + f + depth, BASE_RZ + f + depth, FACADE_EXP);
      const y = PODIUM_Y + (rimH - PODIUM_Y) * v;
      positions.push(cx - tx * halfW, y, cz - tz * halfW);
      positions.push(cx + tx * halfW, y, cz + tz * halfW);
    }

    for (let iv = 0; iv < vSegs; iv++) {
      const a = startIdx + iv * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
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

/**
 * Recessed dark glazed concourse turnstile gallery wrapping the base of the vessel at podium level.
 */
function buildConcourseGlazingGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const segs = 128;
  const yBot = PODIUM_Y;
  const yTop = PODIUM_Y + 5.6;

  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const [x, z] = superellipseXZ(theta, BASE_RX - 1.1, BASE_RZ - 1.1, FACADE_EXP);
    positions.push(x, yBot, z);
    positions.push(x, yTop, z);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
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
    const halfH = 0.32;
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
    uvs.push((ox + 160) / 320, (oz + 180) / 360);
    positions.push(ix, PODIUM_Y, iz);
    uvs.push((ix + 160) / 320, (iz + 180) / 360);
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

/**
 * Solid chamfered podium perimeter wall + colonnade pilasters descending cleanly to y=0.
 */
function buildPodiumWallAndPilasters(): { wall: THREE.BufferGeometry; pilasters: THREE.BufferGeometry } {
  const segs = 144;
  const wPos: number[] = [];
  const wIdx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const [tx, tz] = chamferRectPoint(theta, 154, 174, 46);
    const [bx, bz] = chamferRectPoint(theta, 156, 176, 46);
    wPos.push(bx, -0.3, bz);
    wPos.push(tx, PODIUM_Y, tz);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    wIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const wall = new THREE.BufferGeometry();
  wall.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
  wall.setIndex(wIdx);
  wall.computeVertexNormals();

  const pPos: number[] = [];
  const pNorm: number[] = [];
  const pIdx: number[] = [];
  const count = 84;
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const [px, pz] = chamferRectPoint(theta, 155.2, 175.2, 46);
    appendBox(pPos, pNorm, pIdx, px, PODIUM_Y * 0.5, pz, 1.4, PODIUM_Y, 1.4, -theta);
  }
  const pilasters = new THREE.BufferGeometry();
  pilasters.setAttribute('position', new THREE.Float32BufferAttribute(pPos, 3));
  pilasters.setAttribute('normal', new THREE.Float32BufferAttribute(pNorm, 3));
  pilasters.setIndex(pIdx);

  return { wall, pilasters };
}

/**
 * Merges 4 grounded ceremonial stepped grand staircases descending cleanly from podium (y=6.5) to y=0.
 */
function buildGrandStaircasesGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const steps = 10;

  const addStair = (cx: number, cz: number, dirX: number, dirZ: number, width: number, run: number) => {
    const yaw = Math.atan2(dirX, dirZ);
    for (let s = 0; s < steps; s++) {
      const frac = s / steps;
      const dist = (frac + 0.5 / steps) * run;
      const h = PODIUM_Y * (1 - frac);
      const stepRun = run / steps + 0.2;
      appendBox(
        positions,
        normals,
        indices,
        cx + dirX * dist,
        h * 0.5 - 0.15,
        cz + dirZ * dist,
        width,
        h + 0.3,
        stepRun,
        yaw
      );
    }
    // Flanking cheek walls
    const px = -dirZ;
    const pz = dirX;
    for (const side of [-1, 1]) {
      appendBox(
        positions,
        normals,
        indices,
        cx + dirX * (run * 0.5) + px * (width * 0.5 + 1.1) * side,
        PODIUM_Y * 0.35,
        cz + dirZ * (run * 0.5) + pz * (width * 0.5 + 1.1) * side,
        2.2,
        PODIUM_Y * 0.78,
        run,
        yaw
      );
    }
  };

  addStair(0, -173, 0, -1, 56, 36); // North forecourt (Beach Rd / Granger Bay)
  addStair(153, 0, 1, 0, 62, 34); // East Fan Walk / Fritz Sonnenberg plaza
  addStair(0, 173, 0, 1, 56, 32); // South (Helen Suzman Blvd)
  addStair(-153, 0, -1, 0, 48, 30); // West (Green Point Park & Athletics)

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

function buildFlatRingGeometry(
  rxOut: number,
  rzOut: number,
  expOut: number,
  rxIn: number,
  rzIn: number,
  yLevel: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const segs = 128;

  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const [ox, oz] = superellipseXZ(theta, rxOut, rzOut, expOut);
    const ix = rxIn * Math.cos(theta);
    const iz = rzIn * Math.sin(theta);
    positions.push(ox, yLevel, oz);
    positions.push(ix, yLevel, iz);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function StadiumShell({ variant = 'procedural' }: StadiumShellProps) {
  void variant; // Future v2.1 GLB loader mounts cape-town-stadium-shell.glb using the same world contract.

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
    }),
    []
  );

  const topF = vesselFlare(1.0);
  const crownRX = BASE_RX + topF;
  const crownRZ = BASE_RZ + topF;

  const geometries = useMemo(() => {
    const facadeOuter = buildFlaredFacadeGeometry(BASE_RX, BASE_RZ, PODIUM_Y, 1.0, 0, 16);
    const curvedRibs = buildCurvedRibsGeometry(72);
    const rakerColumns = buildInnerRakerColumnsGeometry(72);
    const concourseGlazing = buildConcourseGlazingGeometry();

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
    const outerCrown = buildSuperRimTubeGeometry(crownRX - 0.8, crownRZ - 0.8, FACADE_EXP, 0.0, 1.25);
    const innerTensionRing = buildSuperRimTubeGeometry(INNER_RX, INNER_RZ, INNER_EXP, 2.95, 0.78);
    const purlins = buildRoofPurlinsGeometry();

    const podiumTopDeck = buildChamferedPodiumDeck();
    const { wall: podiumWall, pilasters: podiumPilasters } = buildPodiumWallAndPilasters();
    const grandStaircases = buildGrandStaircasesGeometry();
    const upperConcourse = buildFlatRingGeometry(crownRX - 4.0, crownRZ - 4.0, FACADE_EXP, 91.5, 114.5, 30.4);
    const midConcourse = buildFlatRingGeometry(BASE_RX + 6.5, BASE_RZ + 6.5, FACADE_EXP, 72.5, 98.5, 14.3);
    const lowerApron = buildFlatRingGeometry(50, 76, 2.0, 38.5, 64.5, 0.02);

    const trussGeo = new THREE.BoxGeometry(0.52, 0.95, 1);
    const floodlightGeo = new THREE.BoxGeometry(2.5, 0.72, 1.2);

    return {
      facadeOuter,
      curvedRibs,
      rakerColumns,
      concourseGlazing,
      roofOuter,
      roofInnerGlass,
      outerCrown,
      innerTensionRing,
      purlins,
      podiumTopDeck,
      podiumWall,
      podiumPilasters,
      grandStaircases,
      upperConcourse,
      midConcourse,
      lowerApron,
      trussGeo,
      floodlightGeo,
    };
  }, [crownRX, crownRZ]);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (trussesRef.current) {
      const count = 72;
      const pOut = new THREE.Vector3();
      const pIn = new THREE.Vector3();
      const mid = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2;
        const rimH = stadiumRimHeight(theta);
        const [ox, oz] = superellipseXZ(theta, crownRX - 1.0, crownRZ - 1.0, FACADE_EXP);
        const [ix, iz] = superellipseXZ(theta, INNER_RX, INNER_RZ, INNER_EXP);
        pOut.set(ox, rimH - 0.55, oz);
        pIn.set(ix, rimH - 3.15, iz);
        mid.addVectors(pOut, pIn).multiplyScalar(0.5);
        const len = pOut.distanceTo(pIn);

        dummy.position.copy(mid);
        dummy.lookAt(pIn);
        dummy.scale.set(1, 1, len);
        dummy.updateMatrix();
        trussesRef.current.setMatrixAt(i, dummy.matrix);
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
  }, [crownRX, crownRZ]);

  useEffect(() => {
    return () => {
      textures.facade.dispose();
      textures.facadeBump.dispose();
      textures.roofOuter.dispose();
      textures.podiumPlaza.dispose();
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [geometries, textures]);

  // Smooth RoofCanopy fade across ALL roof children (outer, glass, trusses, purlins, crown, inner ring, pods)
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1);
    const { stage, hideRoof } = useStadiumStore.getState();

    if (roofGroupRef.current) {
      roofGroupRef.current.visible = !hideRoof;
    }

    const targetOpacity = stage === 'landing' || stage === 'seated' ? 0.94 : 0.16;
    const speed = 1 - Math.exp(-delta * 6.5);
    const next =
      transientScene.roofOpacityCurrent +
      (targetOpacity - transientScene.roofOpacityCurrent) * speed;
    transientScene.roofOpacityCurrent = next;

    const solidEnough = next > 0.6;
    const showStructure = next > 0.36;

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
      crownMatRef.current.opacity = Math.max(0.26, next);
      crownMatRef.current.depthWrite = solidEnough;
    }
    if (innerRingMatRef.current) {
      innerRingMatRef.current.opacity = Math.max(0.0, (next - 0.12) * 1.1);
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
      {/* Chamfered-rectangular Green Point granite podium deck, architectural stone wall & pilasters */}
      <mesh geometry={geometries.podiumTopDeck} receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial
          map={textures.podiumPlaza}
          color="#ebe6dc"
          roughness={0.88}
          metalness={0.04}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh geometry={geometries.podiumWall} castShadow receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#8f9496" roughness={0.86} metalness={0.06} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geometries.podiumPilasters} castShadow receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#d2cdc3" roughness={0.84} metalness={0.04} />
      </mesh>

      {/* Four grounded stepped ceremonial grand staircases descending cleanly to grade */}
      <mesh geometry={geometries.grandStaircases} castShadow receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#dad4c8" roughness={0.86} metalness={0.04} />
      </mesh>

      {/* Internal concourse slab rings sealing gaps cleanly between tiers and flared facade */}
      <mesh geometry={geometries.upperConcourse} receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#8f99a3" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geometries.midConcourse} receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#8f9aa5" roughness={0.88} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geometries.lowerApron} receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#3c4f44" roughness={0.92} side={THREE.DoubleSide} />
      </mesh>

      {/* Recessed dark glazed turnstile/concourse gallery at podium level */}
      <mesh geometry={geometries.concourseGlazing} raycast={passThroughRaycast}>
        <meshStandardMaterial color="#243342" roughness={0.26} metalness={0.48} side={THREE.DoubleSide} />
      </mesh>

      {/* 72 angled concrete structural raker columns (visible behind PTFE veil & open clerestory) */}
      <mesh geometry={geometries.rakerColumns} castShadow receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#bdc6ce" roughness={0.78} metalness={0.12} />
      </mesh>

      {/* 72 slender flush vertical facade mullions following exact outward flare */}
      <mesh geometry={geometries.curvedRibs} castShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#dde5ec" roughness={0.42} metalness={0.32} side={THREE.DoubleSide} />
      </mesh>

      {/* Iconic outward-flaring 14-band pleated silver-white PTFE translucent membrane veil */}
      <mesh geometry={geometries.facadeOuter} castShadow receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial
          map={textures.facade}
          bumpMap={textures.facadeBump}
          bumpScale={0.35}
          color="#f4f8fb"
          roughness={0.38}
          metalness={0.12}
          transparent
          opacity={0.9}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Named RoofCanopy sub-group — preserves semi-transparency, pass-through raycasting & Hide Roof toggle */}
      <group ref={roofGroupRef} name="RoofCanopy">
        <mesh geometry={geometries.roofOuter} castShadow receiveShadow raycast={passThroughRaycast}>
          <meshStandardMaterial
            ref={outerRoofMatRef}
            map={textures.roofOuter}
            color="#eef3f8"
            roughness={0.3}
            metalness={0.2}
            transparent
            opacity={0.94}
            side={THREE.DoubleSide}
          />
        </mesh>

        <mesh geometry={geometries.roofInnerGlass} raycast={passThroughRaycast}>
          <meshStandardMaterial
            ref={innerGlassMatRef}
            color="#bee0f7"
            roughness={0.12}
            metalness={0.38}
            transparent
            opacity={0.38}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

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
            color="#8f9faf"
            roughness={0.4}
            metalness={0.5}
            transparent
            opacity={0.85}
            side={THREE.DoubleSide}
          />
        </mesh>

        <instancedMesh ref={trussesRef} args={[geometries.trussGeo, undefined, 72]} raycast={passThroughRaycast}>
          <meshStandardMaterial
            ref={trussMatRef}
            color="#7e90a2"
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
  );
}
