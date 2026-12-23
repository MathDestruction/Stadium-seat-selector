'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

const noopRaycast = () => null;

/**
 * Deterministic sculpted massif geometry for Table Mountain, Devil's Peak, Signal Hill & Lion's Head.
 * All landmarks use muted, atmospheric tones so Cape Town Stadium remains the unambiguous hero.
 */
function buildTableMountainGeometry(): THREE.BufferGeometry {
  const segX = 64;
  const segZ = 24;
  const width = 1400;
  const depth = 460;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);

    const nz = z / (depth * 0.5);
    const cliffEnvelope = Math.exp(-Math.pow(nz * 1.15, 2));
    const steepNorth = nz < 0 ? Math.pow(Math.max(0, 1 + nz * 1.3), 0.48) : Math.max(0, 1 - nz * 0.85);

    // Unmistakable wide flat-topped Table Mountain plateau (~560m wide)
    const tableDist = Math.max(0, Math.abs(x + 40) - 290) / 130;
    const tableH = Math.exp(-tableDist * tableDist * 2.2) * 205 * steepNorth;

    // Sharp dramatic Devil's Peak shoulder to the East (+X)
    const devilDist = Math.hypot((x - 455) / 150, (z + 20) / 145);
    const devilH = Math.max(0, 1 - devilDist) * 195 * (0.45 + 0.55 * cliffEnvelope);

    // Subtle sandstone cliff ribs
    const gully = Math.sin(x * 0.048) * 6 + Math.cos(x * 0.11 + z * 0.03) * 4;
    const westernDrop = x < -310 ? Math.max(0, 1 - Math.abs(x + 510) / 210) * 118 * steepNorth : 0;

    let h = Math.max(tableH, devilH, westernDrop);
    if (h > 18) h += gully * Math.min(1, h / 110);
    // Crisp flat horizontal tabletop summit
    if (x > -315 && x < 235 && h > 168) {
      h = 178 + Math.sin(x * 0.025) * 2.2;
    }

    pos.setY(i, Math.max(-2, h));
  }

  geo.computeVertexNormals();
  return geo;
}

function buildSignalHillGeometry(): THREE.BufferGeometry {
  const segX = 40;
  const segZ = 20;
  const geo = new THREE.PlaneGeometry(420, 820, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);

    const ridgeX = Math.exp(-Math.pow((x - 10) / 130, 2));
    const signalSlope = ridgeX * Math.max(0, 1 - Math.abs(z + 80) / 360) * 105;

    const lionDist = Math.hypot((x + 25) / 108, (z - 220) / 118);
    const lionPeak = Math.pow(Math.max(0, 1 - lionDist), 1.3) * 185;

    const noise = Math.sin(x * 0.05 + z * 0.04) * 4;
    const h = Math.max(signalSlope, lionPeak);
    pos.setY(i, h > 8 ? h + noise : -2);
  }

  geo.computeVertexNormals();
  return geo;
}

export function CapeTownBackdrop() {
  const treesRef = useRef<THREE.InstancedMesh>(null);
  const foliageRef = useRef<THREE.InstancedMesh>(null);
  const urbanRef = useRef<THREE.InstancedMesh>(null);

  const tableGeo = useMemo(() => buildTableMountainGeometry(), []);
  const signalGeo = useMemo(() => buildSignalHillGeometry(), []);

  // Instanced coastal trees scattered across Green Point Park (West/North-West of podium)
  const treePositions = useMemo(() => {
    const list: Array<{ x: number; z: number; scale: number }> = [];
    for (let i = 0; i < 150; i++) {
      const s1 = Math.sin(i * 127.1 + 19.3) * 43758.5453;
      const s2 = Math.sin(i * 269.5 + 7.7) * 43758.5453;
      const s3 = Math.sin(i * 419.2 + 53.1) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);

      const angle =
        i < 110
          ? Math.PI * (0.65 + r1 * 0.9)
          : r1 * Math.PI * 2;
      const radius = 198 + r2 * 185;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (z < -305) continue;
      list.push({ x, z, scale: 0.78 + r3 * 0.8 });
    }
    return list;
  }, []);

  // Distant muted Green Point / Waterfront low-poly urban massing pushed further back
  const urbanBlocks = useMemo(() => {
    const blocks: Array<{ x: number; z: number; w: number; h: number; d: number }> = [];
    for (let i = 0; i < 36; i++) {
      const s1 = Math.sin(i * 73.1 + 5.3) * 19341.1234;
      const s2 = Math.sin(i * 181.7 + 11.9) * 19341.1234;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const eastHarbour = i < 20;
      const x = eastHarbour ? 330 + r1 * 210 : -360 - r1 * 180;
      const z = eastHarbour ? -80 + r2 * 360 : -180 + r2 * 320;
      blocks.push({
        x,
        z,
        w: 16 + (i % 4) * 9,
        h: 8 + (i % 5) * 4.5,
        d: 16 + ((i + 1) % 3) * 10,
      });
    }
    return blocks;
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (treesRef.current && foliageRef.current) {
      treePositions.forEach((t, i) => {
        dummy.position.set(t.x, 3.2 * t.scale, t.z);
        dummy.rotation.set(0, i * 1.1, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        treesRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, 8.8 * t.scale, t.z);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        foliageRef.current!.setMatrixAt(i, dummy.matrix);
      });
      treesRef.current.instanceMatrix.needsUpdate = true;
      foliageRef.current.instanceMatrix.needsUpdate = true;
      treesRef.current.computeBoundingSphere();
      foliageRef.current.computeBoundingSphere();
    }
    if (urbanRef.current) {
      urbanBlocks.forEach((b, i) => {
        dummy.position.set(b.x, b.h * 0.5, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        urbanRef.current!.setMatrixAt(i, dummy.matrix);
      });
      urbanRef.current.instanceMatrix.needsUpdate = true;
      urbanRef.current.computeBoundingSphere();
    }
  }, [treePositions, urbanBlocks]);

  useEffect(() => {
    return () => {
      tableGeo.dispose();
      signalGeo.dispose();
    };
  }, [signalGeo, tableGeo]);

  return (
    <group name="CapeTownBackdrop">
      {/* Ground plane — warm muted coastal plain extending out past the horizon */}
      <mesh position={[0, -0.4, 260]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={noopRaycast}>
        <planeGeometry args={[4400, 3400]} />
        <meshStandardMaterial color="#cfd5c9" roughness={0.95} metalness={0} />
      </mesh>

      {/* Green Point Urban Park lawns & winding green corridor */}
      <mesh position={[-115, -0.1, -15]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={noopRaycast}>
        <circleGeometry args={[320, 48]} />
        <meshStandardMaterial color="#9fb693" roughness={0.96} />
      </mesh>
      <mesh position={[-255, 0.0, -90]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={noopRaycast}>
        <circleGeometry args={[62, 32]} />
        <meshStandardMaterial color="#6a9eb8" roughness={0.35} metalness={0.18} />
      </mesh>

      {/* Curved urban precinct asphalt & Helen Suzman Blvd silhouette */}
      <mesh position={[0, -0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={noopRaycast}>
        <ringGeometry args={[162, 186, 72]} />
        <meshStandardMaterial color="#aeb4b8" roughness={0.92} />
      </mesh>
      <mesh position={[0, -0.02, 232]} rotation={[-Math.PI / 2, 0, 0.04]} receiveShadow raycast={noopRaycast}>
        <planeGeometry args={[950, 22]} />
        <meshStandardMaterial color="#9ea5aa" roughness={0.92} />
      </mesh>
      <mesh position={[230, -0.01, 45]} rotation={[-Math.PI / 2, 0, -0.25]} receiveShadow raycast={noopRaycast}>
        <planeGeometry args={[280, 18]} />
        <meshStandardMaterial color="#c8c2b6" roughness={0.9} />
      </mesh>

      {/* Atlantic Ocean / Table Bay (-Z north & NE coastline) */}
      <mesh position={[80, -0.2, -1180]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={noopRaycast}>
        <planeGeometry args={[4800, 1740]} />
        <meshStandardMaterial color="#5c93b5" roughness={0.38} metalness={0.22} />
      </mesh>
      <mesh position={[0, 0.3, -318]} raycast={noopRaycast}>
        <boxGeometry args={[2400, 1.4, 16]} />
        <meshStandardMaterial color="#c9c6be" roughness={0.9} />
      </mesh>

      {/* Mouille Point Lighthouse */}
      <group position={[-135, 0, -338]}>
        <mesh position={[0, 11, 0]} castShadow raycast={noopRaycast}>
          <cylinderGeometry args={[2.1, 3.0, 22, 12]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.75} />
        </mesh>
        <mesh position={[0, 7, 0]} rotation={[0.18, 0, 0]} raycast={noopRaycast}>
          <cylinderGeometry args={[2.8, 3.0, 3.4, 12]} />
          <meshStandardMaterial color="#b44c44" roughness={0.78} />
        </mesh>
        <mesh position={[0, 14, 0]} rotation={[0.18, 0, 0]} raycast={noopRaycast}>
          <cylinderGeometry args={[2.5, 2.7, 3.4, 12]} />
          <meshStandardMaterial color="#b44c44" roughness={0.78} />
        </mesh>
        <mesh position={[0, 23.5, 0]} raycast={noopRaycast}>
          <cylinderGeometry args={[2.3, 2.3, 3.0, 12]} />
          <meshStandardMaterial color="#334155" roughness={0.5} />
        </mesh>
        <mesh position={[0, 26.2, 0]} raycast={noopRaycast}>
          <coneGeometry args={[2.6, 2.8, 12]} />
          <meshStandardMaterial color="#b44c44" roughness={0.72} />
        </mesh>
      </group>

      {/* Instanced coastal pines & trees in Green Point Park */}
      <instancedMesh ref={treesRef} args={[undefined, undefined, treePositions.length]} raycast={noopRaycast}>
        <cylinderGeometry args={[0.45, 0.7, 6.4, 6]} />
        <meshStandardMaterial color="#7a6d5d" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={foliageRef} args={[undefined, undefined, treePositions.length]} raycast={noopRaycast}>
        <coneGeometry args={[4.2, 10.0, 7]} />
        <meshStandardMaterial color="#6e8c68" roughness={0.92} />
      </instancedMesh>

      {/* Subtle muted urban context blocks */}
      <instancedMesh ref={urbanRef} args={[undefined, undefined, urbanBlocks.length]} raycast={noopRaycast}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#d8dcd9" roughness={0.9} />
      </instancedMesh>

      {/* Table Mountain & Devil's Peak (+Z South, flat tabletop framed clearly behind the stadium) */}
      <mesh geometry={tableGeo} position={[180, 0, 960]} raycast={noopRaycast}>
        <meshStandardMaterial color="#8c97a0" roughness={0.98} flatShading />
      </mesh>
      <mesh position={[140, 179, 985]} scale={[2.6, 0.09, 0.48]} raycast={noopRaycast}>
        <sphereGeometry args={[105, 16, 10]} />
        <meshBasicMaterial color="#eef5fb" transparent opacity={0.28} depthWrite={false} />
      </mesh>

      {/* Signal Hill ridge sweeping into Lion's Head (-X / +Z behind West Grandstand) */}
      <mesh geometry={signalGeo} position={[-680, 0, 420]} rotation={[0, 0.22, 0]} raycast={noopRaycast}>
        <meshStandardMaterial color="#84958b" roughness={0.98} flatShading />
      </mesh>
    </group>
  );
}
