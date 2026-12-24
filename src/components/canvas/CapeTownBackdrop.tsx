'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  coastlineZAtX,
  createBuildingFacadeTexture,
  createGreenPointGroundTexture,
} from '@/lib/procedural-textures';
import { hash01 } from '@/lib/stadium-data';

const noopRaycast = () => null;

const OCEAN_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying float vFogDepth;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vec4 mvPos = viewMatrix * wp;
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec3 vWorldPos;
  varying float vFogDepth;

  void main() {
    vec2 p = vWorldPos.xz;
    float distAtten = smoothstep(2600.0, 260.0, vFogDepth);
    float w1 = dot(p, vec2(0.024, 0.031)) + uTime * 0.65;
    float w2 = dot(p, vec2(-0.037, 0.021)) - uTime * 0.52;
    float w3 = dot(p, vec2(0.014, -0.052)) + uTime * 0.85;

    float nx = (cos(w1) * 0.032 - cos(w2) * 0.025 + cos(w3) * 0.018) * distAtten;
    float nz = (sin(w1) * 0.034 + sin(w2) * 0.022 - sin(w3) * 0.021) * distAtten;
    vec3 N = normalize(vec3(nx, 1.0, nz));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);
    float shallow = smoothstep(-950.0, -260.0, vWorldPos.z);

    vec3 deepCol = vec3(0.14, 0.37, 0.54);
    vec3 shallowCol = vec3(0.22, 0.52, 0.65);
    vec3 skyReflect = vec3(0.76, 0.88, 0.96);

    vec3 baseCol = mix(deepCol, shallowCol, shallow);
    vec3 col = mix(baseCol, skyReflect, fresnel * 0.54);

    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 56.0) * distAtten;
    col += vec3(1.0, 0.96, 0.88) * spec * 0.42;

    float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
    col = mix(col, uFogColor, fogFactor);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const MOUNTAIN_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vSmoothNormal;
  varying vec3 vColor;
  varying float vFogDepth;

  void main() {
    vColor = color;
    vSmoothNormal = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vec4 mvPos = viewMatrix * wp;
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const MOUNTAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec3 vWorldPos;
  varying vec3 vSmoothNormal;
  varying vec3 vColor;
  varying float vFogDepth;

  float hash2(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash2(i);
    float b = hash2(i + vec2(1.0, 0.0));
    float c = hash2(i + vec2(0.0, 1.0));
    float d = hash2(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    // Blend 55% crisp geometric facet normal with 45% smooth normal for rugged sandstone crags
    vec3 flatN = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
    vec3 N = normalize(mix(normalize(vSmoothNormal), flatN, 0.55));
    if (N.y < 0.0) N = -N;

    float slopeCliff = 1.0 - smoothstep(0.55, 0.80, N.y);
    float y = vWorldPos.y;
    float x = vWorldPos.x;

    // Soft sandstone bedding strata + subtle vertical cliff fissures (zero zebra stripes)
    float nBroad = vnoise(vec2(x * 0.012, y * 0.032));
    float nFine = vnoise(vec2(x * 0.048, y * 0.14));
    float strata = sin(y * 0.28 + nBroad * 2.6) * 0.5 + 0.5;
    float fissure = sin(x * 0.095 + vWorldPos.z * 0.02 + nBroad * 3.5) * 0.5 + 0.5;
    float cliffTex = mix(0.90, 1.08, strata * 0.38 + fissure * 0.37 + nFine * 0.25);

    // Fine Cape fynbos scrub stipple on gentler lower slopes
    float scrub = vnoise(vWorldPos.xz * 0.028) * 0.55 + vnoise(vWorldPos.xz * 0.095) * 0.45;
    float fynbosTex = mix(0.91, 1.08, scrub);

    vec3 baseCol = vColor;
    vec3 rockTint = mix(vec3(0.19, 0.21, 0.24), vec3(0.41, 0.34, 0.26), strata * 0.55 + nFine * 0.45);
    baseCol = mix(baseCol * fynbosTex, mix(baseCol, rockTint, 0.46) * cliffTex, slopeCliff);

    // Linear-space daylight lighting matching hemisphere + directional sun
    vec3 L = normalize(uSunDir);
    float ndl = max(dot(N, L), 0.0);
    float skyFill = 0.5 + 0.5 * N.y;
    vec3 ambient = mix(vec3(0.16, 0.21, 0.27), vec3(0.34, 0.42, 0.50), skyFill);
    vec3 sunCol = vec3(1.12, 1.04, 0.90);
    vec3 lit = baseCol * (ambient + sunCol * ndl * 0.85);

    // Subtle Cape daytime blue-slate aerial perspective for monumental distance depth
    vec3 aerialColor = vec3(0.32, 0.47, 0.65);
    lit = mix(lit, aerialColor, smoothstep(800.0, 3200.0, vFogDepth) * 0.38);

    float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
    vec3 finalCol = mix(lit, uFogColor, fogFactor);
    gl_FragColor = vec4(finalCol, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function buildArchitecturalBoxGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const ny = norm.getY(i);
    if (Math.abs(ny) > 0.5) {
      uv.setXY(i, 0.15 + uv.getX(i) * 0.7, 0.9 + uv.getY(i) * 0.08);
    } else {
      uv.setXY(i, uv.getX(i), uv.getY(i) * 0.84);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Merges 3 overlapping low-poly foliage clusters into 1 single BufferGeometry
 * so all ~1,100 trees render organically as multi-lobed milkwood/stone-pine crowns in 1 draw call.
 */
function buildOrganicTreeCanopyGeometry(): THREE.BufferGeometry {
  const parts = [
    { r: 3.1, x: 0, y: 0.4, z: 0 },
    { r: 2.35, x: -1.75, y: -0.35, z: 1.05 },
    { r: 2.2, x: 1.65, y: -0.25, z: -0.95 },
  ];
  const posArr: number[] = [];
  const normArr: number[] = [];

  for (const part of parts) {
    const g = new THREE.IcosahedronGeometry(part.r, 1);
    g.scale(1.18, 0.72, 1.12);
    g.translate(part.x, part.y, part.z);
    const nonIdx = g.index ? g.toNonIndexed() : g;
    const p = nonIdx.attributes.position.array as Float32Array;
    const n = nonIdx.attributes.normal.array as Float32Array;
    for (let i = 0; i < p.length; i++) posArr.push(p[i]);
    for (let i = 0; i < n.length; i++) normArr.push(n[i]);
    g.dispose();
    if (nonIdx !== g) nonIdx.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
  return geo;
}

function hillsideHeightAtZ(x: number, z: number): number {
  if (z <= 320) return 0;
  const t = Math.min(1, (z - 320) / 1000);
  const westBias = x < 0 ? 1.15 : 0.92;
  return Math.pow(t, 1.48) * 48 * westBias;
}

function buildPrecinctGroundGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(3200, 3200, 108, 108);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const cz = coastlineZAtX(x);

    const inVictoriaBasin = x > 692 && x < 918 && z > -202 && z < 38;
    const inAlfredBasin = x > 938 && x < 1148 && z > -226 && z < -58;
    const inGrangerMarina = x > 168 && x < 445 && z > -308 && z < -238;

    if (z < cz || inVictoriaBasin || inAlfredBasin || inGrangerMarina) {
      pos.setY(i, -2.0);
    } else if (z < cz + 26) {
      const f = (z - cz) / 26;
      pos.setY(i, -1.2 + f * 1.25);
    } else {
      pos.setY(i, hillsideHeightAtZ(x, z));
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function cragNoise(x: number, z: number): number {
  return (
    Math.sin(x * 0.017 + z * 0.009) * 14 +
    Math.cos(x * 0.043 - z * 0.021) * 9 +
    Math.sin(x * 0.091 + z * 0.037) * 4.5 +
    Math.cos(x * 0.17 - z * 0.08) * 2.2
  );
}

/**
 * Single continuous Cape mountain amphitheatre:
 * - True dead-flat 356 m Table Mountain tabletop plateau (hard-clamped, carving only Platteklip Gorge)
 * - Continuous eastern Saddle into 3-spurred asymmetric Devil's Peak
 * - Elongated crouching-lion Lion's Head ridge flowing seamlessly into Signal Hill
 */
function buildCapeMountainRangeGeometry(): THREE.BufferGeometry {
  const segX = 240;
  const segZ = 120;
  const width = 4900;
  const depth = 2250;
  const centerZ = 1520;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, centerZ);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cTmp = new THREE.Color();

  const fynbosDark = new THREE.Color('#3a4f36');
  const fynbosMid = new THREE.Color('#4f6646');
  const fynbosDry = new THREE.Color('#667050');
  const graniteCool = new THREE.Color('#707a82');
  const sandstoneWarm = new THREE.Color('#a49684');
  const cragShadow = new THREE.Color('#4b5560');
  const plateauTop = new THREE.Color('#798074');

  const H_PLATEAU = 356;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const crag = cragNoise(x, z);
    const sx = x - 180;

    // 1. Signal Hill — rounded green fynbos spine rising directly behind Green Point
    const sigAxisX = x + 640 - (z - 760) * 0.28;
    const sigEnvX = Math.exp(-Math.pow(sigAxisX / 300, 2));
    const sigEnvZ = Math.exp(-Math.pow((z - 890) / 420, 2));
    const signalH = sigEnvX * sigEnvZ * 148 + (sigEnvX * sigEnvZ > 0.22 ? crag * 0.22 : 0);

    // 2. Lion's Head — continuous C∞ crouching-lion ridge flowing into Signal Hill (zero vertical step)
    const lcx = sx + 1050;
    const lcz = z - 1510;
    const lRotX = lcx * 0.82 - lcz * 0.57;
    const lRotZ = lcx * 0.57 + lcz * 0.82;
    const lSpine = Math.exp(-Math.pow(lRotX / 390, 2) - Math.pow(lRotZ / 220, 2)) * 185;
    const lPeakR = Math.hypot(lcx / 245, lcz / 225);
    const lPeak = Math.pow(Math.max(0, 1 - lPeakR), 1.32) * 292;
    const lCrestR = Math.hypot(lcx / 92, lcz / 78);
    const lCrest = Math.exp(-Math.pow(lCrestR, 2.4)) * 32;
    const lionH = Math.min(306, Math.max(lSpine, lPeak) + lCrest + (lPeakR < 0.85 ? crag * 0.22 : 0));

    // 3. Kloof Nek saddle linking Lion's Head & Table Mountain
    const nekDist = Math.hypot((sx + 700) / 360, (z - 1650) / 330);
    const nekH = Math.exp(-nekDist * nekDist * 1.2) * 158;

    // 4. Table Mountain — rim-damped Z-wobble guarantees a razor-flat 356m horizontal skyline
    const tmHalfW = 490;
    const tmDx = Math.max(0, Math.abs(sx + 45) - tmHalfW) / 195;
    const tmNorth = z < 1680 ? Math.max(0, (z - 1160) / 520) : Math.max(0, 1 - (z - 1960) / 560);
    const steepNorth = z < 1680 ? Math.pow(tmNorth, 0.55) : Math.pow(Math.min(1, tmNorth), 0.8);
    let rawTableH = Math.exp(-tmDx * tmDx * 2.6) * 432 * steepNorth;
    const rimDamp = 1.0 - THREE.MathUtils.smoothstep(rawTableH, 270, 360) * 0.86;
    const buttress = (Math.sin(sx * 0.034) * 14 + Math.cos(sx * 0.078 + z * 0.015) * 8) * rimDamp;
    if (rawTableH > 45) rawTableH += (buttress + crag * 0.35 * rimDamp) * Math.min(1, rawTableH / 160);

    const gorge = Math.exp(-Math.pow((sx - 40) / 42, 2)) * Math.exp(-Math.pow((z - 1665) / 125, 2)) * 20;
    const plateauMicro = Math.sin(sx * 0.012) * 1.0;
    const tableH = Math.min(rawTableH, H_PLATEAU + plateauMicro - gorge);

    // 5. The Saddle (connects Table Mountain eastern shoulder sx=+450 to Devil's Peak sx=+830)
    const saddleEnv =
      Math.exp(-Math.pow((sx - 615) / 250, 2)) * Math.exp(-Math.pow((z - 1690) / 280, 2));
    const saddleH = saddleEnv * 232 + saddleEnv * crag * 0.35;

    // 6. Devil's Peak — 3-spurred asymmetric pyramidal peak
    const dcx = sx - 830;
    const dcz = z - 1660;
    const dAng = Math.atan2(dcz, dcx);
    const dSpur = 1.0 + 0.22 * Math.cos(3.0 * dAng + 0.4);
    const devilDist = Math.hypot(dcx / (385 * dSpur), dcz / (355 * dSpur));
    const devilH =
      Math.pow(Math.max(0, 1 - devilDist), 1.18) * 336 +
      Math.max(0, 1 - devilDist) * (crag * 0.58);

    // 7. Twelve Apostles western flank
    const apostleH =
      sx < -1240
        ? Math.exp(-Math.pow((sx + 1740) / 480, 2)) * Math.exp(-Math.pow((z - 1960) / 480, 2)) * 276 + crag * 0.35
        : 0;

    // Seamless front skirt tuck below hillside terrain so zero seam appears at z=420..585
    const rawH = Math.max(signalH, lionH, nekH, tableH, saddleH, devilH, apostleH);
    const baseBlend = hillsideHeightAtZ(x, Math.min(z, 1320));
    const zFade = THREE.MathUtils.smoothstep(z, 445, 585);
    const h = (baseBlend - 2.8) * (1 - zFade) + Math.max(baseBlend, rawH) * zFade;

    pos.setY(i, h);

    const ridgeNoise = 0.5 + 0.5 * Math.sin(x * 0.068 + z * 0.025);
    const strata = 0.5 + 0.5 * Math.sin(h * 0.32 + x * 0.012);
    const rockBand = 0.5 + 0.5 * Math.cos(x * 0.032 - z * 0.018);

    if (h < 130) {
      cTmp.copy(fynbosDark).lerp(fynbosMid, Math.min(1, h / 110) * (0.5 + 0.5 * ridgeNoise));
      cTmp.lerp(fynbosDry, rockBand * 0.25);
    } else if (h < 205) {
      const t = (h - 130) / 75;
      cTmp.copy(fynbosMid).lerp(graniteCool, t * 0.85);
      cTmp.lerp(sandstoneWarm, t * rockBand * 0.4);
      cTmp.lerp(cragShadow, (1 - ridgeNoise) * 0.32 * t);
    } else if (h < 346) {
      cTmp.copy(graniteCool).lerp(sandstoneWarm, strata * 0.52);
      cTmp.lerp(cragShadow, (1 - ridgeNoise) * 0.42);
    } else {
      cTmp.copy(plateauTop).lerp(fynbosMid, 0.28 * rockBand);
    }

    if (x < -160 && z < 1180) {
      cTmp.lerp(fynbosMid, 0.48);
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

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
  const mouilleRef = useRef<THREE.InstancedMesh>(null);
  const waterfrontRef = useRef<THREE.InstancedMesh>(null);
  const hillsideRef = useRef<THREE.InstancedMesh>(null);
  const hillsideRoofsRef = useRef<THREE.InstancedMesh>(null);
  const yachtsHullRef = useRef<THREE.InstancedMesh>(null);
  const yachtsMastRef = useRef<THREE.InstancedMesh>(null);
  const trunksRef = useRef<THREE.InstancedMesh>(null);
  const canopiesRef = useRef<THREE.InstancedMesh>(null);
  const palmsRef = useRef<THREE.InstancedMesh>(null);

  const groundTex = useMemo(() => createGreenPointGroundTexture(), []);
  const facadeTex = useMemo(() => createBuildingFacadeTexture(), []);

  const buildingBoxGeo = useMemo(() => buildArchitecturalBoxGeometry(), []);
  const pitchedRoofGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(0.73, 1, 4);
    g.rotateY(Math.PI / 4);
    g.translate(0, 0.5, 0);
    return g;
  }, []);
  const canopyGeo = useMemo(() => buildOrganicTreeCanopyGeometry(), []);
  const groundGeo = useMemo(() => buildPrecinctGroundGeometry(), []);
  const mountainGeo = useMemo(() => buildCapeMountainRangeGeometry(), []);
  const lakeGeo = useMemo(() => buildWetlandLakeGeometry(), []);
  const breakwaterGeo = useMemo(() => buildBreakwaterGeometry(), []);
  const wheelGeo = useMemo(() => buildCapeWheelGeometry(), []);

  const oceanMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERTEX_SHADER,
      fragmentShader: OCEAN_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(-0.48, 0.72, -0.5) },
        uFogColor: { value: new THREE.Color('#d8eaf8') },
        uFogNear: { value: 1400 },
        uFogFar: { value: 5600 },
      },
    });
  }, []);

  const mountainMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: MOUNTAIN_VERTEX_SHADER,
      fragmentShader: MOUNTAIN_FRAGMENT_SHADER,
      vertexColors: true,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(-0.48, 0.72, -0.5) },
        uFogColor: { value: new THREE.Color('#d8eaf8') },
        uFogNear: { value: 1500 },
        uFogFar: { value: 5800 },
      },
    });
  }, []);

  const mouilleBuildings = useMemo(() => {
    const list: Array<{ x: number; z: number; w: number; h: number; d: number; rotY: number; color: string }> = [];
    const palette = ['#f0ede7', '#e6dfd4', '#dde3e8', '#ebe4d9', '#d6cfc4'];
    for (let i = 0; i < 38; i++) {
      const frontRow = i < 24;
      const idx = frontRow ? i : i - 24;
      const x = frontRow
        ? -1060 + idx * 46 + (hash01(i * 7.1) - 0.5) * 18
        : -980 + idx * 62 + (hash01(i * 13.7) - 0.5) * 20;
      const cz = coastlineZAtX(x);
      list.push({
        x,
        z: cz + (frontRow ? 62 : 98) + hash01(i * 19.3) * 14,
        w: 18 + hash01(i * 11.7) * 20,
        h: frontRow ? 10 + hash01(i * 23.1) * 26 : 7 + hash01(i * 31.7) * 12,
        d: 14 + hash01(i * 13.9) * 12,
        rotY: (hash01(i * 5.7) - 0.5) * 0.28,
        color: palette[i % palette.length],
      });
    }
    return list;
  }, []);

  const waterfrontBuildings = useMemo(() => {
    const list: Array<{ x: number; z: number; w: number; h: number; d: number; rotY: number; color: string }> = [];
    const palette = ['#e4ded2', '#c8b8a4', '#9aa6b0', '#d8d4cc', '#b87d63', '#cfd8e0'];
    for (let i = 0; i < 66; i++) {
      const r1 = hash01(i * 31.1 + 4.3);
      const r2 = hash01(i * 53.7 + 1.9);
      const x = 350 + r1 * 900;
      const z = -205 + r2 * 415;
      if ((x > 685 && x < 925 && z > -205 && z < 45) || (x > 930 && x < 1155 && z > -230 && z < -50)) {
        continue;
      }
      list.push({
        x,
        z,
        w: 18 + hash01(i * 17.3) * 28,
        h: 9 + hash01(i * 41.9) * 24,
        d: 16 + hash01(i * 29.7) * 26,
        rotY: (hash01(i * 9.3) - 0.5) * 0.35,
        color: palette[i % palette.length],
      });
    }
    list.push({ x: 938, z: 75, w: 34, h: 52, d: 28, rotY: 0.1, color: '#d7d5cf' });
    return list;
  }, []);

  const hillsideBuildings = useMemo(() => {
    const list: Array<{ x: number; z: number; w: number; h: number; d: number; rotY: number; color: string; pitched: boolean; roofColor: string }> = [];
    const palette = ['#eeeae2', '#e0d6c8', '#d2c2b2', '#cfd6da', '#b98d73', '#dde2dc'];
    const roofs = ['#9e5a45', '#4c555e', '#3a4148', '#8a5848'];
    for (let i = 0; i < 280; i++) {
      const r1 = hash01(i * 71.3 + 2.1);
      const r2 = hash01(i * 113.7 + 8.3);
      const x = -1080 + r1 * 2280;
      const z = 278 + r2 * 490;
      const baseY = hillsideHeightAtZ(x, z);
      if (baseY > 42) continue;
      list.push({
        x,
        z,
        w: 15 + hash01(i * 13.1) * 22,
        h: 6 + hash01(i * 37.9) * 14,
        d: 14 + hash01(i * 21.7) * 20,
        rotY: (hash01(i * 4.7) - 0.5) * 0.32,
        color: palette[i % palette.length],
        pitched: hash01(i * 91.3) > 0.28,
        roofColor: roofs[i % roofs.length],
      });
    }
    return list;
  }, []);

  const pitchedRoofBuildings = useMemo(
    () => hillsideBuildings.filter((b) => b.pitched),
    [hillsideBuildings]
  );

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

  // Lush coastal trees spanning Green Point Park, stadium perimeter, boulevards, AND urban residential courtyards (+340)
  const treePositions = useMemo(() => {
    const roundTrees: Array<{ x: number; z: number; scale: number; color: string }> = [];
    const palms: Array<{ x: number; z: number; scale: number }> = [];
    const greens = ['#42663a', '#4f7443', '#3a5a32', '#5b7f4a', '#496d3f'];

    for (let i = 0; i < 1100; i++) {
      const r1 = hash01(i * 127.1 + 19.3);
      const r2 = hash01(i * 269.5 + 7.7);
      const r3 = hash01(i * 419.2 + 53.1);

      let x = 0;
      let z = 0;
      let scale = 0.86 + r3 * 0.82;
      if (i < 460) {
        // Dense organic groves inside Green Point Urban Park & Golf Club roughs
        x = -1040 + r1 * 860;
        z = -255 + r2 * 475;
        if (Math.hypot((x + 278) / 76, (z - 156) / 104) < 1) continue;
        if (x > -880 && x < -340 && z > 2 && z < 84) continue;
      } else if (i < 540) {
        const angle = ((i - 460) / 80) * Math.PI * 2;
        x = Math.cos(angle) * 188 + (r1 - 0.5) * 24;
        z = Math.sin(angle) * 214 + (r2 - 0.5) * 24;
        if (Math.abs(x) < 170 && Math.abs(z) < 194) continue;
        if (Math.abs(x) < 34 || Math.abs(z) < 34) continue;
        scale = 0.8 + r3 * 0.52;
      } else if (i < 660) {
        const t = (i - 540) / 120;
        x = -1050 + t * 2150;
        z = 232 + (i % 2 === 0 ? -24 : 26) + (r2 - 0.5) * 8;
        scale = 0.85 + r3 * 0.48;
      } else if (i < 760) {
        x = -1140 + ((i - 660) / 100) * 1340;
        z = coastlineZAtX(x) + 26 + (r2 - 0.5) * 6;
        if (i % 2 === 0) {
          palms.push({ x, z, scale: 0.9 + r3 * 0.55 });
          continue;
        }
      } else if (i < 1040) {
        // Green Point / De Waterkant residential courtyard garden trees
        x = -1060 + r1 * 2260;
        z = 278 + r2 * 390;
        scale = 0.72 + r3 * 0.65;
      } else {
        // V&A Waterfront plaza trees
        x = 240 + r1 * 760;
        z = -215 + r2 * 390;
        if ((x > 680 && x < 930 && z > -210 && z < 50) || (x > 928 && x < 1160 && z > -235 && z < -45)) {
          continue;
        }
        scale = 0.7 + r3 * 0.5;
      }
      if (Math.abs(x) < 175 && Math.abs(z) < 196) continue;
      roundTrees.push({ x, z, scale, color: greens[i % greens.length] });
    }
    return { roundTrees, palms };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    const applyBuildings = (
      ref: React.RefObject<THREE.InstancedMesh | null>,
      items: Array<{ x: number; z: number; w: number; h: number; d: number; rotY: number; color: string }>,
      sitOnHill = false
    ) => {
      const mesh = ref.current;
      if (!mesh) return;
      items.forEach((b, i) => {
        const y0 = sitOnHill ? hillsideHeightAtZ(b.x, b.z) : 0;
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
    };

    applyBuildings(mouilleRef, mouilleBuildings, false);
    applyBuildings(waterfrontRef, waterfrontBuildings, false);
    applyBuildings(hillsideRef, hillsideBuildings, true);

    if (hillsideRoofsRef.current) {
      pitchedRoofBuildings.forEach((b, i) => {
        const y0 = hillsideHeightAtZ(b.x, b.z);
        dummy.position.set(b.x, y0 + b.h - 0.45, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.w * 1.05, 2.7 + (i % 3) * 0.6, b.d * 1.05);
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
        dummy.position.set(t.x, y0 + 2.4 * t.scale, t.z);
        dummy.rotation.set(0, i * 1.1, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        trunksRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, y0 + 5.7 * t.scale, t.z);
        dummy.scale.set(t.scale * 1.15, t.scale * 0.92, t.scale * 1.15);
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
        dummy.position.set(p.x, 6.4 * p.scale, p.z);
        dummy.rotation.set(0, i * 1.7, 0);
        dummy.scale.set(p.scale, p.scale, p.scale);
        dummy.updateMatrix();
        palmsRef.current!.setMatrixAt(i, dummy.matrix);
      });
      palmsRef.current.instanceMatrix.needsUpdate = true;
      palmsRef.current.computeBoundingSphere();
    }
  }, [hillsideBuildings, mouilleBuildings, pitchedRoofBuildings, treePositions, waterfrontBuildings, yachts]);

  useFrame((_, rawDelta) => {
    oceanMat.uniforms.uTime.value += Math.min(rawDelta, 0.1);
  });

  useEffect(() => {
    return () => {
      groundTex.dispose();
      facadeTex.dispose();
      buildingBoxGeo.dispose();
      pitchedRoofGeo.dispose();
      canopyGeo.dispose();
      groundGeo.dispose();
      mountainGeo.dispose();
      lakeGeo.dispose();
      breakwaterGeo.dispose();
      wheelGeo.dispose();
      oceanMat.dispose();
      mountainMat.dispose();
    };
  }, [
    breakwaterGeo,
    buildingBoxGeo,
    canopyGeo,
    facadeTex,
    groundGeo,
    groundTex,
    lakeGeo,
    mountainGeo,
    mountainMat,
    oceanMat,
    pitchedRoofGeo,
    wheelGeo,
  ]);

  return (
    <group name="CapeTownBackdrop">
      <mesh position={[0, -0.45, -800]} rotation={[-Math.PI / 2, 0, 0]} material={oceanMat} raycast={noopRaycast}>
        <planeGeometry args={[7600, 6800]} />
      </mesh>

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

      <instancedMesh ref={mouilleRef} args={[buildingBoxGeo, undefined, mouilleBuildings.length]} castShadow receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial map={facadeTex} roughness={0.72} metalness={0.08} />
      </instancedMesh>
      <instancedMesh ref={waterfrontRef} args={[buildingBoxGeo, undefined, waterfrontBuildings.length]} castShadow receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial map={facadeTex} roughness={0.74} metalness={0.12} />
      </instancedMesh>
      <instancedMesh ref={hillsideRef} args={[buildingBoxGeo, undefined, hillsideBuildings.length]} receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial map={facadeTex} roughness={0.82} metalness={0.05} />
      </instancedMesh>
      <instancedMesh ref={hillsideRoofsRef} args={[pitchedRoofGeo, undefined, pitchedRoofBuildings.length]} receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial roughness={0.86} metalness={0.04} />
      </instancedMesh>

      <instancedMesh ref={trunksRef} args={[undefined, undefined, treePositions.roundTrees.length]} raycast={noopRaycast}>
        <cylinderGeometry args={[0.3, 0.45, 5.0, 5]} />
        <meshStandardMaterial color="#6a5a4b" roughness={0.94} />
      </instancedMesh>
      <instancedMesh ref={canopiesRef} args={[canopyGeo, undefined, treePositions.roundTrees.length]} castShadow raycast={noopRaycast}>
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={palmsRef} args={[undefined, undefined, treePositions.palms.length]} raycast={noopRaycast}>
        <coneGeometry args={[2.6, 5.2, 6]} />
        <meshStandardMaterial color="#4f7b44" roughness={0.88} />
      </instancedMesh>

      {/* Crisp flat-topped Table Mountain, Saddle, 3-spur Devil's Peak, crouching Lion's Head & Signal Hill */}
      <mesh geometry={mountainGeo} material={mountainMat} raycast={noopRaycast} />

      {/* Subtle wispy Cape "tablecloth" cloud bank kissing the dead-flat 356m rim */}
      <group position={[140, 358, 1965]}>
        {[
          [-260, 2, -10, 2.2, 0.14, 1.0],
          [-60, 7, 25, 2.8, 0.16, 1.1],
          [160, 2, 5, 2.5, 0.13, 0.95],
        ].map(([cx, cy, cz, sx, sy, sz], idx) => (
          <mesh key={idx} position={[cx, cy, cz]} scale={[sx, sy, sz]} raycast={noopRaycast}>
            <sphereGeometry args={[86, 14, 8]} />
            <meshBasicMaterial color="#f5fafe" transparent opacity={0.2} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
