'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createRugbyPitchTexture,
  createScoreboardTexture,
  drawScoreboardCanvas,
} from '@/lib/procedural-textures';
import { PITCH_DIMS } from '@/lib/stadium-data';

const noopRaycast = () => null;

const PLAYER_COUNT = 31; // 15 Springboks + 15 All Blacks + 1 Referee

interface PlayerSeed {
  team: 'RSA' | 'NZL' | 'REF';
  baseX: number;
  baseZ: number;
  speed: number;
  phase: number;
  role: 'forward' | 'back' | 'ref';
}

function createPlayerSeeds(): PlayerSeed[] {
  const seeds: PlayerSeed[] = [];
  // 15 Springboks (deep green & gold)
  for (let i = 0; i < 8; i++) {
    seeds.push({
      team: 'RSA',
      baseX: -14 + i * 3.8,
      baseZ: 2 + (i % 3) * 3.5,
      speed: 0.7 + (i % 4) * 0.12,
      phase: i * 0.9,
      role: 'forward',
    });
  }
  for (let i = 0; i < 7; i++) {
    seeds.push({
      team: 'RSA',
      baseX: -24 + i * 8.0,
      baseZ: 12 + (i % 3) * 6.5,
      speed: 0.95 + (i % 3) * 0.15,
      phase: i * 1.1 + 2.0,
      role: 'back',
    });
  }
  // 15 All Blacks (charcoal black)
  for (let i = 0; i < 8; i++) {
    seeds.push({
      team: 'NZL',
      baseX: -13 + i * 3.7,
      baseZ: -4 - (i % 3) * 3.5,
      speed: 0.72 + (i % 4) * 0.11,
      phase: i * 0.8 + 1.4,
      role: 'forward',
    });
  }
  for (let i = 0; i < 7; i++) {
    seeds.push({
      team: 'NZL',
      baseX: -23 + i * 7.8,
      baseZ: -15 - (i % 3) * 6.5,
      speed: 0.92 + (i % 3) * 0.14,
      phase: i * 1.05 + 3.5,
      role: 'back',
    });
  }
  // Referee
  seeds.push({
    team: 'REF',
    baseX: 3,
    baseZ: 1,
    speed: 0.8,
    phase: 0.5,
    role: 'ref',
  });
  return seeds;
}

function RugbyPosts({ zPos }: { zPos: number }) {
  return (
    <group position={[0, 0, zPos]}>
      {/* Left upright */}
      <mesh position={[-2.8, 7.0, 0]} castShadow raycast={noopRaycast}>
        <cylinderGeometry args={[0.11, 0.14, 14, 8]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.32} metalness={0.18} />
      </mesh>
      {/* Right upright */}
      <mesh position={[2.8, 7.0, 0]} castShadow raycast={noopRaycast}>
        <cylinderGeometry args={[0.11, 0.14, 14, 8]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.32} metalness={0.18} />
      </mesh>
      {/* Crossbar (3.0m) */}
      <mesh position={[0, 3.0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow raycast={noopRaycast}>
        <cylinderGeometry args={[0.1, 0.1, 5.6, 8]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.32} metalness={0.18} />
      </mesh>
      {/* Protective green post pads */}
      <mesh position={[-2.8, 1.0, 0]} raycast={noopRaycast}>
        <cylinderGeometry args={[0.28, 0.28, 2.0, 10]} />
        <meshStandardMaterial color="#0b4f3a" roughness={0.68} />
      </mesh>
      <mesh position={[2.8, 1.0, 0]} raycast={noopRaycast}>
        <cylinderGeometry args={[0.28, 0.28, 2.0, 10]} />
        <meshStandardMaterial color="#0b4f3a" roughness={0.68} />
      </mesh>
    </group>
  );
}

export function RugbyMatchStage() {
  const bodiesRef = useRef<THREE.InstancedMesh>(null);
  const headsRef = useRef<THREE.InstancedMesh>(null);
  const ballRef = useRef<THREE.Mesh>(null);

  const timeRef = useRef(0);
  const lastClockSecRef = useRef(-1);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const playerSeeds = useMemo(() => createPlayerSeeds(), []);

  const pitchTexture = useMemo(() => createRugbyPitchTexture(), []);
  const scoreboard = useMemo(() => createScoreboardTexture('64:12'), []);

  // Initialize player team colors once
  useEffect(() => {
    if (!bodiesRef.current || !headsRef.current) return;
    const bodyColor = new THREE.Color();
    const skinPalette = ['#d8b190', '#8d5b3b', '#b8835c', '#e2c2a3', '#6e432a'];
    const headColor = new THREE.Color();

    playerSeeds.forEach((p, idx) => {
      if (p.team === 'RSA') bodyColor.set('#0b5d40');
      else if (p.team === 'NZL') bodyColor.set('#1a1f26');
      else bodyColor.set('#38bdf8');
      bodiesRef.current!.setColorAt(idx, bodyColor);

      headColor.set(skinPalette[idx % skinPalette.length]);
      headsRef.current!.setColorAt(idx, headColor);
    });

    if (bodiesRef.current.instanceColor) bodiesRef.current.instanceColor.needsUpdate = true;
    if (headsRef.current.instanceColor) headsRef.current.instanceColor.needsUpdate = true;
  }, [playerSeeds]);

  // Dispose textures on unmount
  useEffect(() => {
    return () => {
      pitchTexture.dispose();
      scoreboard.texture.dispose();
    };
  }, [pitchTexture, scoreboard]);

  // Continuous scripted phase-play animation + live scoreboard clock (zero React setState!)
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1);
    timeRef.current += delta;
    const t = timeRef.current;

    // Update LED scoreboard clock once per second
    const wholeSec = Math.floor(t);
    if (wholeSec !== lastClockSecRef.current) {
      lastClockSecRef.current = wholeSec;
      const totalSeconds = 64 * 60 + 12 + (wholeSec % 900);
      const mins = Math.floor(totalSeconds / 60);
      const secs = totalSeconds % 60;
      const clockText = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      drawScoreboardCanvas(scoreboard.ctx, scoreboard.canvas.width, scoreboard.canvas.height, clockText);
      scoreboard.texture.needsUpdate = true;
    }

    // Play drifts naturally along the pitch
    const playZ = Math.sin(t * 0.16) * 18;
    const playX = Math.sin(t * 0.27) * 12;

    if (bodiesRef.current && headsRef.current) {
      for (let i = 0; i < PLAYER_COUNT; i++) {
        const p = playerSeeds[i];
        const driftFactor = p.role === 'forward' ? 0.85 : p.role === 'ref' ? 0.9 : 0.6;
        const x = THREE.MathUtils.clamp(
          p.baseX + playX * driftFactor + Math.sin(t * p.speed + p.phase) * 2.4,
          -31,
          31
        );
        const z = THREE.MathUtils.clamp(
          p.baseZ + playZ * driftFactor + Math.cos(t * p.speed * 0.8 + p.phase) * 2.8,
          -48,
          48
        );
        const bob = Math.abs(Math.sin(t * 4.2 + p.phase)) * 0.1;

        dummy.position.set(x, 0.9 + bob, z);
        dummy.rotation.set(0, p.team === 'RSA' ? Math.PI : 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bodiesRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(x, 1.72 + bob, z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        headsRef.current.setMatrixAt(i, dummy.matrix);
      }
      bodiesRef.current.instanceMatrix.needsUpdate = true;
      headsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (ballRef.current) {
      const passPhase = (t * 0.45) % 1;
      const bx = playX + Math.sin(t * 0.9) * 9;
      const bz = playZ + Math.cos(t * 0.45) * 4;
      const by = 1.2 + Math.sin(passPhase * Math.PI) * 2.1;
      ballRef.current.position.set(bx, by, bz);
      ballRef.current.rotation.set(t * 4, t * 2, 0);
    }
  });

  return (
    <group name="RugbyMatchStage">
      {/* Ground slab below pitch so no seams ever appear */}
      <mesh position={[0, -0.15, 0]} receiveShadow raycast={noopRaycast}>
        <boxGeometry args={[120, 0.3, 170]} />
        <meshStandardMaterial color="#3c464e" roughness={0.92} />
      </mesh>

      {/* Regulation rugby pitch surface + mowed stripes & markings */}
      <mesh
        position={[0, 0.04, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        raycast={noopRaycast}
      >
        <planeGeometry args={[PITCH_DIMS.apronX * 2, PITCH_DIMS.apronZ * 2]} />
        <meshStandardMaterial map={pitchTexture} roughness={0.86} metalness={0.02} />
      </mesh>

      {/* White H-shaped rugby goalposts at both try lines (z = +/-50) */}
      <RugbyPosts zPos={-PITCH_DIMS.playLength * 0.5} />
      <RugbyPosts zPos={PITCH_DIMS.playLength * 0.5} />

      {/* Low perimeter touchline LED advertising boards */}
      <mesh position={[-39.5, 0.65, 0]} raycast={noopRaycast}>
        <boxGeometry args={[0.4, 1.3, 130]} />
        <meshStandardMaterial color="#0b4f3a" roughness={0.55} />
      </mesh>
      <mesh position={[39.5, 0.65, 0]} raycast={noopRaycast}>
        <boxGeometry args={[0.4, 1.3, 130]} />
        <meshStandardMaterial color="#0b4f3a" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.65, -65.5]} raycast={noopRaycast}>
        <boxGeometry args={[79, 1.3, 0.4]} />
        <meshStandardMaterial color="#16202a" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.65, 65.5]} raycast={noopRaycast}>
        <boxGeometry args={[79, 1.3, 0.4]} />
        <meshStandardMaterial color="#16202a" roughness={0.55} />
      </mesh>

      {/* Two live North & South LED scoreboards tucked neatly beneath the saddle roof rim */}
      <group position={[0, 30.8, -106.5]}>
        <mesh raycast={noopRaycast}>
          <boxGeometry args={[17.2, 6.6, 0.9]} />
          <meshStandardMaterial color="#182028" roughness={0.6} metalness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.48]} raycast={noopRaycast}>
          <planeGeometry args={[16.2, 5.8]} />
          <meshBasicMaterial map={scoreboard.texture} />
        </mesh>
      </group>
      <group position={[0, 30.8, 106.5]} rotation={[0, Math.PI, 0]}>
        <mesh raycast={noopRaycast}>
          <boxGeometry args={[17.2, 6.6, 0.9]} />
          <meshStandardMaterial color="#182028" roughness={0.6} metalness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.48]} raycast={noopRaycast}>
          <planeGeometry args={[16.2, 5.8]} />
          <meshBasicMaterial map={scoreboard.texture} />
        </mesh>
      </group>

      {/* Animated Springboks vs All Blacks players (instanced = 2 draw calls) */}
      <instancedMesh
        ref={bodiesRef}
        args={[undefined, undefined, PLAYER_COUNT]}
        castShadow
        raycast={noopRaycast}
      >
        <capsuleGeometry args={[0.32, 0.82, 4, 8]} />
        <meshStandardMaterial roughness={0.65} />
      </instancedMesh>
      <instancedMesh
        ref={headsRef}
        args={[undefined, undefined, PLAYER_COUNT]}
        castShadow
        raycast={noopRaycast}
      >
        <sphereGeometry args={[0.21, 8, 8]} />
        <meshStandardMaterial roughness={0.65} />
      </instancedMesh>

      {/* Rugby ball */}
      <mesh ref={ballRef} scale={[0.16, 0.24, 0.16]} castShadow raycast={noopRaycast}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.42} />
      </mesh>
    </group>
  );
}
