'use client';

import { Suspense, useEffect, useMemo } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { LANDING_POSE } from '@/lib/camera-math';
import { AmbientCrowd } from './AmbientCrowd';
import { CameraRig } from './CameraRig';
import { CapeTownBackdrop } from './CapeTownBackdrop';
import { RugbyMatchStage } from './RugbyMatchStage';
import { SeatingBowl } from './SeatingBowl';
import { StadiumShell } from './StadiumShell';

function CoastalSkyDome() {
  const skyMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#3b82c4') },
        uMidColor: { value: new THREE.Color('#8ec0e8') },
        uHorizonColor: { value: new THREE.Color('#dcecf8') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, max(h, 0.0)));
          col = mix(col, uTopColor, smoothstep(0.2, 0.72, max(h, 0.0)));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, []);

  useEffect(() => {
    return () => {
      skyMaterial.dispose();
    };
  }, [skyMaterial]);

  return (
    <mesh material={skyMaterial} scale={6200} raycast={() => null}>
      <sphereGeometry args={[1, 24, 16]} />
    </mesh>
  );
}

export function StadiumCanvas() {
  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.02,
        }}
        camera={{
          position: LANDING_POSE.position,
          fov: LANDING_POSE.fov,
          near: 0.4,
          far: 7500,
        }}
      >
        <color attach="background" args={['#cde2f4']} />
        <fog attach="fog" args={['#d8eaf8', 1400, 5600]} />

        {/* Crisp Southern Hemisphere Cape Town afternoon daylight */}
        <hemisphereLight args={['#c8e5ff', '#6c7f62', 0.85]} />
        <directionalLight
          position={[-240, 310, -220]}
          intensity={2.25}
          color="#fff4df"
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-260}
          shadow-camera-right={260}
          shadow-camera-top={260}
          shadow-camera-bottom={-260}
          shadow-camera-near={80}
          shadow-camera-far={900}
          shadow-bias={-0.0005}
        />
        <directionalLight position={[220, 140, 240]} intensity={0.44} color="#cfe6ff" />

        {/* Offline procedural IBL environment (no external HDRI network fetch) */}
        <Environment resolution={128} environmentIntensity={0.42}>
          <Lightformer form="ring" intensity={1.9} position={[0, 12, 0]} rotation={[Math.PI / 2, 0, 0]} scale={22} color="#b7dcff" />
          <Lightformer form="circle" intensity={2.6} position={[-14, 11, -12]} scale={6} color="#fff5dc" />
          <Lightformer form="rect" intensity={0.85} position={[0, -6, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[30, 30, 1]} color="#7a8c72" />
        </Environment>

        <CoastalSkyDome />

        <Suspense fallback={null}>
          <CapeTownBackdrop />
          <StadiumShell variant="procedural" />
          <RugbyMatchStage />
          <SeatingBowl />
          <AmbientCrowd />
          <CameraRig />
        </Suspense>
      </Canvas>
    </div>
  );
}
