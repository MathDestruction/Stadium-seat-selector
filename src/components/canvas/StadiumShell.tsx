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
const OUTER_RX = 118.0;
const OUTER_RZ = 130.0;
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
    const taper = Math.pow(v, 1.35) * -4.0;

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

/**
 * Builds 72 sleek curved vertical facade mullions hugging the exact bulge/taper contour of the PTFE veil.
 * Merged into 1 single draw call with zero protruding straight edges.
 */
function buildCurvedRibsGeometry(
  baseRX: number,
  baseRZ: number,
  baseY: number,
  bulgeAmount: number,
  ribCount = 72
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const vSegs = 10;
  const halfW = 0.34;
  const depth = 0.65;

  for (let r = 0; r < ribCount; r++) {
    const theta = (r / ribCount) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const tx = -sin;
    const tz = cos;
    const rimH = stadiumRimHeight(theta);

    const startIdx = positions.length / 3;
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      const bulge = Math.sin(v * Math.PI) * bulgeAmount;
      const taper = Math.pow(v, 1.35) * -4.0;
      const rx = baseRX + bulge + taper + depth;
      const rz = baseRZ + bulge + taper + depth;
      const cx = rx * cos;
      const cz = rz * sin;
      const y = baseY + (rimH - baseY) * v;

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
    const drop = yDropOut + (yDropIn - yDropOut) * v + Math.sin(v * Math.PI) * 0.55;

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

function buildFlatRingGeometry(
  rxOut: number,
  rzOut: number,
  rxIn: number,
  rzIn: number,
  yLevel: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const segs = 104;

  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    positions.push(rxOut * c, yLevel, rzOut * s);
    positions.push(rxIn * c, yLevel, rzIn * s);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const d = a + 2;
    const e = a + 3;
    indices.push(a, b, d, b, e, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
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

function buildEllipseSkirtGeometry(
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
  const crownMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const innerRingMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const floodlightMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const textures = useMemo(() => {
    return {
      facade: createFacadeMembraneTexture(),
      roofOuter: createRoofOuterTexture(),
    };
  }, []);

  const geometries = useMemo(() => {
    const facadeOuter = buildFacadeGeometry(OUTER_RX, OUTER_RZ, PODIUM_Y, 6.4, 14);
    const facadeInnerBacking = buildFacadeGeometry(OUTER_RX - 3.8, OUTER_RZ - 3.8, PODIUM_Y, 4.4, 6);
    const curvedRibs = buildCurvedRibsGeometry(OUTER_RX, OUTER_RZ, PODIUM_Y, 6.4, 72);
    const roofOuter = buildSaddleRingGeometry(OUTER_RX - 3.6, OUTER_RZ - 3.6, MID_RX, MID_RZ, 0.2, 2.3, 6);
    const roofInnerGlass = buildSaddleRingGeometry(MID_RX, MID_RZ, INNER_RX, INNER_RZ, 2.3, 3.0, 3);
    const outerCrown = buildRimTubeGeometry(OUTER_RX - 3.8, OUTER_RZ - 3.8, 0.0, 1.35);
    const innerTensionRing = buildRimTubeGeometry(INNER_RX, INNER_RZ, 2.9, 0.9);

    const podiumTopDeck = buildFlatRingGeometry(146, 158, OUTER_RX - 2.0, OUTER_RZ - 2.0, PODIUM_Y);
    const podiumSkirt = buildEllipseSkirtGeometry(146, 158, 152, 164, 0, PODIUM_Y);
    const upperConcourse = buildFlatRingGeometry(OUTER_RX - 2.0, OUTER_RZ - 2.0, 91.5, 114.5, 30.4);
    const lowerApron = buildFlatRingGeometry(50, 76, 38.5, 64.5, 0.02);

    const trussGeo = new THREE.BoxGeometry(0.95, 1.35, 1);
    const floodlightGeo = new THREE.BoxGeometry(2.6, 0.8, 1.3);

    return {
      facadeOuter,
      facadeInnerBacking,
      curvedRibs,
      roofOuter,
      roofInnerGlass,
      outerCrown,
      innerTensionRing,
      podiumTopDeck,
      podiumSkirt,
      upperConcourse,
      lowerApron,
      trussGeo,
      floodlightGeo,
    };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (trussesRef.current) {
      const count = 36;
      const pOut = new THREE.Vector3();
      const pIn = new THREE.Vector3();
      const mid = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2;
        const rimH = stadiumRimHeight(theta);
        pOut.set((OUTER_RX - 4.0) * Math.cos(theta), rimH - 0.5, (OUTER_RZ - 4.0) * Math.sin(theta));
        pIn.set(INNER_RX * Math.cos(theta), rimH - 3.2, INNER_RZ * Math.sin(theta));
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
          rimH - 3.8,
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
  }, []);

  useEffect(() => {
    return () => {
      textures.facade.dispose();
      textures.roofOuter.dispose();
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [geometries, textures]);

  // Smooth RoofCanopy fade across ALL roof children (outer, glass, trusses, crown, inner ring, pods)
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
      innerGlassMatRef.current.opacity = Math.min(next * 0.48, 0.4);
      innerGlassMatRef.current.depthWrite = false;
    }
    if (trussMatRef.current) {
      trussMatRef.current.opacity = next * 0.72;
      trussMatRef.current.depthWrite = solidEnough;
    }
    if (crownMatRef.current) {
      crownMatRef.current.opacity = Math.max(0.28, next);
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
      {/* Elevated Green Point podium deck & solid tapered skirt */}
      <mesh geometry={geometries.podiumTopDeck} receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#ddd9d1" roughness={0.88} metalness={0.03} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geometries.podiumSkirt} castShadow receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#9ea8b1" roughness={0.84} metalness={0.08} side={THREE.DoubleSide} />
      </mesh>

      {/* Upper concourse ring sealing gap between Upper Tier and facade drum */}
      <mesh geometry={geometries.upperConcourse} receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#c9cfd5" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      {/* Lower bowl pitch surround apron sealing turf edge to Lower Bowl */}
      <mesh geometry={geometries.lowerApron} receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#42554a" roughness={0.92} side={THREE.DoubleSide} />
      </mesh>

      {/* Three broad ceremonial approach ramps (North, East, South) */}
      <mesh position={[0, 3.0, -172]} rotation={[0.21, 0, 0]} receiveShadow castShadow raycast={passThroughRaycast}>
        <boxGeometry args={[44, 0.9, 32]} />
        <meshStandardMaterial color="#d6d2c9" roughness={0.88} />
      </mesh>
      <mesh position={[160, 3.0, 0]} rotation={[0, 0, 0.21]} receiveShadow castShadow raycast={passThroughRaycast}>
        <boxGeometry args={[32, 0.9, 48]} />
        <meshStandardMaterial color="#d6d2c9" roughness={0.88} />
      </mesh>
      <mesh position={[0, 3.0, 172]} rotation={[-0.21, 0, 0]} receiveShadow castShadow raycast={passThroughRaycast}>
        <boxGeometry args={[44, 0.9, 32]} />
        <meshStandardMaterial color="#d6d2c9" roughness={0.88} />
      </mesh>

      {/* Inner structural drum behind translucent facade veil */}
      <mesh geometry={geometries.facadeInnerBacking} raycast={passThroughRaycast} receiveShadow>
        <meshStandardMaterial color="#c0c9d1" roughness={0.84} metalness={0.08} side={THREE.DoubleSide} />
      </mesh>

      {/* 72 curved flush exterior architectural ribs following exact veil contour */}
      <mesh geometry={geometries.curvedRibs} castShadow raycast={passThroughRaycast}>
        <meshStandardMaterial color="#d4dce3" roughness={0.48} metalness={0.28} side={THREE.DoubleSide} />
      </mesh>

      {/* Iconic undulating horizontally-banded silver-white PTFE translucent facade veil */}
      <mesh geometry={geometries.facadeOuter} castShadow receiveShadow raycast={passThroughRaycast}>
        <meshStandardMaterial
          map={textures.facade}
          color="#f2f6f9"
          roughness={0.42}
          metalness={0.14}
          transparent
          opacity={0.94}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Named RoofCanopy sub-group — inherits semi-transparency, pass-through raycasting, and Hide Roof toggle */}
      <group ref={roofGroupRef} name="RoofCanopy">
        <mesh geometry={geometries.roofOuter} castShadow receiveShadow raycast={passThroughRaycast}>
          <meshStandardMaterial
            ref={outerRoofMatRef}
            map={textures.roofOuter}
            color="#e4ebf1"
            roughness={0.34}
            metalness={0.22}
            transparent
            opacity={0.94}
            side={THREE.DoubleSide}
          />
        </mesh>

        <mesh geometry={geometries.roofInnerGlass} raycast={passThroughRaycast}>
          <meshStandardMaterial
            ref={innerGlassMatRef}
            color="#b8d9f2"
            roughness={0.14}
            metalness={0.35}
            transparent
            opacity={0.4}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        <mesh geometry={geometries.outerCrown} raycast={passThroughRaycast}>
          <meshStandardMaterial
            ref={crownMatRef}
            color="#eef3f8"
            roughness={0.36}
            metalness={0.26}
            transparent
            opacity={0.96}
          />
        </mesh>

        <mesh geometry={geometries.innerTensionRing} raycast={passThroughRaycast}>
          <meshStandardMaterial
            ref={innerRingMatRef}
            color="#cbd5e1"
            roughness={0.35}
            metalness={0.55}
            transparent
            opacity={0.92}
          />
        </mesh>

        <instancedMesh ref={trussesRef} args={[geometries.trussGeo, undefined, 36]} raycast={passThroughRaycast}>
          <meshStandardMaterial
            ref={trussMatRef}
            color="#8898a8"
            roughness={0.42}
            metalness={0.5}
            transparent
            opacity={0.9}
          />
        </instancedMesh>

        <instancedMesh ref={floodlightsRef} args={[geometries.floodlightGeo, undefined, 36]} raycast={passThroughRaycast}>
          <meshStandardMaterial
            ref={floodlightMatRef}
            color="#eef4f9"
            emissive="#f8fbff"
            emissiveIntensity={0.35}
            roughness={0.28}
            metalness={0.4}
            transparent
            opacity={0.94}
          />
        </instancedMesh>
      </group>
    </group>
  );
}
