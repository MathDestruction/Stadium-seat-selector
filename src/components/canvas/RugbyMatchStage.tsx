'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createRugbyPitchTexture,
  createScoreboardTexture,
  createTouchlineHoardingTexture,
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
  for (let i = 0; i < 8; i++) {
    seeds.push({
      team: 'RSA',
      baseX: -12 + i * 3.4,
      baseZ: 2.2 + (i % 3) * 3.2,
      speed: 0.72 + (i % 4) * 0.12,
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
  for (let i = 0; i < 8; i++) {
    seeds.push({
      team: 'NZL',
      baseX: -11 + i * 3.3,
      baseZ: -3.8 - (i % 3) * 3.2,
      speed: 0.74 + (i % 4) * 0.11,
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
  seeds.push({ team: 'REF', baseX: 3, baseZ: 1, speed: 0.8, phase: 0.5, role: 'ref' });
  return seeds;
}

function RugbyPosts({ zPos }: { zPos: number }) {
  return (
    <group position={[0, 0, zPos]}>
      <mesh position={[-2.8, 7.0, 0]} castShadow raycast={noopRaycast}>
        <cylinderGeometry args={[0.11, 0.14, 14, 8]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.32} metalness={0.18} />
      </mesh>
      <mesh position={[2.8, 7.0, 0]} castShadow raycast={noopRaycast}>
        <cylinderGeometry args={[0.11, 0.14, 14, 8]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.32} metalness={0.18} />
      </mesh>
      <mesh position={[0, 3.0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow raycast={noopRaycast}>
        <cylinderGeometry args={[0.1, 0.1, 5.6, 8]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.32} metalness={0.18} />
      </mesh>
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

function TeamDugout({ zCenter, accent }: { zCenter: number; accent: string }) {
  return (
    <group position={[-42.2, 0, zCenter]}>
      <mesh position={[0, 0.9, 0]} castShadow raycast={noopRaycast}>
        <boxGeometry args={[2.2, 1.8, 9.5]} />
        <meshStandardMaterial color="#202a34" roughness={0.45} metalness={0.35} />
      </mesh>
      <mesh position={[0.1, 2.15, 0]} raycast={noopRaycast}>
        <boxGeometry args={[2.7, 0.22, 10.2]} />
        <meshStandardMaterial color="#dce4ec" roughness={0.35} metalness={0.3} />
      </mesh>
      <mesh position={[1.1, 0.45, 0]} raycast={noopRaycast}>
        <boxGeometry args={[0.16, 0.9, 9.5]} />
        <meshStandardMaterial color={accent} roughness={0.6} />
      </mesh>
    </group>
  );
}

export function RugbyMatchStage() {
  const torsosRef = useRef<THREE.InstancedMesh>(null);
  const shortsRef = useRef<THREE.InstancedMesh>(null);
  const legsRef = useRef<THREE.InstancedMesh>(null);
  const headsRef = useRef<THREE.InstancedMesh>(null);
  const ballRef = useRef<THREE.Mesh>(null);

  const timeRef = useRef(0);
  const lastClockSecRef = useRef(-1);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const playerSeeds = useMemo(() => createPlayerSeeds(), []);

  const pitchTexture = useMemo(() => createRugbyPitchTexture(), []);
  const hoardingTexture = useMemo(() => createTouchlineHoardingTexture(), []);
  const scoreboard = useMemo(() => createScoreboardTexture('64:12'), []);

  useEffect(() => {
    if (!torsosRef.current || !shortsRef.current || !legsRef.current || !headsRef.current) return;
    const jerseyCol = new THREE.Color();
    const shortCol = new THREE.Color();
    const sockCol = new THREE.Color();
    const headCol = new THREE.Color();
    const skinPalette = ['#d8b190', '#8d5b3b', '#b8835c', '#e2c2a3', '#6e432a'];

    playerSeeds.forEach((p, idx) => {
      if (p.team === 'RSA') {
        jerseyCol.set('#0b5d40');
        shortCol.set('#f1f5f9');
        sockCol.set('#0b5d40');
      } else if (p.team === 'NZL') {
        jerseyCol.set('#181d24');
        shortCol.set('#14181e');
        sockCol.set('#1c222a');
      } else {
        jerseyCol.set('#38bdf8');
        shortCol.set('#1e293b');
        sockCol.set('#0f172a');
      }
      torsosRef.current!.setColorAt(idx, jerseyCol);
      shortsRef.current!.setColorAt(idx, shortCol);
      headCol.set(skinPalette[idx % skinPalette.length]);
      headsRef.current!.setColorAt(idx, headCol);

      legsRef.current!.setColorAt(idx * 2, sockCol);
      legsRef.current!.setColorAt(idx * 2 + 1, sockCol);
    });

    if (torsosRef.current.instanceColor) torsosRef.current.instanceColor.needsUpdate = true;
    if (shortsRef.current.instanceColor) shortsRef.current.instanceColor.needsUpdate = true;
    if (legsRef.current.instanceColor) legsRef.current.instanceColor.needsUpdate = true;
    if (headsRef.current.instanceColor) headsRef.current.instanceColor.needsUpdate = true;
  }, [playerSeeds]);

  useEffect(() => {
    return () => {
      pitchTexture.dispose();
      hoardingTexture.dispose();
      scoreboard.texture.dispose();
    };
  }, [hoardingTexture, pitchTexture, scoreboard]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1);
    timeRef.current += delta;
    const t = timeRef.current;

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

    const playZ = Math.sin(t * 0.16) * 18;
    const playX = Math.sin(t * 0.27) * 12;

    if (torsosRef.current && shortsRef.current && legsRef.current && headsRef.current) {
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
        const stride = Math.sin(t * 5.2 + p.phase);
        const bob = Math.abs(stride) * 0.08;
        const facing = p.team === 'RSA' ? Math.PI : 0;

        // Jersey torso
        dummy.position.set(x, 1.24 + bob, z);
        dummy.rotation.set(0.08, facing, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        torsosRef.current.setMatrixAt(i, dummy.matrix);

        // Shorts
        dummy.position.set(x, 0.84 + bob, z);
        dummy.rotation.set(0, facing, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        shortsRef.current.setMatrixAt(i, dummy.matrix);

        // Head
        dummy.position.set(x, 1.72 + bob, z);
        dummy.rotation.set(0, facing, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        headsRef.current.setMatrixAt(i, dummy.matrix);

        // Left & right legs with alternating stride swing
        const cosF = Math.cos(facing);
        const sinF = Math.sin(facing);
        for (const legSide of [-1, 1]) {
          const offsetX = legSide * 0.14 * cosF;
          const offsetZ = -legSide * 0.14 * sinF;
          const swing = legSide * stride * 0.42;
          dummy.position.set(x + offsetX, 0.42 + Math.max(0, -swing * 0.08), z + offsetZ);
          dummy.rotation.set(swing, facing, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          legsRef.current.setMatrixAt(i * 2 + (legSide < 0 ? 0 : 1), dummy.matrix);
        }
      }
      torsosRef.current.instanceMatrix.needsUpdate = true;
      shortsRef.current.instanceMatrix.needsUpdate = true;
      legsRef.current.instanceMatrix.needsUpdate = true;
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

  const mergedProps = useMemo(() => {
    // Merge 4 corner flag poles into 1 draw call
    const flagPos: number[] = [];
    const flagNorm: number[] = [];
    const flagIdx: number[] = [];
    const corners: Array<[number, number]> = [
      [-34, -50],
      [34, -50],
      [-34, 50],
      [34, 50],
    ];
    for (const [cx, cz] of corners) {
      const g = new THREE.CylinderGeometry(0.045, 0.045, 1.5, 6);
      g.translate(cx, 0.75, cz);
      const non = g.index ? g.toNonIndexed() : g;
      const p = non.attributes.position.array as Float32Array;
      const n = non.attributes.normal.array as Float32Array;
      const base = flagPos.length / 3;
      for (let i = 0; i < p.length; i++) flagPos.push(p[i]);
      for (let i = 0; i < n.length; i++) flagNorm.push(n[i]);
      for (let i = 0; i < p.length / 3; i++) flagIdx.push(base + i);
      g.dispose();
      if (non !== g) non.dispose();
    }
    const cornerFlagsGeo = new THREE.BufferGeometry();
    cornerFlagsGeo.setAttribute('position', new THREE.Float32BufferAttribute(flagPos, 3));
    cornerFlagsGeo.setAttribute('normal', new THREE.Float32BufferAttribute(flagNorm, 3));
    cornerFlagsGeo.setIndex(flagIdx);

    // Merge 4 perimeter hoarding backing boxes into 1 draw call
    const backPos: number[] = [];
    const backNorm: number[] = [];
    const backIdx: number[] = [];
    const backs: Array<[number, number, number, number, number, number]> = [
      [-39.6, 0.65, 0, 0.36, 1.3, 130.6],
      [39.6, 0.65, 0, 0.36, 1.3, 130.6],
      [0, 0.65, -65.6, 79.4, 1.3, 0.36],
      [0, 0.65, 65.6, 79.4, 1.3, 0.36],
    ];
    for (const [bx, by, bz, sx, sy, sz] of backs) {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      g.translate(bx, by, bz);
      const non = g.index ? g.toNonIndexed() : g;
      const p = non.attributes.position.array as Float32Array;
      const n = non.attributes.normal.array as Float32Array;
      const base = backPos.length / 3;
      for (let i = 0; i < p.length; i++) backPos.push(p[i]);
      for (let i = 0; i < n.length; i++) backNorm.push(n[i]);
      for (let i = 0; i < p.length / 3; i++) backIdx.push(base + i);
      g.dispose();
      if (non !== g) non.dispose();
    }
    const hoardingBackGeo = new THREE.BufferGeometry();
    hoardingBackGeo.setAttribute('position', new THREE.Float32BufferAttribute(backPos, 3));
    hoardingBackGeo.setAttribute('normal', new THREE.Float32BufferAttribute(backNorm, 3));
    hoardingBackGeo.setIndex(backIdx);

    return { cornerFlagsGeo, hoardingBackGeo };
  }, []);

  useEffect(() => {
    return () => {
      mergedProps.cornerFlagsGeo.dispose();
      mergedProps.hoardingBackGeo.dispose();
    };
  }, [mergedProps]);

  return (
    <group name="RugbyMatchStage">
      <mesh position={[0, -0.15, 0]} receiveShadow raycast={noopRaycast}>
        <boxGeometry args={[120, 0.3, 170]} />
        <meshStandardMaterial color="#374149" roughness={0.92} />
      </mesh>

      <mesh
        position={[0, 0.04, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        raycast={noopRaycast}
      >
        <planeGeometry args={[PITCH_DIMS.apronX * 2, PITCH_DIMS.apronZ * 2]} />
        <meshStandardMaterial map={pitchTexture} roughness={0.86} metalness={0.02} />
      </mesh>

      <RugbyPosts zPos={-PITCH_DIMS.playLength * 0.5} />
      <RugbyPosts zPos={PITCH_DIMS.playLength * 0.5} />

      {/* 4 touchline corner flags merged into 1 draw call */}
      <mesh geometry={mergedProps.cornerFlagsGeo} raycast={noopRaycast}>
        <meshStandardMaterial color="#f59e0b" roughness={0.5} />
      </mesh>

      {/* West touchline covered team technical bench dugouts */}
      <TeamDugout zCenter={-14} accent="#181d24" />
      <TeamDugout zCenter={14} accent="#0b5d40" />

      {/* Solid charcoal hoarding backing boxes merged into 1 draw call + 4 FrontSide pitch-facing LED strips */}
      <mesh geometry={mergedProps.hoardingBackGeo} raycast={noopRaycast}>
        <meshStandardMaterial color="#151d26" roughness={0.65} />
      </mesh>
      <mesh position={[-39.39, 0.65, 0]} rotation={[0, Math.PI / 2, 0]} raycast={noopRaycast}>
        <planeGeometry args={[130, 1.24]} />
        <meshStandardMaterial map={hoardingTexture} roughness={0.48} />
      </mesh>
      <mesh position={[39.39, 0.65, 0]} rotation={[0, -Math.PI / 2, 0]} raycast={noopRaycast}>
        <planeGeometry args={[130, 1.24]} />
        <meshStandardMaterial map={hoardingTexture} roughness={0.48} />
      </mesh>
      <mesh position={[0, 0.65, -65.39]} raycast={noopRaycast}>
        <planeGeometry args={[79, 1.24]} />
        <meshStandardMaterial map={hoardingTexture} roughness={0.48} />
      </mesh>
      <mesh position={[0, 0.65, 65.39]} rotation={[0, Math.PI, 0]} raycast={noopRaycast}>
        <planeGeometry args={[79, 1.24]} />
        <meshStandardMaterial map={hoardingTexture} roughness={0.48} />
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

      {/* 4-part articulated animated athletes (4 instanced draw calls) */}
      <instancedMesh ref={torsosRef} args={[undefined, undefined, PLAYER_COUNT]} castShadow raycast={noopRaycast}>
        <boxGeometry args={[0.56, 0.62, 0.3]} />
        <meshStandardMaterial roughness={0.62} />
      </instancedMesh>
      <instancedMesh ref={shortsRef} args={[undefined, undefined, PLAYER_COUNT]} castShadow raycast={noopRaycast}>
        <boxGeometry args={[0.46, 0.28, 0.28]} />
        <meshStandardMaterial roughness={0.65} />
      </instancedMesh>
      <instancedMesh ref={legsRef} args={[undefined, undefined, PLAYER_COUNT * 2]} castShadow raycast={noopRaycast}>
        <cylinderGeometry args={[0.08, 0.065, 0.72, 6]} />
        <meshStandardMaterial roughness={0.65} />
      </instancedMesh>
      <instancedMesh ref={headsRef} args={[undefined, undefined, PLAYER_COUNT]} castShadow raycast={noopRaycast}>
        <sphereGeometry args={[0.175, 8, 8]} />
        <meshStandardMaterial roughness={0.6} />
      </instancedMesh>

      <mesh ref={ballRef} scale={[0.16, 0.24, 0.16]} castShadow raycast={noopRaycast}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.42} />
      </mesh>
    </group>
  );
}
