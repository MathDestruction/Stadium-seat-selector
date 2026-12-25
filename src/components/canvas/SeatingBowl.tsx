'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { buildTierSteps } from '@/lib/seat-surfaces';
import { SelectionLayer } from './SelectionLayer';
import type { SeatMeta } from '@/types/stadium';
import { TIER_SPECS, filterSections, getStadiumDataset, hash01, type TierSpec } from '@/lib/stadium-data';
import { useStadiumStore } from '@/stores/stadium-store';

const noopRaycast = () => null;

// Authentic Cape Town Stadium architectural mosaic palette for landing/seated unselected seats
const MOSAIC_PALETTE = [
  new THREE.Color('#c8d2da'),
  new THREE.Color('#b0bec9'),
  new THREE.Color('#8ea2b3'),
  new THREE.Color('#6b88a1'),
  new THREE.Color('#4a6e8d'),
  new THREE.Color('#bcc5cc'),
];
const MOSAIC_CLUB_PALETTE = [
  new THREE.Color('#274056'),
  new THREE.Color('#304d66'),
  new THREE.Color('#1f3447'),
];

const COLOR_TIER_0 = new THREE.Color('#346894');
const COLOR_TIER_1 = new THREE.Color('#24415c');
const COLOR_TIER_2 = new THREE.Color('#4d7ea4');
const COLOR_TIER_ALT = new THREE.Color('#2b587e');
const COLOR_FILTERED_MATCH = new THREE.Color('#1a6f57');
const COLOR_DIMMED = new THREE.Color('#b6c0c9');
const COLOR_UNAVAILABLE = new THREE.Color('#a0aeb7');
const COLOR_HOVER_GOLD = new THREE.Color('#f5c52c');
const COLOR_SELECTED_GREEN = new THREE.Color('#16a34a');
const COLOR_AVAILABLE_FOCUS = new THREE.Color('#1860b9');

function appendTransformedBox(
  positions: number[],
  normals: number[],
  indices: number[],
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  rotX = 0,
  rotY = 0
): void {
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  const cxR = Math.cos(rotX);
  const sxR = Math.sin(rotX);
  const cyR = Math.cos(rotY);
  const syR = Math.sin(rotY);

  const transform = (x: number, y: number, z: number): [number, number, number] => {
    const y1 = y * cxR - z * sxR;
    const z1 = y * sxR + z * cxR;
    const x2 = x * cyR + z1 * syR;
    const z2 = -x * syR + z1 * cyR;
    return [x2, y1, z2];
  };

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
    const [nx, ny, nz] = transform(face.n[0], face.n[1], face.n[2]);
    for (const [vx, vy, vz] of face.verts) {
      const [rx, ry, rz] = transform(vx, vy, vz);
      positions.push(cx + rx, cy + ry, cz + rz);
      normals.push(nx, ny, nz);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
}

/**
 * Contoured 2-part low-poly stadium chair facing +Z (oriented directly toward pitch center via lookAt):
 * - Seat pan and support at y=0.19
 * - Slightly reclined ergonomic backrest at z=-0.20 rising to y=0.70
 */
function buildSeatGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  appendTransformedBox(positions, normals, indices, 0, 0.19, 0.04, 0.56, 0.26, 0.44, 0, 0);
  appendTransformedBox(positions, normals, indices, 0, 0.46, -0.18, 0.54, 0.46, 0.11, -0.18, 0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Merged stepped radial aisle stairs placed cleanly in the gap between every section across all 3 tiers.
 */
function buildAisleStairsGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (const spec of TIER_SPECS) {
    const span = (Math.PI * 2) / spec.sectionCount;
    for (let s = 0; s < spec.sectionCount; s++) {
      const theta = s * span;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const wave = spec.minRows === spec.maxRows ? 1 : 0.72 + 0.28 * Math.pow(Math.abs(cos), 1.5);
      const rows = Math.round(spec.maxRows * wave);
      const yaw = Math.atan2(cos, sin);

      // Crisp stepped concrete stair treads flush with terrace slope
      for (let r = 0; r < rows; r++) {
        const rx = spec.baseRX + r * spec.tread;
        const rz = spec.baseRZ + r * spec.tread;
        const y = spec.baseY + r * spec.rise + 0.015;
        appendTransformedBox(
          positions,
          normals,
          indices,
          rx * cos,
          y,
          rz * sin,
          1.06,
          0.055,
          spec.tread * 0.97,
          0,
          yaw
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Architectural 3D concrete-hooded vomitory portals tucked cleanly into Lower & Upper mid-tier walkways.
 * Club Tier (tier === 1) stays 100% open so Section 201 rows have zero visual interruptions.
 */
function buildVomitoryPortalsGeometry(): { frame: THREE.BufferGeometry; throat: THREE.BufferGeometry } {
  const fPos: number[] = [];
  const fNorm: number[] = [];
  const fIdx: number[] = [];
  const tPos: number[] = [];
  const tNorm: number[] = [];
  const tIdx: number[] = [];

  const configs: Array<{ spec: TierSpec; rowFrac: number; step: number }> = [
    { spec: TIER_SPECS[0], rowFrac: 0.78, step: 2 },
    { spec: TIER_SPECS[2], rowFrac: 0.68, step: 2 },
  ];

  for (const cfg of configs) {
    const span = (Math.PI * 2) / cfg.spec.sectionCount;
    for (let s = 0; s < cfg.spec.sectionCount; s += cfg.step) {
      const theta = s * span;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const yaw = Math.atan2(cos, sin);
      const rIdx = cfg.spec.minRows * cfg.rowFrac;
      const rx = cfg.spec.baseRX + rIdx * cfg.spec.tread;
      const rz = cfg.spec.baseRZ + rIdx * cfg.spec.tread;
      const y = cfg.spec.baseY + rIdx * cfg.spec.rise - 0.15;
      const cx = rx * cos;
      const cz = rz * sin;
      const tx = -sin;
      const tz = cos;

      // Top lintel hood + left & right jamb walls (flush light concrete)
      appendTransformedBox(fPos, fNorm, fIdx, cx, y + 1.05, cz, 2.25, 0.28, 0.65, 0, yaw);
      appendTransformedBox(fPos, fNorm, fIdx, cx - tx * 1.0, y + 0.45, cz - tz * 1.0, 0.26, 1.05, 0.65, 0, yaw);
      appendTransformedBox(fPos, fNorm, fIdx, cx + tx * 1.0, y + 0.45, cz + tz * 1.0, 0.26, 1.05, 0.65, 0, yaw);

      // Recessed dark doorway interior tucked slightly behind concrete frame
      appendTransformedBox(tPos, tNorm, tIdx, cx + cos * 0.18, y + 0.44, cz + sin * 0.18, 1.74, 0.96, 0.22, 0, yaw);
    }
  }

  const frame = new THREE.BufferGeometry();
  frame.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
  frame.setAttribute('normal', new THREE.Float32BufferAttribute(fNorm, 3));
  frame.setIndex(fIdx);

  const throat = new THREE.BufferGeometry();
  throat.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
  throat.setAttribute('normal', new THREE.Float32BufferAttribute(tNorm, 3));
  throat.setIndex(tIdx);

  return { frame, throat };
}

/**
 * Continuous glazed VIP hospitality suite wall behind the 200-level Club Tier.
 */
function buildClubSuiteWallGeometry(): THREE.BufferGeometry {
  const segs = 120;
  const rx = 74.2;
  const rz = 100.2;
  const yBot = 19.2;
  const yTop = 22.8;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    positions.push(rx * c, yBot, rz * s);
    positions.push(rx * c, yTop, rz * s);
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

// Only the active block needs rolled seat edges and pedestal details.
function buildCloseChair(folded: boolean) {
  const back = new RoundedBoxGeometry(0.62, 0.52, 0.12, 1, 0.055);
  back.rotateX(-0.16).translate(0, 0.55, -0.19);
  const pan = new RoundedBoxGeometry(0.61, 0.12, 0.45, 1, 0.055);
  if (folded) pan.rotateX(-1.38).translate(0, 0.49, -0.04);
  else pan.translate(0, 0.315, 0.036);
  const pedestal = new THREE.BoxGeometry(0.23, 0.32, 0.18);
  pedestal.translate(0, 0.16, -0.08);
  const base = pedestal.toNonIndexed();
  const merged = mergeGeometries([back, pan, base]);
  const colors = new Float32Array(merged.attributes.position.count * 3).fill(1);
  colors.fill(0.19, colors.length - base.attributes.position.count * 3);
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  for (const part of [pan, back, base, pedestal]) part.dispose();
  return merged;
}

function placeChairs(mesh: THREE.InstancedMesh, seats: SeatMeta[]) {
  const chair = new THREE.Object3D();
  seats.forEach((seat, i) => {
    chair.position.set(...seat.pos);
    chair.lookAt(0, seat.pos[1], 0);
    chair.updateMatrix();
    mesh.setMatrixAt(i, chair.matrix);
  });
  mesh.count = seats.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

function FocusChairs({ seats, available }: { seats: SeatMeta[]; available: boolean }) {
  const chairs = useMemo(() => seats.filter(s => s.available === available), [seats, available]);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => buildCloseChair(!available), [available]);
  const selected = useStadiumStore(s => s.selectedSeatIds);
  const hover = useStadiumStore(s => s.hoverTarget?.previewSeatIds);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useLayoutEffect(() => {
    if (mesh.current) placeChairs(mesh.current, chairs);
  }, [chairs]);
  useLayoutEffect(() => {
    const bank = mesh.current;
    if (!bank) return;
    chairs.forEach((seat, i) => {
      const color = selected.includes(seat.id) ? COLOR_SELECTED_GREEN :
        hover?.includes(seat.id) ? COLOR_HOVER_GOLD :
        available ? COLOR_AVAILABLE_FOCUS : COLOR_UNAVAILABLE;
      bank.setColorAt(i, color);
    });
    if (bank.instanceColor) bank.instanceColor.needsUpdate = true;
  }, [available, chairs, hover, selected]);

  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, chairs.length]} raycast={noopRaycast}>
      <meshStandardMaterial vertexColors roughness={0.55} metalness={0.04} />
    </instancedMesh>
  );
}

export function SeatingBowl() {
  const dataset = useMemo(() => getStadiumDataset(), []);
  const seatsMeshRef = useRef<THREE.InstancedMesh>(null);

  const stage = useStadiumStore((s) => s.stage);
  const focusedSectionId = useStadiumStore((s) => s.focusedSectionId);
  const selectedSeatIds = useStadiumStore((s) => s.selectedSeatIds);
  const hoverId = useStadiumStore((s) => s.hoverTarget?.kind === 'section' ? s.hoverTarget.sectionId : null);
  const filters = useStadiumStore((s) => s.filters);
  const partySize = useStadiumStore((s) => s.partySize);
  const focus = stage === 'section' && focusedSectionId ? dataset.sectionMap.get(focusedSectionId) : undefined;
  const focusSeats = focus && dataset.seatsBySection.get(focus.id);
  const distantSeats = useMemo(() => focus
    ? dataset.seats.filter(seat => seat.sectionId !== focus.id)
    : dataset.seats, [dataset, focus]);

  const terraceGeos = useMemo(() => TIER_SPECS.map(buildTierSteps), []);
  const seatGeo = useMemo(() => buildSeatGeometry(), []);
  const aisleStairsGeo = useMemo(() => buildAisleStairsGeometry(), []);
  const vomitories = useMemo(() => buildVomitoryPortalsGeometry(), []);
  const suiteWallGeo = useMemo(() => buildClubSuiteWallGeometry(), []);
  const balustradeGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const tier1 = TIER_SPECS[1];
    for (let i = 0; i < 96; i++) {
      const theta = (i / 96) * Math.PI * 2;
      pts.push(new THREE.Vector3((tier1.baseRX - 1.1) * Math.cos(theta), tier1.baseY - 0.1, (tier1.baseRZ - 1.1) * Math.sin(theta)));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 128, 0.1, 6, true);
  }, []);

  const fasciaRibbonGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const tier1 = TIER_SPECS[1];
    for (let i = 0; i < 96; i++) {
      const theta = (i / 96) * Math.PI * 2;
      pts.push(new THREE.Vector3((tier1.baseRX - 1.25) * Math.cos(theta), tier1.baseY - 1.1, (tier1.baseRZ - 1.25) * Math.sin(theta)));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 128, 0.24, 6, true);
  }, []);

  const filteredIds = useMemo(() => {
    const list = filterSections(dataset.sections, filters, partySize);
    return new Set(list.map((s) => s.id));
  }, [dataset.sections, filters, partySize]);

  const hasActiveFilter =
    filters.stand !== 'ALL' ||
    filters.tier !== 'ALL' ||
    filters.minPrice > 250 ||
    filters.maxPrice < 3500;

  useLayoutEffect(() => {
    if (seatsMeshRef.current) placeChairs(seatsMeshRef.current, distantSeats);
  }, [distantSeats]);

  useLayoutEffect(() => {
    const mesh = seatsMeshRef.current;
    if (!mesh) return;
    const selectedSet = new Set(selectedSeatIds);
    const tempColor = new THREE.Color();

    for (let i = 0; i < distantSeats.length; i++) {
      const seat = distantSeats[i];

      if (stage === 'landing' || stage === 'seated') {
        if (selectedSet.has(seat.id)) {
          tempColor.copy(COLOR_SELECTED_GREEN);
        } else if (seat.tier === 1) {
          tempColor.copy(MOSAIC_CLUB_PALETTE[Math.floor(hash01(seat.id * 17.1) * MOSAIC_CLUB_PALETTE.length)]);
        } else {
          const idx = Math.floor(hash01(seat.id * 29.7 + seat.row * 3.1) * MOSAIC_PALETTE.length);
          tempColor.copy(MOSAIC_PALETTE[idx]);
        }
      } else if (stage === 'explore') {
        if (hoverId === seat.sectionId) {
          tempColor.copy(COLOR_HOVER_GOLD);
        } else if (!filteredIds.has(seat.sectionId)) {
          tempColor.copy(COLOR_DIMMED);
        } else if (hasActiveFilter) {
          tempColor.copy(COLOR_FILTERED_MATCH);
        } else if (seat.tier === 0) {
          tempColor.copy(seat.sectionId % 2 === 0 ? COLOR_TIER_0 : COLOR_TIER_ALT);
        } else if (seat.tier === 1) {
          tempColor.copy(COLOR_TIER_1);
        } else {
          tempColor.copy(COLOR_TIER_2);
        }
      } else {
        tempColor.copy(COLOR_DIMMED);
      }
      mesh.setColorAt(i, tempColor);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [distantSeats, filteredIds, hasActiveFilter, hoverId, selectedSeatIds, stage]);

  useEffect(() => {
    return () => {
      terraceGeos.forEach((g) => g.dispose());
      seatGeo.dispose();
      aisleStairsGeo.dispose();
      vomitories.frame.dispose();
      vomitories.throat.dispose();
      suiteWallGeo.dispose();
      balustradeGeo.dispose();
      fasciaRibbonGeo.dispose();
    };
  }, [
    aisleStairsGeo,
    balustradeGeo,
    fasciaRibbonGeo,
    seatGeo,
    suiteWallGeo,
    terraceGeos,
    vomitories,
  ]);

  return (
    <group name="SeatingBowl">
      {/* Stepped concrete bowl terraces (3 merged draw calls) */}
      {terraceGeos.map((geo, idx) => (
        <mesh key={idx} geometry={geo} receiveShadow castShadow raycast={noopRaycast}>
          <meshStandardMaterial
            vertexColors
            color={idx === 1 ? '#82949b' : '#c7cdd2'}
            roughness={0.9}
            metalness={0.04}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {/* Stepped concrete radial aisles between sections (1 draw call) */}
      <mesh geometry={aisleStairsGeo} receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial color="#8f9aa5" roughness={0.92} metalness={0.03} />
      </mesh>

      {/* Concrete-hooded vomitory entrance portals in Lower & Upper tiers (2 draw calls) */}
      <mesh geometry={vomitories.frame} receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial color="#c6cdd4" roughness={0.88} metalness={0.04} />
      </mesh>
      <mesh geometry={vomitories.throat} raycast={noopRaycast}>
        <meshStandardMaterial color="#1e2730" roughness={0.96} metalness={0.04} />
      </mesh>

      {/* 200-level VIP glazed hospitality suites behind Club Tier (1 draw call) */}
      <mesh geometry={suiteWallGeo} raycast={noopRaycast}>
        <meshStandardMaterial
          color="#263847"
          emissive="#f5deb3"
          emissiveIntensity={0.08}
          roughness={0.22}
          metalness={0.55}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Glass balustrade & Springbok green/gold trim fascia along Club Tier */}
      <mesh geometry={balustradeGeo} raycast={noopRaycast}>
        <meshStandardMaterial color="#9cc0de" roughness={0.2} metalness={0.5} transparent opacity={0.38} depthWrite={false} />
      </mesh>
      <mesh geometry={fasciaRibbonGeo} raycast={noopRaycast}>
        <meshStandardMaterial color="#0b4f3a" roughness={0.55} metalness={0.18} />
      </mesh>

      <instancedMesh
        ref={seatsMeshRef}
        args={[seatGeo, undefined, dataset.seats.length]}
        receiveShadow
        raycast={noopRaycast}
      >
        <meshStandardMaterial roughness={0.58} metalness={0.08} />
      </instancedMesh>

      {focusSeats && (
        <>
          <FocusChairs seats={focusSeats} available />
          <FocusChairs seats={focusSeats} available={false} />
        </>
      )}
      {(stage === 'explore' || focus) && <SelectionLayer key={stage} section={focus} />}
    </group>
  );
}
