'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createBuildingFacadeTexture,
  createGreenPointGroundTexture,
} from '@/lib/procedural-textures';
import {
  buildAtlanticGeometry,
  buildCapeMountainRangeGeometry,
  buildPrecinctGroundGeometry,
  hillsideHeightAtZ,
} from '@/lib/cape-terrain';
import { buildArchitecturalBoxGeometry, buildOrganicTreeCanopyGeometry, buildPalmGeometry } from '@/lib/green-point-geometry';
import { createGreenPointLayout } from '@/lib/green-point';
import { hash01 } from '@/lib/stadium-data';
import { useReducedMotion } from '@/lib/use-reduced-motion';

const noopRaycast = () => null;

// Both shaders receive Three's scene fog in the same output space as streets
// and buildings. The thinner air above the city keeps the high ridge visible.
const COASTAL_FRAGMENT = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  varying vec3 vWorldPos;
  varying float vFogDepth;

  float hash2(vec2 p) {
    vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
      mix(hash2(i + vec2(0.0, 1.0)), hash2(i + 1.0), f.x),
      f.y
    );
  }
`;

const OCEAN_VERTEX_SHADER = /* glsl */ `
  attribute float shoreZ;
  varying float vOffshore;
  varying vec3 vWorldPos;
  varying float vFogDepth;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vOffshore = shoreZ - wp.z;
    vec4 viewPos = viewMatrix * wp;
    vFogDepth = -viewPos.z;
    gl_Position = projectionMatrix * viewPos;
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  ${COASTAL_FRAGMENT}
  uniform float uTime;
  varying float vOffshore;

  void main() {
    vec2 p = vWorldPos.xz;
    float haze = smoothstep(fogNear, fogFar, vFogDepth);
    float swell = vnoise(p * vec2(0.036, 0.078) + vec2(0.0, uTime * 0.15));
    float chop = vnoise(p * vec2(0.27, 0.69) - vec2(uTime * 0.27, swell));
    float ripples = (swell * 0.42 + chop * 0.58 - 0.5) * (1.0 - haze);
    vec3 N = normalize(vec3((swell - 0.5) * 0.12, 1.0, ripples * 0.26));
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.8);
    float sparkle = pow(max(dot(N, normalize(uSunDir + V)), 0.0), 110.0);

    float shoal = 1.0 - smoothstep(5.0, 210.0, abs(vOffshore) + 36.0 * swell);
    vec3 sea = mix(vec3(0.014, 0.115, 0.223), vec3(0.033, 0.312, 0.335), shoal);
    sea = mix(sea, vec3(0.37, 0.62, 0.78), fresnel * 0.44);
    sea += vec3(0.063, 0.084, 0.092) * ripples + vec3(0.86, 0.82, 0.76) * sparkle;

    // Broken surf on the exposed Atlantic side. The sheltered marina stays calm.
    float wash = abs(vOffshore - 3.0 - swell * 7.0);
    float foam = (1.0 - smoothstep(0.0, 8.0, wash)) * smoothstep(0.08, 0.85, chop);
    sea = mix(sea, vec3(0.76, 0.87, 0.87), foam * (1.0 - smoothstep(85.0, 190.0, p.x)));
    gl_FragColor = vec4(sea, 1.0);
    #include <colorspace_fragment>
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze);
  }
`;

const MOUNTAIN_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vSmoothNormal;
  varying float vFogDepth;

  void main() {
    vSmoothNormal = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vec4 viewPos = viewMatrix * wp;
    vFogDepth = -viewPos.z;
    gl_Position = projectionMatrix * viewPos;
  }
`;

const MOUNTAIN_FRAGMENT_SHADER = /* glsl */ `
  ${COASTAL_FRAGMENT}
  varying vec3 vSmoothNormal;

  void main() {
    vec3 p = vWorldPos;
    vec3 facet = normalize(cross(dFdx(p), dFdy(p)));
    vec3 N = normalize(mix(vSmoothNormal, facet, 0.24));
    float stone = 1.0 - smoothstep(0.54, 0.92, N.y);
    float scrub = vnoise(p.xz * 0.019) * 0.65 + vnoise(p.xz * 0.092) * 0.35;
    vec2 face = vec2(p.x + p.z * 0.19 + 33.0 * scrub, p.y + 18.0 * scrub);
    float joint = vnoise(face * vec2(0.063, 0.031));
    float strata = vnoise(face * vec2(0.028, 0.18));
    float ledge = smoothstep(0.18, 0.91, joint * 0.55 + strata * 0.22 + scrub * 0.23);
    vec3 fynbos = mix(vec3(0.056, 0.096, 0.075), vec3(0.18, 0.195, 0.104), scrub);
    vec3 rock = mix(vec3(0.091, 0.104, 0.126), vec3(0.245, 0.204, 0.158), ledge);
    vec3 base = mix(fynbos, rock, max(stone, smoothstep(127.0, 184.0, p.y) * 0.88));
    float sun = max(0.0, dot(N, uSunDir));
    vec3 lit = base * (vec3(0.43, 0.53, 0.65) + vec3(0.88, 0.79, 0.66) * sun);

    gl_FragColor = vec4(lit, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float height = smoothstep(0.0, 155.0, p.y);
    float haze = smoothstep(fogNear, fogFar, vFogDepth);
    vec3 air = mix(fogColor, vec3(0.63, 0.76, 0.87), height);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, air, haze * (0.96 - 0.39 * height));
  }
`;

function buildWetlandLakeGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-345, -26);
  shape.bezierCurveTo(-445, 22, -540, -45, -640, -18);
  shape.bezierCurveTo(-740, 10, -830, -36, -875, -78);
  shape.bezierCurveTo(-820, -108, -700, -75, -600, -62);
  shape.bezierCurveTo(-495, -88, -395, -66, -345, -26);
  const geo = new THREE.ShapeGeometry(shape, 40);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function buildBreakwaterGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(160, 298);
  shape.lineTo(182, 298);
  shape.lineTo(192, 398);
  shape.lineTo(445, 422);
  shape.lineTo(476, 362);
  shape.lineTo(458, 354);
  shape.lineTo(432, 404);
  shape.lineTo(208, 384);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 2.6, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function buildCapeWheelGeometry(): THREE.BufferGeometry {
  const torus = new THREE.TorusGeometry(26, 1.35, 8, 32);
  torus.translate(0, 31, 0);
  return torus;
}

export function CapeTownBackdrop() {
  const buildingRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const hillsideRoofsRef = useRef<THREE.InstancedMesh>(null);
  const yachtsHullRef = useRef<THREE.InstancedMesh>(null);
  const yachtsMastRef = useRef<THREE.InstancedMesh>(null);
  const trunksRef = useRef<THREE.InstancedMesh>(null);
  const canopiesRef = useRef<THREE.InstancedMesh>(null);
  const palmsRef = useRef<THREE.InstancedMesh>(null);

  const layout = useMemo(createGreenPointLayout, []);
  const { treePositions } = layout;
  const buildings = useMemo(() => {
    const all = [...layout.mouilleBuildings, ...layout.waterfrontBuildings, ...layout.hillsideBuildings];
    return [
      all.filter((b) => b.h < 11),
      all.filter((b) => b.h >= 11 && b.h < 21),
      all.filter((b) => b.h >= 21),
    ];
  }, [layout]);
  const pitchedRoofBuildings = useMemo(() => buildings[0].filter((b) => b.pitched), [buildings]);
  const groundTex = useMemo(() => createGreenPointGroundTexture(layout), [layout]);
  const facadeTex = useMemo(() => createBuildingFacadeTexture(), []);
  const buildingGeos = useMemo(() => [0, 1, 2].map(buildArchitecturalBoxGeometry), []);
  const pitchedRoofGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(0.73, 1, 4);
    g.rotateY(Math.PI / 4);
    g.translate(0, 0.5, 0);
    return g;
  }, []);
  const palmGeo = useMemo(buildPalmGeometry, []);
  const canopyGeo = useMemo(() => buildOrganicTreeCanopyGeometry(), []);
  const groundGeo = useMemo(() => buildPrecinctGroundGeometry(), []);
  const oceanGeo = useMemo(() => buildAtlanticGeometry(), []);
  const mountainGeo = useMemo(() => buildCapeMountainRangeGeometry(), []);
  const lakeGeo = useMemo(() => buildWetlandLakeGeometry(), []);
  const breakwaterGeo = useMemo(() => buildBreakwaterGeometry(), []);
  const wheelGeo = useMemo(() => buildCapeWheelGeometry(), []);

  const reducedMotion = useReducedMotion();
  const oceanMat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: OCEAN_VERTEX_SHADER,
    fragmentShader: OCEAN_FRAGMENT_SHADER,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-240, 310, -220).normalize() },
    }]),
  }), []);

  const mountainMat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: MOUNTAIN_VERTEX_SHADER,
    fragmentShader: MOUNTAIN_FRAGMENT_SHADER,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uSunDir: { value: new THREE.Vector3(-240, 310, -220).normalize() },
    }]),
  }), []);

  const yachts = useMemo(() => {
    const list: Array<{ x: number; z: number; rot: number; scale: number }> = [];
    for (let i = 0; i < 18; i++) {
      const inGranger = i < 11;
      const x = inGranger ? 235 + (i % 6) * 32 : 735 + ((i - 11) % 4) * 38;
      const z = inGranger ? -345 - Math.floor(i / 6) * 30 : -115 + Math.floor((i - 11) / 4) * 44;
      list.push({ x, z, rot: 0.4 + hash01(i * 17.7) * 0.5, scale: 0.8 + hash01(i * 9.9) * 0.55 });
    }
    return list;
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    buildings.forEach((items, panel) => {
      const mesh = buildingRefs.current[panel];
      if (!mesh) return;
      items.forEach((b, i) => {
        const y0 = hillsideHeightAtZ(b.x, b.z);
        dummy.position.set(b.x, y0 + b.h * 0.5 - 0.4, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        color.set(b.color);
        mesh.setColorAt(i, color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    });

    if (hillsideRoofsRef.current) {
      pitchedRoofBuildings.forEach((b, i) => {
        const y0 = hillsideHeightAtZ(b.x, b.z);
        dummy.position.set(b.x, y0 + b.h - 0.45, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.w * 1.04, 1.7 + hash01(i * 31) * 1.6, b.d * 1.04);
        dummy.updateMatrix();
        hillsideRoofsRef.current!.setMatrixAt(i, dummy.matrix);
        color.set(b.roofColor);
        hillsideRoofsRef.current!.setColorAt(i, color);
      });
      hillsideRoofsRef.current.instanceMatrix.needsUpdate = true;
      if (hillsideRoofsRef.current.instanceColor) hillsideRoofsRef.current.instanceColor.needsUpdate = true;
      hillsideRoofsRef.current.computeBoundingSphere();
    }

    if (yachtsHullRef.current && yachtsMastRef.current) {
      yachts.forEach((y, i) => {
        dummy.position.set(y.x, 0.35, y.z);
        dummy.rotation.set(0, y.rot, 0);
        dummy.scale.set(y.scale, y.scale, y.scale);
        dummy.updateMatrix();
        yachtsHullRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(y.x, 4.2 * y.scale, y.z);
        dummy.updateMatrix();
        yachtsMastRef.current!.setMatrixAt(i, dummy.matrix);
      });
      yachtsHullRef.current.instanceMatrix.needsUpdate = true;
      yachtsMastRef.current.instanceMatrix.needsUpdate = true;
      yachtsHullRef.current.computeBoundingSphere();
      yachtsMastRef.current.computeBoundingSphere();
    }

    if (trunksRef.current && canopiesRef.current) {
      treePositions.roundTrees.forEach((t, i) => {
        const y0 = hillsideHeightAtZ(t.x, t.z);
        dummy.position.set(t.x, y0 + 2.3 * t.scale * t.height, t.z);
        dummy.rotation.set(0, i * 1.1, 0);
        dummy.scale.set(t.scale, t.scale * t.height, t.scale);
        dummy.updateMatrix();
        trunksRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, y0 + 5.05 * t.scale * t.height, t.z);
        dummy.scale.set(t.scale * t.width, t.scale * t.height, t.scale * t.width);
        dummy.updateMatrix();
        canopiesRef.current!.setMatrixAt(i, dummy.matrix);
        color.set(t.color);
        canopiesRef.current!.setColorAt(i, color);
      });
      trunksRef.current.instanceMatrix.needsUpdate = true;
      canopiesRef.current.instanceMatrix.needsUpdate = true;
      if (canopiesRef.current.instanceColor) canopiesRef.current.instanceColor.needsUpdate = true;
      trunksRef.current.computeBoundingSphere();
      canopiesRef.current.computeBoundingSphere();
    }

    if (palmsRef.current) {
      treePositions.palms.forEach((p, i) => {
        dummy.position.set(p.x, 0, p.z);
        dummy.rotation.set(0, i * 1.7, 0);
        dummy.scale.set(p.scale, p.scale, p.scale);
        dummy.updateMatrix();
        palmsRef.current!.setMatrixAt(i, dummy.matrix);
      });
      palmsRef.current.instanceMatrix.needsUpdate = true;
      palmsRef.current.computeBoundingSphere();
    }
  }, [buildings, pitchedRoofBuildings, treePositions, yachts]);

  useFrame((_, rawDelta) => {
    if (!reducedMotion) oceanMat.uniforms.uTime.value += Math.min(rawDelta, 0.1);
  });

  useEffect(() => {
    return () => {
      groundTex.dispose();
      facadeTex.dispose();
      buildingGeos.forEach((geo) => geo.dispose());
      pitchedRoofGeo.dispose();
      canopyGeo.dispose();
      palmGeo.dispose();
      groundGeo.dispose();
      oceanGeo.dispose();
      mountainGeo.dispose();
      lakeGeo.dispose();
      breakwaterGeo.dispose();
      wheelGeo.dispose();
      oceanMat.dispose();
      mountainMat.dispose();
    };
  }, [
    breakwaterGeo,
    buildingGeos,
    canopyGeo,
    palmGeo,
    facadeTex,
    groundGeo,
    groundTex,
    lakeGeo,
    mountainGeo,
    mountainMat,
    oceanMat,
    oceanGeo,
    pitchedRoofGeo,
    wheelGeo,
  ]);

  return (
    <group name="CapeTownBackdrop">
      <mesh geometry={oceanGeo} material={oceanMat} raycast={noopRaycast} />

      <mesh geometry={groundGeo} receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial map={groundTex} roughness={0.94} metalness={0.02} />
      </mesh>

      <mesh geometry={lakeGeo} position={[0, 0.08, 0]} raycast={noopRaycast}>
        <meshStandardMaterial color="#357491" roughness={0.18} metalness={0.42} />
      </mesh>
      <mesh position={[-590, 0.9, 32]} rotation={[0, 0.25, 0]} raycast={noopRaycast}>
        <boxGeometry args={[6, 0.6, 42]} />
        <meshStandardMaterial color="#cfc4b0" roughness={0.85} />
      </mesh>

      <group position={[-278, 0, 156]} rotation={[0, 0.44, 0]}>
        <mesh position={[-56, 7.5, 0]} castShadow raycast={noopRaycast}>
          <boxGeometry args={[18, 12, 86]} />
          <meshStandardMaterial color="#d2d7dc" roughness={0.78} />
        </mesh>
        <mesh position={[-50, 14.5, 0]} rotation={[0, 0, -0.14]} raycast={noopRaycast}>
          <boxGeometry args={[28, 1.0, 92]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.35} metalness={0.22} />
        </mesh>
      </group>

      <mesh geometry={breakwaterGeo} position={[0, -0.35, 0]} receiveShadow castShadow raycast={noopRaycast}>
        <meshStandardMaterial color="#8f918d" roughness={0.9} />
      </mesh>

      <group position={[755, 0, -60]} rotation={[0, 0.45, 0]}>
        <mesh geometry={wheelGeo} raycast={noopRaycast}>
          <meshStandardMaterial color="#f1f5f9" roughness={0.38} metalness={0.3} />
        </mesh>
      </group>

      <mesh position={[-1180, -0.5, -2650]} scale={[2.4, 0.14, 1.2]} raycast={noopRaycast}>
        <sphereGeometry args={[170, 20, 10]} />
        <meshStandardMaterial color="#7e948c" roughness={0.96} />
      </mesh>

      <group position={[180, 0.5, -1350]} rotation={[0, -0.12, 0]}>
        <mesh position={[0, 5, 0]} raycast={noopRaycast}>
          <boxGeometry args={[145, 11, 24]} />
          <meshStandardMaterial color="#3c4c5c" roughness={0.7} />
        </mesh>
        <mesh position={[48, 15, 0]} raycast={noopRaycast}>
          <boxGeometry args={[26, 12, 20]} />
          <meshStandardMaterial color="#eef2f6" roughness={0.6} />
        </mesh>
        <mesh position={[-140, -0.3, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noopRaycast}>
          <planeGeometry args={[180, 16]} />
          <meshBasicMaterial color="#e6f2fa" transparent opacity={0.4} />
        </mesh>
      </group>

      <group position={[-840, 0, -276]}>
        <mesh position={[0, 3.0, 0]} raycast={noopRaycast}>
          <boxGeometry args={[14, 6, 10]} />
          <meshStandardMaterial color="#f2efe9" roughness={0.82} />
        </mesh>
        <mesh position={[0, 11.5, 0]} castShadow raycast={noopRaycast}>
          <boxGeometry args={[4.8, 22, 4.8]} />
          <meshStandardMaterial color="#f4f7fa" roughness={0.72} />
        </mesh>
        <mesh position={[0, 8.2, 0]} raycast={noopRaycast}>
          <boxGeometry args={[5.05, 3.8, 5.05]} />
          <meshStandardMaterial color="#b9423a" roughness={0.76} />
        </mesh>
        <mesh position={[0, 15.8, 0]} raycast={noopRaycast}>
          <boxGeometry args={[5.05, 3.8, 5.05]} />
          <meshStandardMaterial color="#b9423a" roughness={0.76} />
        </mesh>
        <mesh position={[0, 23.6, 0]} raycast={noopRaycast}>
          <cylinderGeometry args={[2.1, 2.2, 3.2, 10]} />
          <meshStandardMaterial color="#2c3742" roughness={0.45} metalness={0.4} />
        </mesh>
      </group>

      <instancedMesh ref={yachtsHullRef} args={[undefined, undefined, yachts.length]} raycast={noopRaycast}>
        <boxGeometry args={[3.4, 1.4, 9.5]} />
        <meshStandardMaterial color="#f6f9fc" roughness={0.35} />
      </instancedMesh>
      <instancedMesh ref={yachtsMastRef} args={[undefined, undefined, yachts.length]} raycast={noopRaycast}>
        <cylinderGeometry args={[0.1, 0.14, 7.6, 5]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.5} />
      </instancedMesh>

      {buildings.map((items, panel) => (
        <instancedMesh
          key={panel}
          ref={(mesh) => { buildingRefs.current[panel] = mesh; }}
          args={[buildingGeos[panel], undefined, items.length]}
          raycast={noopRaycast}
        >
          <meshStandardMaterial map={facadeTex} roughness={0.85} />
        </instancedMesh>
      ))}
      <instancedMesh ref={hillsideRoofsRef} args={[pitchedRoofGeo, undefined, pitchedRoofBuildings.length]} receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial roughness={0.86} metalness={0.04} />
      </instancedMesh>

      <instancedMesh ref={trunksRef} args={[undefined, undefined, treePositions.roundTrees.length]} raycast={noopRaycast}>
        <cylinderGeometry args={[0.24, 0.4, 5, 5, 1, true]} />
        <meshStandardMaterial color="#6a5a4b" roughness={0.94} />
      </instancedMesh>
      <instancedMesh ref={canopiesRef} args={[canopyGeo, undefined, treePositions.roundTrees.length]} castShadow raycast={noopRaycast}>
        <meshStandardMaterial vertexColors roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={palmsRef} args={[palmGeo, undefined, treePositions.palms.length]} raycast={noopRaycast}>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.94} />
      </instancedMesh>

      <mesh geometry={mountainGeo} material={mountainMat} raycast={noopRaycast} />
    </group>
  );
}
