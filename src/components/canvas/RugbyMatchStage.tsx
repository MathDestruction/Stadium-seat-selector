'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  createRugbyPitchTexture,
  createScoreboardTexture,
  createTouchlineHoardingTexture,
  drawScoreboardCanvas,
} from '@/lib/procedural-textures';
import { createPitchFixtures, createRugbyFigures } from '@/lib/rugby-geometry';
import { createRugbyFrame, sampleRugbyPhase } from '@/lib/rugby-match';
import { PITCH_DIMS } from '@/lib/stadium-data';
import { useReducedMotion } from '@/lib/use-reduced-motion';
import { useStadiumStore } from '@/stores/stadium-store';

const noopRaycast = () => null;
const turfHeight = 0.04;

export function RugbyMatchStage() {
  const reducedMotion = useReducedMotion();
  const time = useRef(0);
  const frame = useMemo(createRugbyFrame, []);
  const figures = useMemo(() => createRugbyFigures(frame), [frame]);
  const fixtures = useMemo(createPitchFixtures, []);
  const pitch = useMemo(createRugbyPitchTexture, []);
  const hoardings = useMemo(createTouchlineHoardingTexture, []);
  const scoreboard = useMemo(() => createScoreboardTexture(), []);

  useEffect(() => () => {
    figures.dispose();
    for (const geometry of Object.values(fixtures)) geometry.dispose();
    pitch.dispose();
    hoardings.dispose();
    scoreboard.texture.dispose();
  }, [figures, fixtures, hoardings, pitch, scoreboard]);

  useFrame((_, rawDelta) => {
    // The tactical overview needs a still, coherent formation. Reserve the
    // per-joint work and the clock texture updates for the view from a seat.
    if (reducedMotion || useStadiumStore.getState().stage !== 'seated') return;
    const previous = Math.floor(time.current);
    time.current += Math.min(rawDelta, 0.1);
    sampleRugbyPhase(frame, time.current);
    figures.update();

    const second = Math.floor(time.current);
    if (second !== previous) {
      const total = 64 * 60 + 12 + second % 900;
      const display = Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
      drawScoreboardCanvas(scoreboard.ctx, scoreboard.canvas.width, scoreboard.canvas.height, display);
      scoreboard.texture.needsUpdate = true;
    }
  });

  return (
    <group name="RugbyMatchStage">
      <mesh position={[0, -0.15, 0]} receiveShadow raycast={noopRaycast}>
        <boxGeometry args={[120, 0.3, 170]} />
        <meshStandardMaterial color="#374149" roughness={0.92} />
      </mesh>
      <mesh position={[0, turfHeight, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={noopRaycast}>
        <planeGeometry args={[PITCH_DIMS.apronX * 2, PITCH_DIMS.apronZ * 2]} />
        <meshStandardMaterial map={pitch} roughness={0.91} />
      </mesh>
      <mesh geometry={fixtures.frame} castShadow receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial vertexColors roughness={0.63} />
      </mesh>
      <mesh geometry={fixtures.boards} raycast={noopRaycast}>
        <meshBasicMaterial map={hoardings} toneMapped={false} />
      </mesh>
      <mesh geometry={fixtures.screens} raycast={noopRaycast}>
        <meshBasicMaterial map={scoreboard.texture} toneMapped={false} />
      </mesh>
      <group position={[0, turfHeight, 0]}>
        {figures.bodies.map((batch) => <primitive key={batch.uuid} object={batch} />)}
        <primitive object={figures.contacts} />
      </group>
    </group>
  );
}
