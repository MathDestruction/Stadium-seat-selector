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
  varying float vLocalY;
  varying float vPhase;

  void main() {
    #ifdef USE_INSTANCING_COLOR
      vColor = instanceColor;
    #else
      vColor = vec3(0.08, 0.35, 0.24);
    #endif

    vec3 localPos = position;
    vLocalY = localPos.y;
    vPhase = aPhase;

    // Subtle idle crowd sway/cheering motion in GPU vertex shader
    float sway = sin(uTime * 2.1 + aPhase) * 0.048;
    float cheer = max(0.0, sin(uTime * 0.72 + aPhase * 3.1)) * 0.075;
    localPos.x += sway;
    localPos.y += cheer * step(0.45, localPos.y);

    vec4 worldPos = modelMatrix * instanceMatrix * vec4(localPos, 1.0);
    vec4 mvPos = viewMatrix * worldPos;
    vFogDepth = -mvPos.z;

    vNormalWorld = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);

    // Hide spectators inside the focused section during Stage 2 for 100% unobstructed seat picking
    float hideFocused = uSectionFade * step(abs(aSectionId - uFocusedSectionId), 0.5);
    // Hide spectators within 2.5m of the Seated POV camera lens so heads never clip view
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
  varying float vLocalY;
  varying float vPhase;

  void main() {
    if (vVisible < 0.5) discard;

    // Natural skin/hair/cap tones above shoulders (y > 0.84) vs supporter jersey below
    float isHead = smoothstep(0.82, 0.87, vLocalY);
    float h = fract(sin(vPhase * 43.17) * 197.3);
    vec3 skin = mix(vec3(0.42, 0.25, 0.16), vec3(0.84, 0.68, 0.55), h);
    // Occasional green/gold/white cap on head crown
    float hasCap = step(0.76, fract(sin(vPhase * 17.9) * 313.1)) * smoothstep(1.04, 1.09, vLocalY);
    vec3 headColor = mix(skin, vColor, hasCap);
    vec3 baseColor = mix(vColor, headColor, isHead);

    float ndl = max(dot(normalize(vNormalWorld), normalize(uSunDir)), 0.0);
    float hemi = 0.5 + 0.5 * normalize(vNormalWorld).y;
    vec3 lit = baseColor * (0.46 + 0.22 * hemi + 0.48 * ndl);

    float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
    vec3 finalColor = mix(lit, uFogColor, fogFactor);

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

/**
 * Merges a broad low-poly shoulders/torso box with a distinct head sphere into 1 single BufferGeometry
 * so all ~15,000 spectators remain 1 draw call while reading clearly as people instead of pills.
 */
function buildSpectatorGeometry(): THREE.BufferGeometry {
  const torso = new THREE.BoxGeometry(0.46, 0.56, 0.26);
  torso.translate(0, 0.54, 0);
  const head = new THREE.SphereGeometry(0.145, 6, 5);
  head.translate(0, 0.99, 0.02);

  const tNonIdx = torso.toNonIndexed();
  const hNonIdx = head.toNonIndexed();
  const tPos = tNonIdx.attributes.position.array as Float32Array;
  const hPos = hNonIdx.attributes.position.array as Float32Array;
  const tNorm = tNonIdx.attributes.normal.array as Float32Array;
  const hNorm = hNonIdx.attributes.normal.array as Float32Array;

  const positions = new Float32Array(tPos.length + hPos.length);
  positions.set(tPos, 0);
  positions.set(hPos, tPos.length);

  const normals = new Float32Array(tNorm.length + hNorm.length);
  normals.set(tNorm, 0);
  normals.set(hNorm, tNorm.length);

  torso.dispose();
  head.dispose();
  tNonIdx.dispose();
  hNonIdx.dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

export function AmbientCrowd() {
  const dataset = useMemo(() => getStadiumDataset(), []);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const timeRef = useRef(0);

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
        uSunDir: { value: new THREE.Vector3(-0.48, 0.72, -0.5) },
        uFogColor: { value: new THREE.Color('#d8eaf8') },
        uFogNear: { value: 1400 },
        uFogFar: { value: 5600 },
      },
    });
  }, []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const pitchLook = new THREE.Vector3(0, 0, 0);

    const palette = [
      '#0b5d40',
      '#0b5d40',
      '#14704c',
      '#14704c',
      '#0f6b47',
      '#d8b044',
      '#e7ece8',
      '#1f242b',
    ];

    for (let i = 0; i < crowdSeats.length; i++) {
      const seat = crowdSeats[i];
      dummy.position.set(seat.pos[0], seat.pos[1], seat.pos[2]);
      pitchLook.set(0, seat.pos[1], 0);
      dummy.lookAt(pitchLook);
      const scaleY = 0.88 + hash01(seat.id * 11.7) * 0.22;
      const scaleX = 0.92 + hash01(seat.id * 23.3) * 0.16;
      dummy.scale.set(scaleX, scaleY, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      const h = hash01(seat.id * 59.1);
      if (seat.stand === 'North End' && h > 0.6) {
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
