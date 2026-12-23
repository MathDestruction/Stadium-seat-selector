'use client';

import { Suspense, useMemo } from 'react';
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
        uTopColor: { value: new THREE.Color('#5f9bd1') },
        uMidColor: { value: new THREE.Color('#a7cde9') },
        uHorizonColor: { value: new THREE.Color('#e1edf7') },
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
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.25, max(h, 0.0)));
          col = mix(col, uTopColor, smoothstep(0.22, 0.78, max(h, 0.0)));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, []);

  return (
    <mesh material={skyMaterial} scale={2800} raycast={() => null}>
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
          toneMappingExposure: 1.04,
        }}
        camera={{
          position: LANDING_POSE.position,
          fov: LANDING_POSE.fov,
          near: 0.4,
          far: 3800,
        }}
      >
        <color attach="background" args={['#cfe3f5']} />
        <fog attach="fog" args={['#d4e6f5', 430, 2150]} />

        {/* Crisp Southern Hemisphere Cape Town afternoon daylight */}
        <hemisphereLight args={['#c8e5ff', '#7d9174', 0.92]} />
        <directionalLight
          position={[-190, 250, -170]}
          intensity={2.1}
          color="#fff7e6"
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-220}
          shadow-camera-right={220}
          shadow-camera-top={220}
          shadow-camera-bottom={-220}
          shadow-camera-near={60}
          shadow-camera-far={720}
          shadow-bias={-0.0005}
        />
        <directionalLight position={[180, 120, 190]} intensity={0.48} color="#dbeeff" />

        {/* Offline procedural IBL environment (no external HDRI network fetch) */}
        <Environment resolution={128} environmentIntensity={0.38}>
          <Lightformer form="ring" intensity={1.8} position={[0, 12, 0]} rotation={[Math.PI / 2, 0, 0]} scale={22} color="#b7dcff" />
          <Lightformer form="circle" intensity={2.4} position={[-12, 10, -10]} scale={6} color="#fff5dc" />
          <Lightformer form="rect" intensity={0.8} position={[0, -6, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[30, 30, 1]} color="#889882" />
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
