'use client';

import { memo, Suspense, useEffect, useMemo } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useReducedMotion } from '@/lib/use-reduced-motion';
import { useStadiumStore } from '@/stores/stadium-store';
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
        uTopColor: { value: new THREE.Color('#2479b2') },
        uMidColor: { value: new THREE.Color('#50a7db') },
        uHorizonColor: { value: new THREE.Color('#c3dae7') },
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
        float hash(vec2 p) {
          vec3 p3 = fract(p.xyx * vec3(.1031, .1030, .0973));
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }
        float noiseAt(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
                     mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
        }
        void main() {
          vec3 d = normalize(vWorldPos - cameraPosition);
          float h = max(0., d.y);
          vec3 col = mix(uHorizonColor, uMidColor, 1. - exp(-h * 16.));
          col = mix(col, uTopColor, smoothstep(.08, .48, h));
          // Thin, wind-stretched high clouds share a horizon with the sea fog.
          vec2 uv = (d.xz / (h + .14)) * vec2(1.38, 1.5);
          float wisps = .55 * noiseAt(uv) + .29 * noiseAt(uv * 2.6) + .16 * noiseAt(uv * 6.);
          float clouds = smoothstep(.54, .85, wisps) * smoothstep(.0, .048, h);
          col = mix(col, vec3(1., .987, .95), clouds * .29);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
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
    <mesh renderOrder={1000} material={skyMaterial} scale={6200} raycast={() => null}>
      <sphereGeometry args={[1, 24, 16]} />
    </mesh>
  );
}

// With reduced motion the scene can sleep between user actions. Most of the
// mesh edits are imperative, so they need a redraw even if React props match.
function InvalidateOnChange() {
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => useStadiumStore.subscribe((s, previous) => {
    if (s.stage !== previous.stage || s.hideRoof !== previous.hideRoof ||
        s.selectedSeatIds !== previous.selectedSeatIds || s.filters !== previous.filters ||
        s.hoverTarget?.sectionId !== previous.hoverTarget?.sectionId ||
        s.hoverTarget?.seatId !== previous.hoverTarget?.seatId) {
      invalidate();
    }
  }), [invalidate]);
  return null;
}

// Mount inside the scene's Suspense boundary. Let the renderer submit its first
// frame before dissolving the server-rendered poster, including in demand mode.
function FirstPaint({ onReady }: { onReady: () => void }) {
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    invalidate();
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(onReady);
    });
    return () => cancelAnimationFrame(frame);
  }, [invalidate, onReady]);
  return null;
}

export const StadiumCanvas = memo(function StadiumCanvas({ onReady }: { onReady: () => void }) {
  const reducedMotion = useReducedMotion();
  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows
        frameloop={reducedMotion ? 'demand' : 'always'}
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
        <fog attach="fog" args={['#c3dae7', 260, 2400]} />

        {/* Crisp Southern Hemisphere Cape Town afternoon daylight */}
        <hemisphereLight args={['#c5e3ff', '#a69f85', 1.05]} />
        <directionalLight
          position={[-240, 310, -220]}
          intensity={2.55}
          color="#fff1d9"
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-260}
          shadow-camera-right={260}
          shadow-camera-top={260}
          shadow-camera-bottom={-260}
          shadow-camera-near={80}
          shadow-camera-far={900}
          shadow-bias={-0.00018}
          shadow-normalBias={0.095}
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
          <FirstPaint onReady={onReady} />
          {reducedMotion && <InvalidateOnChange />}
        </Suspense>
      </Canvas>
    </div>
  );
});
