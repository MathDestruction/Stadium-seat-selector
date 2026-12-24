'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { findContiguousBlock } from '@/lib/seat-selection';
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
const COLOR_UNAVAILABLE = new THREE.Color('#97a3af');
const COLOR_HOVER_GOLD = new THREE.Color('#f5c52c');
const COLOR_SELECTED_GREEN = new THREE.Color('#16a34a');
const COLOR_AVAILABLE_FOCUS = new THREE.Color('#2563eb');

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

function buildTierTerraceGeometry(spec: TierSpec): THREE.BufferGeometry {
  const segs = 128;
  const maxRows = spec.maxRows;
  const rxIn = spec.baseRX - 1.2;
  const rzIn = spec.baseRZ - 1.2;
  const rxOut = spec.baseRX + maxRows * spec.tread + 2.2;
  const rzOut = spec.baseRZ + maxRows * spec.tread + 2.2;
  const yIn = spec.baseY - 0.55;
  const yOut = spec.baseY + maxRows * spec.rise - 0.45;
  const ySlabBot = spec.baseY - 1.9;

  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const wave =
      spec.minRows === spec.maxRows ? 1 : 0.72 + 0.28 * Math.pow(Math.abs(c), 1.5);
    const curYOut = spec.baseY + maxRows * wave * spec.rise - 0.45;
    positions.push(rxIn * c, yIn, rzIn * s);
    positions.push(rxOut * c, curYOut, rzOut * s);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const fasciaStart = positions.length / 3;
  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    positions.push(rxIn * c, ySlabBot, rzIn * s);
    positions.push(rxIn * c, yIn, rzIn * s);
  }
  for (let i = 0; i < segs; i++) {
    const a = fasciaStart + i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  const backStart = positions.length / 3;
  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const wave =
      spec.minRows === spec.maxRows ? 1 : 0.72 + 0.28 * Math.pow(Math.abs(c), 1.5);
    const curYOut = spec.baseY + maxRows * wave * spec.rise - 0.45;
    positions.push(rxOut * c, curYOut, rzOut * s);
    positions.push(rxOut * c, yOut - 5.2, rzOut * s);
  }
  for (let i = 0; i < segs; i++) {
    const a = backStart + i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Contoured 2-part low-poly stadium chair facing +Z (oriented directly toward pitch center via lookAt):
 * - Seat pan at y=0.22
 * - Slightly reclined ergonomic backrest at z=-0.20 rising to y=0.70
 */
function buildSeatGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  appendTransformedBox(positions, normals, indices, 0, 0.22, 0.04, 0.56, 0.14, 0.44, 0, 0);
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
  const indices: number[] = [];

  for (const spec of TIER_SPECS) {
    const span = (Math.PI * 2) / spec.sectionCount;
    for (let s = 0; s < spec.sectionCount; s++) {
      const theta = s * span;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const tx = -sin * 0.42;
      const tz = cos * 0.42;
      const wave = spec.minRows === spec.maxRows ? 1 : 0.72 + 0.28 * Math.pow(Math.abs(cos), 1.5);
      const rows = Math.round(spec.maxRows * wave);

      const rx0 = spec.baseRX - 0.5;
      const rz0 = spec.baseRZ - 0.5;
      const y0 = spec.baseY - 0.35;
      const rx1 = spec.baseRX + (rows - 0.5) * spec.tread;
      const rz1 = spec.baseRZ + (rows - 0.5) * spec.tread;
      const y1 = spec.baseY + (rows - 0.5) * spec.rise - 0.32;

      const v = positions.length / 3;
      positions.push(
        rx0 * cos - tx, y0, rz0 * sin - tz,
        rx0 * cos + tx, y0, rz0 * sin + tz,
        rx1 * cos - tx, y1, rz1 * sin - tz,
        rx1 * cos + tx, y1, rz1 * sin + tz
      );
      indices.push(v + 0, v + 2, v + 1, v + 1, v + 2, v + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Flush thin dark vomitory tunnel doorways inset along mid-tier walkways (never floating cubes).
 */
function buildVomitoriesGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];

  const configs: Array<{ spec: TierSpec; rowFrac: number; step: number }> = [
    { spec: TIER_SPECS[0], rowFrac: 0.72, step: 2 },
    { spec: TIER_SPECS[2], rowFrac: 0.62, step: 2 },
  ];

  for (const cfg of configs) {
    const span = (Math.PI * 2) / cfg.spec.sectionCount;
    for (let s = 0; s < cfg.spec.sectionCount; s += cfg.step) {
      const theta = s * span; // Place doorways aligned with radial aisles instead of blocking center rows!
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const tx = -sin * 1.1;
      const tz = cos * 1.1;
      const rIdx = cfg.spec.minRows * cfg.rowFrac;
      const rx = cfg.spec.baseRX + rIdx * cfg.spec.tread;
      const rz = cfg.spec.baseRZ + rIdx * cfg.spec.tread;
      const yBot = cfg.spec.baseY + rIdx * cfg.spec.rise - 0.35;
      const yTop = yBot + 1.55;

      const v = positions.length / 3;
      positions.push(
        rx * cos - tx, yBot, rz * sin - tz,
        rx * cos + tx, yBot, rz * sin + tz,
        rx * cos - tx, yTop, rz * sin - tz,
        rx * cos + tx, yTop, rz * sin + tz
      );
      indices.push(v + 0, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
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

export function SeatingBowl() {
  const dataset = useMemo(() => getStadiumDataset(), []);
  const seatsMeshRef = useRef<THREE.InstancedMesh>(null);
  const beaconsRef = useRef<THREE.InstancedMesh>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  const stage = useStadiumStore((s) => s.stage);
  const focusedSectionId = useStadiumStore((s) => s.focusedSectionId);
  const selectedSeatIds = useStadiumStore((s) => s.selectedSeatIds);
  const hoverTarget = useStadiumStore((s) => s.hoverTarget);
  const filters = useStadiumStore((s) => s.filters);
  const partySize = useStadiumStore((s) => s.partySize);
  const keepTogether = useStadiumStore((s) => s.keepTogether);

  const terraceGeos = useMemo(() => TIER_SPECS.map((spec) => buildTierTerraceGeometry(spec)), []);
  const seatGeo = useMemo(() => buildSeatGeometry(), []);
  const aisleStairsGeo = useMemo(() => buildAisleStairsGeometry(), []);
  const vomitoriesGeo = useMemo(() => buildVomitoriesGeometry(), []);
  const suiteWallGeo = useMemo(() => buildClubSuiteWallGeometry(), []);
  const beaconGeo = useMemo(() => new THREE.CylinderGeometry(0.16, 0.05, 2.7, 8), []);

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

  useEffect(() => {
    const mesh = seatsMeshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const pitchLook = new THREE.Vector3(0, 0, 0);

    for (let i = 0; i < dataset.seats.length; i++) {
      const seat = dataset.seats[i];
      dummy.position.set(seat.pos[0], seat.pos[1], seat.pos[2]);
      pitchLook.set(0, seat.pos[1], 0);
      dummy.lookAt(pitchLook);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [dataset.seats]);

  useEffect(() => {
    const mesh = seatsMeshRef.current;
    if (!mesh) return;

    const selectedSet = new Set(selectedSeatIds);
    const previewSet = new Set(hoverTarget?.previewSeatIds ?? []);
    const hoveredSectionId = hoverTarget?.kind === 'section' ? hoverTarget.sectionId : null;
    const hoveredSeatId = hoverTarget?.kind === 'seat' ? hoverTarget.seatId : null;

    const tempColor = new THREE.Color();

    for (let i = 0; i < dataset.seats.length; i++) {
      const seat = dataset.seats[i];

      if (stage === 'landing' || stage === 'seated') {
        if (selectedSet.has(seat.id)) {
          tempColor.copy(COLOR_SELECTED_GREEN);
        } else if (seat.tier === 1) {
          tempColor.copy(MOSAIC_CLUB_PALETTE[Math.floor(hash01(seat.id * 17.1) * MOSAIC_CLUB_PALETTE.length)]);
        } else {
          // Iconic Cape Town Stadium silver-slate/coastal-blue dappled mosaic speckle
          const idx = Math.floor(hash01(seat.id * 29.7 + seat.row * 3.1) * MOSAIC_PALETTE.length);
          tempColor.copy(MOSAIC_PALETTE[idx]);
        }
      } else if (stage === 'explore') {
        if (hoveredSectionId === seat.sectionId) {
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
        if (seat.sectionId !== focusedSectionId) {
          tempColor.copy(selectedSet.has(seat.id) ? COLOR_SELECTED_GREEN : COLOR_DIMMED);
        } else if (selectedSet.has(seat.id)) {
          tempColor.copy(COLOR_SELECTED_GREEN);
        } else if (seat.id === hoveredSeatId || previewSet.has(seat.id)) {
          tempColor.copy(COLOR_HOVER_GOLD);
        } else if (seat.available) {
          tempColor.copy(COLOR_AVAILABLE_FOCUS);
        } else {
          tempColor.copy(COLOR_UNAVAILABLE);
        }
      }

      mesh.setColorAt(i, tempColor);
    }

    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [
    dataset.seats,
    filteredIds,
    focusedSectionId,
    hasActiveFilter,
    hoverTarget,
    selectedSeatIds,
    stage,
  ]);

  useEffect(() => {
    const beacons = beaconsRef.current;
    if (!beacons) return;
    const dummy = new THREE.Object3D();
    const visible = stage === 'section' ? selectedSeatIds.slice(0, 6) : [];
    beacons.count = visible.length;

    visible.forEach((seatId, idx) => {
      const seat = dataset.seatMap.get(seatId);
      if (!seat) return;
      dummy.position.set(seat.pos[0], seat.pos[1] + 2.3, seat.pos[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      beacons.setMatrixAt(idx, dummy.matrix);
    });
    beacons.instanceMatrix.needsUpdate = true;
    beacons.computeBoundingSphere();
  }, [dataset.seatMap, selectedSeatIds, stage]);

  useEffect(() => {
    return () => {
      terraceGeos.forEach((g) => g.dispose());
      seatGeo.dispose();
      aisleStairsGeo.dispose();
      vomitoriesGeo.dispose();
      suiteWallGeo.dispose();
      beaconGeo.dispose();
      balustradeGeo.dispose();
      fasciaRibbonGeo.dispose();
    };
  }, [
    aisleStairsGeo,
    balustradeGeo,
    beaconGeo,
    fasciaRibbonGeo,
    seatGeo,
    suiteWallGeo,
    terraceGeos,
    vomitoriesGeo,
  ]);

  const handlePointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handlePointerMove = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      if (e.instanceId === undefined) return;
      const seat = dataset.seats[e.instanceId];
      if (!seat) return;

      const state = useStadiumStore.getState();
      if (state.stage === 'explore') {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        state.setHoverTarget({
          kind: 'section',
          sectionId: seat.sectionId,
          screenX: e.clientX,
          screenY: e.clientY,
        });
      } else if (state.stage === 'section') {
        if (seat.sectionId !== state.focusedSectionId) {
          document.body.style.cursor = 'default';
          state.setHoverTarget(null);
          return;
        }
        e.stopPropagation();
        document.body.style.cursor = seat.available ? 'pointer' : 'not-allowed';

        let previewSeatIds: number[] | undefined;
        if (
          seat.available &&
          keepTogether &&
          partySize > 1 &&
          state.selectedSeatIds.length === 0
        ) {
          const secSeats = dataset.seatsBySection.get(seat.sectionId) ?? [];
          previewSeatIds = findContiguousBlock(secSeats, seat.id, partySize) ?? [seat.id];
        } else if (seat.available) {
          previewSeatIds = [seat.id];
        }

        state.setHoverTarget({
          kind: 'seat',
          sectionId: seat.sectionId,
          seatId: seat.id,
          previewSeatIds,
          screenX: e.clientX,
          screenY: e.clientY,
        });
      }
    },
    [dataset.seats, dataset.seatsBySection, keepTogether, partySize]
  );

  const handlePointerOut = useCallback(() => {
    document.body.style.cursor = 'default';
    useStadiumStore.getState().setHoverTarget(null);
  }, []);

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      if (e.instanceId === undefined) return;
      if (pointerDownPosRef.current) {
        const dx = e.clientX - pointerDownPosRef.current.x;
        const dy = e.clientY - pointerDownPosRef.current.y;
        if (Math.hypot(dx, dy) > 6) return;
      }

      const seat = dataset.seats[e.instanceId];
      if (!seat) return;
      const state = useStadiumStore.getState();

      if (state.stage === 'explore') {
        e.stopPropagation();
        state.focusSection(seat.sectionId);
      } else if (state.stage === 'section') {
        if (seat.sectionId !== state.focusedSectionId) return;
        e.stopPropagation();
        state.clickSeat(seat.id);
      }
    },
    [dataset.seats]
  );

  return (
    <group name="SeatingBowl">
      {/* Stepped concrete bowl terraces (3 merged draw calls) */}
      {terraceGeos.map((geo, idx) => (
        <mesh key={idx} geometry={geo} receiveShadow castShadow raycast={noopRaycast}>
          <meshStandardMaterial
            color={idx === 1 ? '#4e5b68' : '#b8bfc7'}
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

      {/* Dark vomitory entrance portals in Lower & Upper tiers (1 draw call) */}
      <mesh geometry={vomitoriesGeo} raycast={noopRaycast}>
        <meshStandardMaterial color="#1b232c" roughness={0.95} metalness={0.05} />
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

      {/* All contoured pickable stadium chairs rendered in 1 single InstancedMesh draw call */}
      <instancedMesh
        ref={seatsMeshRef}
        args={[seatGeo, undefined, dataset.seats.length]}
        receiveShadow
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <meshStandardMaterial roughness={0.58} metalness={0.08} />
      </instancedMesh>

      {/* Selected seat green pin beacons in Stage 2 (max 6 instances, 1 draw call) */}
      <instancedMesh ref={beaconsRef} args={[beaconGeo, undefined, 6]} raycast={noopRaycast}>
        <meshBasicMaterial color="#16a34a" />
      </instancedMesh>
    </group>
  );
}
