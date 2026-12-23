'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createFacadeMembraneTexture,
  createRoofOuterTexture,
} from '@/lib/procedural-textures';
import { stadiumRimHeight } from '@/lib/stadium-data';
import { transientScene, useStadiumStore } from '@/stores/stadium-store';

export interface StadiumShellProps {
  /** Swap boundary for future Blender-exported cape-town-stadium-shell.glb */
  variant?: 'procedural' | 'glb';
}

const SEGMENTS = 128;
const PODIUM_Y = 6.5;
const OUTER_RX = 132.5;
const OUTER_RZ = 145.0;
const MID_RX = 64.0;
const MID_RZ = 88.0;
const INNER_RX = 48.0;
const INNER_RZ = 72.0;

/** No-op raycast so pointer events pass directly through the roof canopy to SeatingBowl. */
const passThroughRaycast = () => null;

function buildFacadeGeometry(
  baseRX: number,
  baseRZ: number,
  baseY: number,
  bulgeAmount: number,
  verticalSegs = 12
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= verticalSegs; iv++) {
    const v = iv / verticalSegs;
    const bulge = Math.sin(v * Math.PI) * bulgeAmount;
    const taper = Math.pow(v, 1.35) * -4.2; // curves gracefully inward near roof crown

    for (let iu = 0; iu <= SEGMENTS; iu++) {
      const u = iu / SEGMENTS;
      const theta = u * Math.PI * 2;
      const rimH = stadiumRimHeight(theta);
      const y = baseY + (rimH - baseY) * v;
      const rx = baseRX + bulge + taper;
      const rz = baseRZ + bulge + taper;

      positions.push(rx * Math.cos(theta), y, rz * Math.sin(theta));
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

function buildSaddleRingGeometry(
  rxOut: number,
  rzOut: number,
  rxIn: number,
  rzIn: number,
  yDropOut: number,
  yDropIn: number,
  radialSegs = 6
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ir = 0; ir <= radialSegs; ir++) {
    const v = ir / radialSegs;
    const rx = rxOut + (rxIn - rxOut) * v;
    const rz = rzOut + (rzIn - rzOut) * v;
    const drop = yDropOut + (yDropIn - yDropOut) * v + Math.sin(v * Math.PI) * 0.65;

    for (let iu = 0; iu <= SEGMENTS; iu++) {
      const u = iu / SEGMENTS;
      const theta = u * Math.PI * 2;
      const y = stadiumRimHeight(theta) - drop;
      positions.push(rx * Math.cos(theta), y, rz * Math.sin(theta));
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

function buildRimTubeGeometry(rx: number, rz: number, yDrop: number, radius: number): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const count = 96;
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    pts.push(new THREE.Vector3(rx * Math.cos(theta), stadiumRimHeight(theta) - yDrop, rz * Math.sin(theta)));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  return new THREE.TubeGeometry(curve, 128, radius, 10, true);
}

function buildEllipsePrismGeometry(
  rxTop: number,
  rzTop: number,
  rxBot: number,
  rzBot: number,
  yBot: number,
  yTop: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const segs = 96;

  // Side wall
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    positions.push(rxBot * c, yBot, rzBot * s);
    positions.push(rxTop * c, yTop, rzTop * s);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const d = a + 2;
    const e = a + 3;
    indices.push(a, d, b, b, d, e);
  }

  // Top deck ring cap (leaving pitch cutout inside bowl radius 46x72)
  const capBase = positions.length / 3;
  const innerCutX = 46;
  const innerCutZ = 72;
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    positions.push(rxTop * c, yTop, rzTop * s);
    positions.push(innerCutX * c, yTop, innerCutZ * s);
  }
  for (let i = 0; i < segs; i++) {
    const a = capBase + i * 2;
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

export function StadiumShell({ variant = 'procedural' }: StadiumShellProps) {
  void variant; // Future v2.1 GLB loader mounts cape-town-stadium-shell.glb using the same world contract.

  const roofGroupRef = useRef<THREE.Group>(null);
  const ribsRef = useRef<THREE.InstancedMesh>(null);
  const trussesRef = useRef<THREE.InstancedMesh>(null);
  const floodlightsRef = useRef<THREE.InstancedMesh>(null);
  const podiumColumnsRef = useRef<THREE.InstancedMesh>(null);

  const outerRoofMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const innerGlassMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const trussMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const crownMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const textures = useMemo(() => {
    return {
      facade: createFacadeMembraneTexture(),
      roofOuter: createRoofOuterTexture(),
    };
  }, []);

  const geometries = useMemo(() => {
    const facadeOuter = buildFacadeGeometry(OUTER_RX, OUTER_RZ, PODIUM_Y, 7.2, 14);
    const facadeInnerBacking = buildFacadeGeometry(OUTER_RX - 5.2, OUTER_RZ - 5.2, PODIUM_Y, 5.0, 6);
    const roofOuter = buildSaddleRingGeometry(OUTER_RX - 3.6, OUTER_RZ - 3.6, MID_RX, MID_RZ, 0.2, 2.3, 6);
    const roofInnerGlass = buildSaddleRingGeometry(MID_RX, MID_RZ, INNER_RX, INNER_RZ, 2.3, 3.0, 3);
    const outerCrown = buildRimTubeGeometry(OUTER_RX - 3.9, OUTER_RZ - 3.9, 0.0, 1.35);
    const innerTensionRing = buildRimTubeGeometry(INNER_RX, INNER_RZ, 2.9, 0.95);
    const podiumDeck = buildEllipsePrismGeometry(156, 170, 162, 176, 0, PODIUM_Y);
    const podiumLip = buildRimTubeGeometry(156.2, 170.2, 0, 0.01); // unused placeholder removed below

    const ribGeo = new THREE.BoxGeometry(0.95, 1, 2.2);
    const trussGeo = new THREE.BoxGeometry(1.1, 1.5, 1);
    const floodlightGeo = new THREE.BoxGeometry(2.8, 0.85, 1.4);
    const colGeo = new THREE.BoxGeometry(2.1, PODIUM_Y, 2.1);

    podiumLip.dispose();
    return {
      facadeOuter,
      facadeInnerBacking,
      roofOuter,
      roofInnerGlass,
      outerCrown,
      innerTensionRing,
      podiumDeck,
      ribGeo,
      trussGeo,
      floodlightGeo,
      colGeo,
    };
  }, []);

  // Populate instanced ribs, trusses, integrated floodlights, and podium colonnade
  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (ribsRef.current) {
      const count = 72;
      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2;
        const rimH = stadiumRimHeight(theta);
        const h = rimH - PODIUM_Y;
        const rMidX = OUTER_RX + 2.2;
        const rMidZ = OUTER_RZ + 2.2;
        dummy.position.set(rMidX * Math.cos(theta), PODIUM_Y + h * 0.5, rMidZ * Math.sin(theta));
        dummy.rotation.set(0, -theta, 0);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        ribsRef.current.setMatrixAt(i, dummy.matrix);
      }
      ribsRef.current.instanceMatrix.needsUpdate = true;
      ribsRef.current.computeBoundingSphere();
    }

    if (trussesRef.current) {
      const count = 36;
      const pOut = new THREE.Vector3();
      const pIn = new THREE.Vector3();
      const mid = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2;
        const rimH = stadiumRimHeight(theta);
        pOut.set((OUTER_RX - 4.2) * Math.cos(theta), rimH - 0.5, (OUTER_RZ - 4.2) * Math.sin(theta));
        pIn.set(INNER_RX * Math.cos(theta), rimH - 3.3, INNER_RZ * Math.sin(theta));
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
        dummy.position.set(
          (INNER_RX + 1.2) * Math.cos(theta),
          rimH - 3.9,
          (INNER_RZ + 1.2) * Math.sin(theta)
        );
        dummy.lookAt(center);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        floodlightsRef.current.setMatrixAt(i, dummy.matrix);
      }
      floodlightsRef.current.instanceMatrix.needsUpdate = true;
      floodlightsRef.current.computeBoundingSphere();
    }

    if (podiumColumnsRef.current) {
      const count = 48;
      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2;
        dummy.position.set(158 * Math.cos(theta), PODIUM_Y * 0.5, 172 * Math.sin(theta));
        dummy.rotation.set(0, -theta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        podiumColumnsRef.current.setMatrixAt(i, dummy.matrix);
      }
      podiumColumnsRef.current.instanceMatrix.needsUpdate = true;
      podiumColumnsRef.current.computeBoundingSphere();
    }
  }, []);

  // Cleanup GPU resources on unmount
  useEffect(() => {
    return () => {
      textures.facade.dispose();
      textures.roofOuter.dispose();
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [geometries, textures]);

  // Smooth RoofCanopy fade between solid (landing/seated) and semi-transparent (explore/section)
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

    const solidEnough = next > 0.65;
    if (outerRoofMatRef.current) {
      outerRoofMatRef.current.opacity = next;
      outerRoofMatRef.current.depthWrite = solidEnough;
    }
    if (innerGlassMatRef.current) {
      innerGlassMatRef.current.opacity = Math.min(next * 0.52, 0.44);
      innerGlassMatRef.current.depthWrite = false;
    }
    if (trussMatRef.current) {
      trussMatRef.current.opacity = Math.max(0.12, next * 0.92);
      trussMatRef.current.depthWrite = solidEnough;
    }
    if (crownMatRef.current) {
      crownMatRef.current.opacity = Math.max(0.32, next);
      crownMatRef.current.depthWrite = solidEnough;
    }
  });

  return (
    <group name="StadiumShell">
      {/* Elevated Green Point podium & undercroft */}
      <mesh
        geometry={geometries.podiumDeck}
        castShadow
        receiveShadow
        raycast={passThroughRaycast}
      >
        <meshStandardMaterial color="#d9d6cf" roughness={0.86} metalness={0.04} />
      </mesh>
      <instancedMesh
        ref={podiumColumnsRef}
        args={[geometries.colGeo, undefined, 48]}
        castShadow
        receiveShadow
        raycast={passThroughRaycast}
      >
        <meshStandardMaterial color="#8f9aa4" roughness={0.8} metalness={0.08} />
      </instancedMesh>

      {/* Three broad ceremonial approach ramps (North, East, South) */}
      <mesh
        position={[0, 3.0, -184]}
        rotation={[0.20, 0, 0]}
        receiveShadow
        castShadow
        raycast={passThroughRaycast}
      >
        <boxGeometry args={[48, 0.9, 34]} />
        <meshStandardMaterial color="#d2cfc7" roughness={0.88} />
      </mesh>
      <mesh
        position={[170, 3.0, 0]}
        rotation={[0, 0, 0.20]}
        receiveShadow
        castShadow
        raycast={passThroughRaycast}
      >
        <boxGeometry args={[34, 0.9, 52]} />
        <meshStandardMaterial color="#d2cfc7" roughness={0.88} />
      </mesh>
      <mesh
        position={[0, 3.0, 184]}
        rotation={[-0.20, 0, 0]}
        receiveShadow
        castShadow
        raycast={passThroughRaycast}
      >
        <boxGeometry args={[48, 0.9, 34]} />
        <meshStandardMaterial color="#d2cfc7" roughness={0.88} />
      </mesh>

      {/* Warm inner structural bowl backing drum (creates depth behind translucent veil) */}
      <mesh
        geometry={geometries.facadeInnerBacking}
        raycast={passThroughRaycast}
        receiveShadow
      >
        <meshStandardMaterial
          color="#b9c3cc"
          roughness={0.82}
          metalness={0.1}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* 72 outward-bowed exterior vertical ribs */}
      <instancedMesh
        ref={ribsRef}
        args={[geometries.ribGeo, undefined, 72]}
        castShadow
        raycast={passThroughRaycast}
      >
        <meshStandardMaterial color="#9aa7b3" roughness={0.55} metalness={0.42} />
      </instancedMesh>

      {/* Iconic undulating horizontally-banded silver-white PTFE translucent facade veil */}
      <mesh
        geometry={geometries.facadeOuter}
        castShadow
        receiveShadow
        raycast={passThroughRaycast}
      >
        <meshStandardMaterial
          map={textures.facade}
          color="#f1f5f8"
          roughness={0.42}
          metalness={0.14}
          transparent
          opacity={0.93}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Named RoofCanopy sub-group — inherits semi-transparency, pass-through raycasting, and Hide Roof toggle */}
      <group ref={roofGroupRef} name="RoofCanopy">
        {/* Outer saddle-curved enamelled silver-grey roof ring */}
        <mesh
          geometry={geometries.roofOuter}
          castShadow
          receiveShadow
          raycast={passThroughRaycast}
        >
          <meshStandardMaterial
            ref={outerRoofMatRef}
            map={textures.roofOuter}
            color="#e2e9ef"
            roughness={0.34}
            metalness={0.22}
            transparent
            opacity={0.94}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Inner 16m clear glass skylight ring overlooking the pitch */}
        <mesh geometry={geometries.roofInnerGlass} raycast={passThroughRaycast}>
          <meshStandardMaterial
            ref={innerGlassMatRef}
            color="#b8d9f2"
            roughness={0.14}
            metalness={0.35}
            transparent
            opacity={0.42}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Exterior fascia crown lip */}
        <mesh geometry={geometries.outerCrown} raycast={passThroughRaycast}>
          <meshStandardMaterial
            ref={crownMatRef}
            color="#edf2f7"
            roughness={0.38}
            metalness={0.28}
            transparent
            opacity={0.96}
          />
        </mesh>

        {/* Inner compression/tension ring hoop */}
        <mesh geometry={geometries.innerTensionRing} raycast={passThroughRaycast}>
          <meshStandardMaterial
            color="#cbd5e1"
            roughness={0.35}
            metalness={0.55}
            transparent
            opacity={0.9}
          />
        </mesh>

        {/* 36 radial steel tension trusses */}
        <instancedMesh
          ref={trussesRef}
          args={[geometries.trussGeo, undefined, 36]}
          raycast={passThroughRaycast}
        >
          <meshStandardMaterial
            ref={trussMatRef}
            color="#8898a8"
            roughness={0.42}
            metalness={0.5}
            transparent
            opacity={0.9}
          />
        </instancedMesh>

        {/* Integrated floodlight pods along inner ring (no corner floodlight towers) */}
        <instancedMesh
          ref={floodlightsRef}
          args={[geometries.floodlightGeo, undefined, 36]}
          raycast={passThroughRaycast}
        >
          <meshStandardMaterial
            color="#eef4f9"
            emissive="#f8fbff"
            emissiveIntensity={0.35}
            roughness={0.28}
            metalness={0.4}
          />
        </instancedMesh>
      </group>
    </group>
  );
}
