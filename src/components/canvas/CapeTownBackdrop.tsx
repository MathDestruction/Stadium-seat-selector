'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

const noopRaycast = () => null;

/**
 * Deterministic sculpted massif geometry for Table Mountain, Devil's Peak, Signal Hill & Lion's Head.
 * All landmarks use muted, atmospheric tones so Cape Town Stadium remains the unambiguous hero.
 */
function buildTableMountainGeometry(): THREE.BufferGeometry {
  const segX = 56;
  const segZ = 24;
  const width = 1280;
  const depth = 460;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);

    // Distance along ridge (Table Mountain plateau roughly x = -320..+210, Devil's Peak near x = +430)
    const nz = z / (depth * 0.5); // -1 north cliff facing stadium, +1 back
    const cliffEnvelope = Math.exp(-Math.pow(nz * 1.15, 2));
    const steepNorth = nz < 0 ? Math.pow(Math.max(0, 1 + nz * 1.25), 0.55) : Math.max(0, 1 - nz * 0.9);

    // Flat-topped Table Mountain plateau
    const tableDist = Math.max(0, Math.abs(x + 55) - 240) / 145;
    const tableH = Math.exp(-tableDist * tableDist * 1.9) * 285 * steepNorth;

    // Sharp dramatic Devil's Peak shoulder to the East (+X)
    const devilDist = Math.hypot((x - 420) / 145, (z + 25) / 135);
    const devilH = Math.max(0, 1 - devilDist) * 265 * (0.4 + 0.6 * cliffEnvelope);

    // Subtle sandstone ridge facets & vertical gullies
    const gully = Math.sin(x * 0.042) * 8 + Math.cos(x * 0.095 + z * 0.03) * 5;
    const westernDrop = x < -260 ? Math.max(0, 1 - Math.abs(x + 480) / 190) * 145 * steepNorth : 0;

    let h = Math.max(tableH, devilH, westernDrop);
    if (h > 22) {
      h += gully * Math.min(1, h / 120);
    }
    // Flatten the signature horizontal tabletop summit cleanly
    if (x > -275 && x < 175 && h > 258) {
      h = 266 + Math.sin(x * 0.03) * 3.5;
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

    // Sweeping Signal Hill ridge running roughly North-South (-Z to +Z), rising into Lion's Head (+Z)
    const ridgeX = Math.exp(-Math.pow((x - 10) / 135, 2));
    const signalSlope = ridgeX * Math.max(0, 1 - Math.abs(z + 80) / 360) * 128;

    // Iconic peaked cone of Lion's Head at the south end of the ridge
    const lionDist = Math.hypot((x + 25) / 115, (z - 210) / 125);
    const lionPeak = Math.pow(Math.max(0, 1 - lionDist), 1.35) * 235;

    const noise = Math.sin(x * 0.05 + z * 0.04) * 5;
    const h = Math.max(signalSlope, lionPeak);
    pos.setY(i, h > 8 ? h + noise : -2);
  }

  geo.computeVertexNormals();
  return geo;
}

export function CapeTownBackdrop() {
  const treesRef = useRef<THREE.InstancedMesh>(null);
  const foliageRef = useRef<THREE.InstancedMesh>(null);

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

      // Cluster most trees around Green Point Urban Park (-X and -Z/-X side) plus scattered perimeter
      const angle =
        i < 110
          ? Math.PI * (0.65 + r1 * 0.9) // West & North-West park corridor
          : r1 * Math.PI * 2;
      const radius = 195 + r2 * 185;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      // Keep out of Table Bay ocean (-Z past shoreline)
      if (z < -310) continue;
      list.push({ x, z, scale: 0.8 + r3 * 0.85 });
    }
    return list;
  }, []);

  // Distant muted Green Point / Waterfront low-poly urban massing
  const urbanBlocks = useMemo(() => {
    const blocks: Array<{ x: number; z: number; w: number; h: number; d: number }> = [];
    for (let i = 0; i < 42; i++) {
      const s1 = Math.sin(i * 73.1 + 5.3) * 19341.1234;
      const s2 = Math.sin(i * 181.7 + 11.9) * 19341.1234;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const eastHarbour = i < 24;
      const x = eastHarbour ? 280 + r1 * 210 : -340 - r1 * 180;
      const z = eastHarbour ? -90 + r2 * 360 : -180 + r2 * 340;
      blocks.push({
        x,
        z,
        w: 18 + (i % 4) * 10,
        h: 9 + (i % 6) * 5.5,
        d: 18 + ((i + 1) % 3) * 11,
      });
    }
    return blocks;
  }, []);

  const urbanRef = useRef<THREE.InstancedMesh>(null);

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
        <planeGeometry args={[4200, 3200]} />
        <meshStandardMaterial color="#cfd5c9" roughness={0.95} metalness={0} />
      </mesh>

      {/* Green Point Urban Park lawns & winding green corridor */}
      <mesh position={[-120, -0.1, -20]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={noopRaycast}>
        <circleGeometry args={[320, 48]} />
        <meshStandardMaterial color="#9fb693" roughness={0.96} />
      </mesh>
      <mesh position={[-255, 0.0, -90]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={noopRaycast}>
        <circleGeometry args={[62, 32]} />
        <meshStandardMaterial color="#7ea9bd" roughness={0.35} metalness={0.18} />
      </mesh>

      {/* Curved urban precinct asphalt & Helen Suzman Blvd silhouette */}
      <mesh position={[0, -0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={noopRaycast}>
        <ringGeometry args={[174, 198, 72]} />
        <meshStandardMaterial color="#aeb4b8" roughness={0.92} />
      </mesh>
      <mesh position={[0, -0.02, 235]} rotation={[-Math.PI / 2, 0, 0.04]} receiveShadow raycast={noopRaycast}>
        <planeGeometry args={[950, 24]} />
        <meshStandardMaterial color="#9ea5aa" roughness={0.92} />
      </mesh>
      {/* Fan Walk plaza approach from City/Waterfront (+X/+Z) */}
      <mesh position={[230, -0.01, 45]} rotation={[-Math.PI / 2, 0, -0.25]} receiveShadow raycast={noopRaycast}>
        <planeGeometry args={[280, 20]} />
        <meshStandardMaterial color="#c8c2b6" roughness={0.9} />
      </mesh>

      {/* Atlantic Ocean / Table Bay (-Z north & NE coastline) */}
      <mesh position={[80, -0.2, -1180]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={noopRaycast}>
        <planeGeometry args={[4600, 1740]} />
        <meshStandardMaterial color="#6f9fb8" roughness={0.38} metalness={0.22} />
      </mesh>
      {/* Promenade seawall band along Mouille Point */}
      <mesh position={[0, 0.3, -318]} raycast={noopRaycast}>
        <boxGeometry args={[2400, 1.4, 16]} />
        <meshStandardMaterial color="#c9c6be" roughness={0.9} />
      </mesh>

      {/* Mouille Point Lighthouse (iconic red & white coastal landmark to the North) */}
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

      {/* Instanced coastal pines & trees in Green Point Park (2 draw calls total) */}
      <instancedMesh ref={treesRef} args={[undefined, undefined, treePositions.length]} raycast={noopRaycast}>
        <cylinderGeometry args={[0.45, 0.7, 6.4, 6]} />
        <meshStandardMaterial color="#7a6d5d" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={foliageRef} args={[undefined, undefined, treePositions.length]} raycast={noopRaycast}>
        <coneGeometry args={[4.4, 10.5, 7]} />
        <meshStandardMaterial color="#6e8c68" roughness={0.92} />
      </instancedMesh>

      {/* Subtle muted urban context blocks around Green Point / Waterfront (1 draw call) */}
      <instancedMesh ref={urbanRef} args={[undefined, undefined, urbanBlocks.length]} raycast={noopRaycast}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#d2d5d6" roughness={0.9} />
      </instancedMesh>

      {/* Table Mountain & Devil's Peak (+Z South, atmospheric muted sandstone/fynbos) */}
      <mesh geometry={tableGeo} position={[90, 0, 960]} raycast={noopRaycast}>
        <meshStandardMaterial color="#969ea6" roughness={0.98} flatShading />
      </mesh>
      {/* Subtle whisper of Cape Town's iconic "tablecloth" cloud brushing the summit */}
      <mesh position={[20, 276, 980]} scale={[1.8, 0.16, 0.55]} raycast={noopRaycast}>
        <sphereGeometry args={[120, 16, 10]} />
        <meshBasicMaterial color="#eef5fb" transparent opacity={0.42} depthWrite={false} />
      </mesh>

      {/* Signal Hill ridge sweeping into Lion's Head (-X / +Z behind West Grandstand) */}
      <mesh geometry={signalGeo} position={[-660, 0, 320]} rotation={[0, 0.16, 0]} raycast={noopRaycast}>
        <meshStandardMaterial color="#8d9b92" roughness={0.98} flatShading />
      </mesh>
    </group>
  );
}
