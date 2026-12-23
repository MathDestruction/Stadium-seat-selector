'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getStadiumDataset, hash01 } from '@/lib/stadium-data';
import { useStadiumStore } from '@/stores/stadium-store';

const noopRaycast = () => null;

const VERTEX_SHADER = /* glsl */ `
  attribute float aSectionId;
  attribute float aPhase;

  uniform float uTime;
  uniform float uFocusedSectionId;
  uniform float uSectionFade;
  uniform float uSeatedMode;

  varying vec3 vColor;
  varying vec3 vNormalWorld;
  varying float vVisible;
  varying float vFogDepth;

  void main() {
    #ifdef USE_INSTANCING_COLOR
      vColor = instanceColor;
    #else
      vColor = vec3(0.08, 0.35, 0.24);
    #endif

    // Subtle idle crowd sway/cheering motion in GPU vertex shader
    vec3 localPos = position;
    float sway = sin(uTime * 2.1 + aPhase) * 0.055;
    float cheer = max(0.0, sin(uTime * 0.65 + aPhase * 3.1)) * 0.07;
    localPos.x += sway;
    localPos.y += cheer * step(0.4, localPos.y);

    vec4 worldPos = modelMatrix * instanceMatrix * vec4(localPos, 1.0);
    vec4 mvPos = viewMatrix * worldPos;
    vFogDepth = -mvPos.z;

    vNormalWorld = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);

    // Hide spectators inside the focused section during Stage 2 for 100% unobstructed seat picking
    float hideFocused = uSectionFade * step(abs(aSectionId - uFocusedSectionId), 0.5);
    // Hide spectators within 2.4m of the Seated POV camera lens so heads never clip view
    float distCam = distance(worldPos.xyz, cameraPosition);
    float hideNearCam = uSeatedMode * (1.0 - smoothstep(1.6, 2.5, distCam));

    vVisible = 1.0 - max(hideFocused, hideNearCam);

    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec3 vColor;
  varying vec3 vNormalWorld;
  varying float vVisible;
  varying float vFogDepth;

  void main() {
    if (vVisible < 0.5) discard;

    float ndl = max(dot(normalize(vNormalWorld), normalize(uSunDir)), 0.0);
    vec3 lit = vColor * (0.58 + 0.52 * ndl);

    float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
    vec3 finalColor = mix(lit, uFogColor, fogFactor);

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

function buildSpectatorGeometry(): THREE.BufferGeometry {
  // Simple low-poly torso + head silhouette (~12 tris) oriented upward
  const geo = new THREE.CapsuleGeometry(0.24, 0.56, 2, 5);
  geo.translate(0, 0.62, 0);
  return geo;
}

export function AmbientCrowd() {
  const dataset = useMemo(() => getStadiumDataset(), []);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const timeRef = useRef(0);

  // Crowd only occupies unavailable/sold seats — never covers available or selected seats!
  const crowdSeats = useMemo(() => dataset.seats.filter((s) => !s.available), [dataset.seats]);

  const geometry = useMemo(() => {
    const geo = buildSpectatorGeometry();
    const sectionIds = new Float32Array(crowdSeats.length);
    const phases = new Float32Array(crowdSeats.length);

    for (let i = 0; i < crowdSeats.length; i++) {
      sectionIds[i] = crowdSeats[i].sectionId;
      phases[i] = hash01(crowdSeats[i].id * 37.3) * Math.PI * 2;
    }

    geo.setAttribute('aSectionId', new THREE.InstancedBufferAttribute(sectionIds, 1));
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    return geo;
  }, [crowdSeats]);

  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uFocusedSectionId: { value: -1 },
        uSectionFade: { value: 0 },
        uSeatedMode: { value: 0 },
        uSunDir: { value: new THREE.Vector3(-0.52, 0.72, -0.46) },
        uFogColor: { value: new THREE.Color('#d4e6f5') },
        uFogNear: { value: 430 },
        uFogFar: { value: 2150 },
      },
    });
  }, []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const pitchLook = new THREE.Vector3(0, 0, 0);

    // Authentic Springboks vs All Blacks crowd jersey distribution
    const palette = [
      '#0b5d40', // Springbok deep green
      '#0b5d40',
      '#14704c',
      '#14704c',
      '#0f6b47',
      '#d8b044', // Springbok gold accent
      '#e5ebe6', // crisp white jersey/hat
      '#1f242b', // All Blacks supporter
    ];

    for (let i = 0; i < crowdSeats.length; i++) {
      const seat = crowdSeats[i];
      dummy.position.set(seat.pos[0], seat.pos[1], seat.pos[2]);
      pitchLook.set(0, seat.pos[1], 0);
      dummy.lookAt(pitchLook);
      const scaleY = 0.9 + hash01(seat.id * 11.7) * 0.24;
      dummy.scale.set(1, scaleY, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      // Pocket of All Blacks supporters concentrated near North End
      const h = hash01(seat.id * 59.1);
      if (seat.stand === 'North End' && h > 0.62) {
        color.set('#1f242b');
      } else {
        color.set(palette[Math.floor(h * palette.length)]);
      }
      mesh.setColorAt(i, color);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [crowdSeats]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1);
    timeRef.current += delta;
    const { stage, focusedSectionId } = useStadiumStore.getState();

    material.uniforms.uTime.value = timeRef.current;
    material.uniforms.uFocusedSectionId.value = focusedSectionId ?? -1;
    material.uniforms.uSectionFade.value = stage === 'section' ? 1.0 : 0.0;
    material.uniforms.uSeatedMode.value = stage === 'seated' ? 1.0 : 0.0;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, crowdSeats.length]}
      raycast={noopRaycast}
      frustumCulled={false}
    />
  );
}
