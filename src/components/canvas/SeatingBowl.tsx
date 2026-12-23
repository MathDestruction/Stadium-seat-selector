'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { findContiguousBlock } from '@/lib/seat-selection';
import { TIER_SPECS, filterSections, getStadiumDataset, type TierSpec } from '@/lib/stadium-data';
import { useStadiumStore } from '@/stores/stadium-store';

const noopRaycast = () => null;

const COLOR_TIER_0 = new THREE.Color('#346894');
const COLOR_TIER_1 = new THREE.Color('#24415c');
const COLOR_TIER_2 = new THREE.Color('#4d7ea4');
const COLOR_TIER_ALT = new THREE.Color('#2b587e');
const COLOR_FILTERED_MATCH = new THREE.Color('#1a6f57');
const COLOR_DIMMED = new THREE.Color('#b6c0c9');
const COLOR_UNAVAILABLE = new THREE.Color('#8e9aa6');
const COLOR_HOVER_GOLD = new THREE.Color('#f5c52c');
const COLOR_SELECTED_GREEN = new THREE.Color('#16a34a');
const COLOR_AVAILABLE_FOCUS = new THREE.Color('#2968a3');

function buildTierTerraceGeometry(spec: TierSpec): THREE.BufferGeometry {
  const segs = 128;
  const maxRows = spec.maxRows;
  const rxIn = spec.baseRX - 1.2;
  const rzIn = spec.baseRZ - 1.2;
  const rxOut = spec.baseRX + maxRows * spec.tread + 2.0;
  const rzOut = spec.baseRZ + maxRows * spec.tread + 2.0;
  const yIn = spec.baseY - 0.55;
  const yOut = spec.baseY + maxRows * spec.rise - 0.45;
  const ySlabBot = spec.baseY - 1.9;

  const positions: number[] = [];
  const indices: number[] = [];

  // Sloped top terrace face (receives shadows beneath instanced seats)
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
    const b = a + 1;
    const d = a + 2;
    const e = a + 3;
    indices.push(a, b, d, b, e, d);
  }

  // Front fascia skirt (concrete tier edge overlooking pitch)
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
    const b = a + 1;
    const d = a + 2;
    const e = a + 3;
    indices.push(a, d, b, b, d, e);
  }

  // Back riser closure so underside isn't open
  const backStart = positions.length / 3;
  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const wave =
      spec.minRows === spec.maxRows ? 1 : 0.72 + 0.28 * Math.pow(Math.abs(c), 1.5);
    const curYOut = spec.baseY + maxRows * wave * spec.rise - 0.45;
    positions.push(rxOut * c, curYOut, rzOut * s);
    positions.push(rxOut * c, yOut - 5.0, rzOut * s);
  }
  for (let i = 0; i < segs; i++) {
    const a = backStart + i * 2;
    const b = a + 1;
    const d = a + 2;
    const e = a + 3;
    indices.push(a, d, b, b, d, e);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSeatGeometry(): THREE.BufferGeometry {
  // Compact ergonomic seat silhouette: backrest slightly taller, seat pan facing +Z (rotated toward pitch)
  const g = new THREE.BoxGeometry(0.62, 0.54, 0.52);
  g.translate(0, 0.27, 0);
  return g;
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
  const beaconGeo = useMemo(() => new THREE.CylinderGeometry(0.18, 0.06, 2.8, 8), []);
  const balustradeGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const tier1 = TIER_SPECS[1];
    for (let i = 0; i < 96; i++) {
      const theta = (i / 96) * Math.PI * 2;
      pts.push(new THREE.Vector3((tier1.baseRX - 1.1) * Math.cos(theta), tier1.baseY - 0.1, (tier1.baseRZ - 1.1) * Math.sin(theta)));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 128, 0.08, 6, true);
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

  // Populate instance transforms once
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

  // Imperatively update per-instance colors when selection/hover/filter/stage changes (zero React mesh churn)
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
        } else if (seat.tier === 0) {
          tempColor.copy(seat.sectionId % 2 === 0 ? COLOR_TIER_0 : COLOR_TIER_ALT);
        } else if (seat.tier === 1) {
          tempColor.copy(COLOR_TIER_1);
        } else {
          tempColor.copy(COLOR_TIER_2);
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
        // stage === 'section'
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

  // Update floating green beacon pins above selected seats in Stage 2 ('section')
  useEffect(() => {
    const beacons = beaconsRef.current;
    if (!beacons) return;
    const dummy = new THREE.Object3D();
    const visible = stage === 'section' ? selectedSeatIds.slice(0, 6) : [];
    beacons.count = visible.length;

    visible.forEach((seatId, idx) => {
      const seat = dataset.seatMap.get(seatId);
      if (!seat) return;
      dummy.position.set(seat.pos[0], seat.pos[1] + 2.35, seat.pos[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      beacons.setMatrixAt(idx, dummy.matrix);
    });
    beacons.instanceMatrix.needsUpdate = true;
    beacons.computeBoundingSphere();
  }, [dataset.seatMap, selectedSeatIds, stage]);

  // Dispose geometries on unmount
  useEffect(() => {
    return () => {
      terraceGeos.forEach((g) => g.dispose());
      seatGeo.dispose();
      beaconGeo.dispose();
      balustradeGeo.dispose();
    };
  }, [balustradeGeo, beaconGeo, seatGeo, terraceGeos]);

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
      // Drag guard: ignore clicks that were camera orbits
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
            color={idx === 1 ? '#5e6b76' : '#c4c9ce'}
            roughness={0.9}
            metalness={0.04}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}

      {/* Subtle hospitality lounge glass balustrade along front of 200-level Club Tier */}
      <mesh geometry={balustradeGeo} raycast={noopRaycast}>
        <meshStandardMaterial color="#8faec9" roughness={0.25} metalness={0.5} transparent opacity={0.35} depthWrite={false} />
      </mesh>

      {/* All pickable seats rendered in 1 single InstancedMesh draw call */}
      <instancedMesh
        ref={seatsMeshRef}
        args={[seatGeo, undefined, dataset.seats.length]}
        receiveShadow
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <meshStandardMaterial roughness={0.62} metalness={0.06} />
      </instancedMesh>

      {/* Selected seat green pin beacons in Stage 2 (max 6 instances, 1 draw call) */}
      <instancedMesh ref={beaconsRef} args={[beaconGeo, undefined, 6]} raycast={noopRaycast}>
        <meshBasicMaterial color="#16a34a" />
      </instancedMesh>
    </group>
  );
}
