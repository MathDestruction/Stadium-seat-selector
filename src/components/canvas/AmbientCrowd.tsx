'use client';

import { useEffect, useLayoutEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { buildSpectatorGeometry, getSpectatorLayout, MAX_DETAIL } from '@/lib/spectators';
import { getStadiumDataset, hash01 } from '@/lib/stadium-data';
import { useReducedMotion } from '@/lib/use-reduced-motion';
import { useStadiumStore } from '@/stores/stadium-store';
import type { SeatMeta } from '@/types/stadium';

const VERTEX_SHADER = /* glsl */ `
  attribute float aPart;
  attribute vec4 aLook;
  uniform float uTime;
  uniform float uSeated;
  uniform float uMuted;
  varying vec3 vColor;

  void main() {
    // Cull whole figures by head position as the camera flies between seats.
    vec3 head = instanceMatrix[3].xyz + vec3(0., 1., 0.);
    if (uSeated > 0.5 && distance(head, cameraPosition) < 1.6) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }
    vec3 pos = position;
    float phase = aLook.x;
    float style = aLook.z;
    bool cap = style > 0.71;
    bool scarf = phase > 4.6;
    #ifdef USE_INSTANCING_COLOR
      vec3 shirt = instanceColor;
    #else
      vec3 shirt = vec3(0.02, 0.12, 0.07);
    #endif
    vec3 skin = mix(vec3(.119, .05, .024), vec3(.788, .45, .276), aLook.y);
    vec3 hair = mix(vec3(.011, .009, .008), vec3(.12, .07, .046), style);
    vec3 trim = phase > 5.8 ? vec3(.88, .91, .84) : vec3(.94, .53, .05);
    vec3 hat = style > .914 ? trim : shirt;
    vec3 base = shirt;

    if (aPart == 1.) {
      float hairline = pos.z > 0.08 ? 1.0 : .883 + style * .07;
      base = pos.y > hairline ? hair : skin;
      if (cap && pos.y > 1.) base = hat;
      if (style < .22 && pos.z < .08) {
        pos.y -= .102;
        pos.z -= .046;
      }
      pos.x += aLook.w * .3;
    } else if (aPart == 2.) {
      if (pos.y < .51) base = skin;
      // Some lean on their knees, others lift an arm or bring hands together.
      if (phase < 1.0 && (pos.x > 0. || phase < .34)) {
        float angle = 1.38 + .22 * sin(2.3 * uTime + phase * 7.);
        vec2 pivot = vec2(.733, .067);
        pos.yz = pivot + mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * (pos.yz - pivot);
        pos.x *= .88;
      }
    } else if (aPart == 3.) {
      base = vec3(.046, .071, .099);
    } else if (aPart == 4.) {
      if (!cap) pos = vec3(0., 1., .08);
      pos.x += aLook.w * .3;
      base = hat;
    } else if (aPart == 5.) {
      if (!scarf) pos = vec3(0., .77, .06);
      base = pos.y < .785 ? shirt : trim;
    } else if (scarf && pos.y > .8) {
      base = trim;
    }

    float aboveSeat = max(pos.y - .32, 0.);
    pos.x += aboveSeat * .035 * sin(uTime * 1.73 + phase);
    pos.z += aboveSeat * (aLook.w + .048 + .021 * cos(uTime * 1.41 + phase));
    pos.y += aboveSeat * .038 * max(0., sin(uTime * 1.13 + phase * 4.));

    vec3 n = normalize(mat3(instanceMatrix) * normal);
    float light = .65 + .13 * n.y + .52 * max(0., dot(n, vec3(-.535, .689, -.49)));
    vec3 lit = base * light * smoothstep(-.42, .72, pos.y);
    vColor = mix(lit, vec3(.266, .329, .356), .86 * uMuted);
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  void main() {
    gl_FragColor = vec4(vColor, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const SHIRTS = [
  '#0b543c', '#0e7352', '#145640', '#095a46', '#277856',
  '#1f3435', '#e1a930', '#b58135', '#cfd8d0', '#252b32',
].map((color) => new THREE.Color(color));

function createBatch(material: THREE.ShaderMaterial, detailed: boolean) {
  const capacity = detailed ? MAX_DETAIL : getStadiumDataset().seats.length;
  const geometry = buildSpectatorGeometry(detailed);
  const looks = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  geometry.setAttribute('aLook', looks);
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  const body = new THREE.Object3D();

  function place(seats: SeatMeta[]) {
    mesh.visible = seats.length > 0;
    mesh.count = seats.length;
    if (!mesh.visible) return;

    for (let i = 0; i < seats.length; i++) {
      const seat = seats[i];
      const { id, sectionId, row, seatNumber, stand, pos } = seat;
      const turn = (hash01(id * 13.9) - 0.5) * 0.48;
      body.position.set(...pos);
      body.rotation.set(0, Math.atan2(-pos[0], -pos[2]) + turn, 0);
      body.scale.set(0.91 + hash01(id * 23.3) * 0.21, 0.88 + hash01(id * 11.7) * 0.22, 1);
      body.updateMatrix();
      mesh.setMatrixAt(i, body.matrix);

      // Small groups share a colour, with a larger away following in the north.
      const group = hash01(sectionId * 149 + row * 17 + Math.floor(seatNumber / 4));
      const pick = hash01(id * 59.1);
      const shade = stand === 'North End' && group < 0.42 ? 0.98 : pick < 0.27 ? group : hash01(id * 7.87);
      mesh.setColorAt(i, SHIRTS[Math.floor(shade * SHIRTS.length)]);
      looks.setXYZW(i, hash01(id * 37.3) * Math.PI * 2, hash01(id * 6.43), hash01(id * 31.2), turn * 0.42);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    looks.needsUpdate = true;
  }

  return { mesh, place };
}

export function AmbientCrowd() {
  const stage = useStadiumStore((state) => state.stage);
  const focused = useStadiumStore((state) => state.focusedSectionId);
  const eye = useStadiumStore((state) => state.stage === 'seated' ? state.activePovSeatId : null);
  const reducedMotion = useReducedMotion();
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms: { uTime: { value: 0 }, uSeated: { value: 0 }, uMuted: { value: 0 } },
  }), []);
  const far = useMemo(() => createBatch(material, false), [material]);
  const near = useMemo(() => createBatch(material, true), [material]);

  useLayoutEffect(() => {
    const layout = getSpectatorLayout(stage, focused, eye);
    far.place(layout.far);
    near.place(layout.near);
    material.uniforms.uSeated.value = stage === 'seated' ? 1 : 0;
    material.uniforms.uMuted.value = stage === 'section' ? 1 : 0;
  }, [stage, focused, eye, far, near, material]);

  useEffect(() => () => {
    for (const { mesh } of [far, near]) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    material.dispose();
  }, [far, near, material]);

  useFrame((_, delta) => {
    if (!reducedMotion && stage === 'seated') material.uniforms.uTime.value += Math.min(delta, 0.1);
  });

  return (
    <group name="AmbientCrowd">
      <primitive object={far.mesh} />
      <primitive object={near.mesh} />
    </group>
  );
}
