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
    // Distance attenuation eliminates far-horizon moiré banding completely
    float distAtten = smoothstep(2600.0, 260.0, vFogDepth);
    // 3 non-orthogonal Atlantic swell directions (no axis-aligned stripes)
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

/**
 * Unit box with top/bottom faces mapped cleanly to the plain roof band (V > 0.88)
 * in createBuildingFacadeTexture(), giving 300+ buildings crisp windowless roofs in 0 extra draw calls.
 */
function buildArchitecturalBoxGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const ny = norm.getY(i);
    if (Math.abs(ny) > 0.5) {
      // Top/bottom faces sample windowless roof band (top of canvas = V in 0.88..0.99)
      uv.setXY(i, 0.15 + uv.getX(i) * 0.7, 0.9 + uv.getY(i) * 0.08);
    } else {
      // Vertical walls sample floor/window bands (V in 0.0..0.85)
      uv.setXY(i, uv.getX(i), uv.getY(i) * 0.84);
    }
  }
  uv.needsUpdate = true;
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

/** Deterministic pseudo-FBM crag noise for rugged Cape sandstone cliffs. */
function cragNoise(x: number, z: number): number {
  return (
    Math.sin(x * 0.017 + z * 0.009) * 18 +
    Math.cos(x * 0.043 - z * 0.021) * 11 +
    Math.sin(x * 0.091 + z * 0.037) * 5.5 +
    Math.cos(x * 0.17 - z * 0.08) * 2.8
  );
}

/**
 * Single continuous rugged Cape mountain amphitheatre framed behind Cape Town Stadium:
 * Signal Hill -> Kloof Nek -> Lion's Head (stepped sandstone drum cap) -> Table Mountain -> Devil's Peak.
 */
function buildCapeMountainRangeGeometry(): THREE.BufferGeometry {
  const segX = 220;
  const segZ = 110;
  const width = 4900;
  const depth = 2250;
  const centerZ = 1520;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, centerZ);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cTmp = new THREE.Color();

  const fynbosDark = new THREE.Color('#3d523a');
  const fynbosMid = new THREE.Color('#53694a');
  const fynbosDry = new THREE.Color('#6a7353');
  const graniteCool = new THREE.Color('#747e86');
  const sandstoneWarm = new THREE.Color('#a69886');
  const cragShadow = new THREE.Color('#4f5963');
  const plateauTop = new THREE.Color('#80857c');

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const crag = cragNoise(x, z);

    // Shifted slightly eastward (+240m) so ALL of Lion's Head, Table Mountain & Devil's Peak sit inside hero shot!
    const sx = x - 180;

    // 1. Signal Hill — long rounded fynbos spine dropping behind Green Point
    const sigAxisX = x + 640 - (z - 760) * 0.25;
    const sigEnvX = Math.exp(-Math.pow(sigAxisX / 290, 2));
    const sigEnvZ = Math.exp(-Math.pow((z - 880) / 400, 2));
    const signalH = sigEnvX * sigEnvZ * 142 + (sigEnvX * sigEnvZ > 0.25 ? crag * 0.22 : 0);

    // 2. Lion's Head — authentic asymmetric shoulder + flat-ish stepped sandstone crown drum (not a wizard cone!)
    const lcx = sx + 1090;
    const lcz = z - 1540;
    const lDist = Math.hypot(lcx / 310, lcz / 290);
    const lionBase = Math.pow(Math.max(0, 1 - lDist), 1.35) * 265;
    // Flat-ish rocky summit cap drum
    const capDist = Math.hypot(lcx / 105, lcz / 85);
    const lionCap = Math.min(48, Math.pow(Math.max(0, 1 - capDist), 0.45) * 60);
    const lionH = lionBase + (lDist < 0.7 ? lionCap + crag * 0.35 : 0);

    // 3. Kloof Nek saddle connecting Lion's Head & Table Mountain
    const nekDist = Math.hypot((sx + 740) / 340, (z - 1660) / 330);
    const nekH = Math.exp(-nekDist * nekDist * 1.35) * 146;

    // 4. Table Mountain — razor-flat ~1020m plateau with vertical stepped sandstone cliffs & Platteklip Gorge
    const tmDx = Math.max(0, Math.abs(sx + 60) - 480) / 215;
    const tmNorthFace = z < 1840 ? Math.max(0, 1 - (1840 - z) / 650) : Math.max(0, 1 - (z - 1840) / 720);
    // Sharper cliff transition (power 0.44 near top)
    const steepProfile = z < 1840 ? Math.pow(tmNorthFace, 0.44) : Math.pow(tmNorthFace, 0.85);
    const platteklip = Math.exp(-Math.pow((sx - 35) / 62, 2)) * (z < 1840 ? 52 : 12);
    const buttress =
      Math.sin(sx * 0.029) * 18 +
      Math.cos(sx * 0.068 + z * 0.014) * 11 +
      Math.sin(sx * 0.14) * 5.5;
    let tableH = Math.exp(-tmDx * tmDx * 2.4) * 372 * steepProfile;
    if (tableH > 45) tableH += (buttress + crag * 0.55) * Math.min(1, tableH / 160) - platteklip * steepProfile;
    if (sx > -510 && sx < 445 && z > 1640 && z < 1980 && tableH > 340) {
      tableH = 356 + Math.sin(sx * 0.016) * 2.5 - Math.exp(-Math.pow((sx - 35) / 52, 2)) * 10;
    }

    // 5. Devil's Peak dramatic eastern pyramidal shoulder (+780 relative)
    const devilDist = Math.hypot((sx - 800) / 370, (z - 1660) / 360);
    const devilH =
      Math.pow(Math.max(0, 1 - devilDist), 1.25) * 336 +
      Math.max(0, 1 - devilDist) * (crag * 0.65);

    // 6. Twelve Apostles western ridge
    const apostleH =
      sx < -1240
        ? Math.exp(-Math.pow((sx + 1740) / 480, 2)) * Math.exp(-Math.pow((z - 1960) / 480, 2)) * 276 + crag * 0.35
        : 0;

    let h = Math.max(signalH, lionH, nekH, tableH, devilH, apostleH);
    const zEdgeFade = z < 600 ? Math.max(0, (z - 420) / 180) : 1;
    h *= zEdgeFade;
    const baseBlend = hillsideHeightAtZ(x, Math.min(z, 1320));
    h = Math.max(baseBlend - 2, h);

    pos.setY(i, h);

    // Crisp authentic Table Mountain coloration: olive/dry fynbos apron -> cool slate-blue/warm-sandstone cliffs
    const ridgeNoise = 0.5 + 0.5 * Math.sin(x * 0.068 + z * 0.025);
    const strata = 0.5 + 0.5 * Math.sin(h * 0.32 + x * 0.012);
    const rockBand = 0.5 + 0.5 * Math.cos(x * 0.032 - z * 0.018);

    if (h < 130) {
      cTmp.copy(fynbosDark).lerp(fynbosMid, Math.min(1, h / 110) * (0.5 + 0.5 * ridgeNoise));
      cTmp.lerp(fynbosDry, rockBand * 0.25);
    } else if (h < 208) {
      const t = (h - 130) / 78;
      cTmp.copy(fynbosMid).lerp(graniteCool, t * 0.85);
      cTmp.lerp(sandstoneWarm, t * rockBand * 0.42);
      cTmp.lerp(cragShadow, (1 - ridgeNoise) * 0.32 * t);
    } else if (h < 342) {
      cTmp.copy(graniteCool).lerp(sandstoneWarm, strata * 0.55);
      cTmp.lerp(cragShadow, (1 - ridgeNoise) * 0.44);
    } else {
      cTmp.copy(plateauTop).lerp(fynbosMid, 0.32 * rockBand);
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
  const yachtsHullRef = useRef<THREE.InstancedMesh>(null);
  const yachtsMastRef = useRef<THREE.InstancedMesh>(null);
  const trunksRef = useRef<THREE.InstancedMesh>(null);
  const canopiesRef = useRef<THREE.InstancedMesh>(null);
  const palmsRef = useRef<THREE.InstancedMesh>(null);

  const groundTex = useMemo(() => createGreenPointGroundTexture(), []);
  const facadeTex = useMemo(() => createBuildingFacadeTexture(), []);

  const buildingBoxGeo = useMemo(() => buildArchitecturalBoxGeometry(), []);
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

  // Varied Mouille Point beachfront apartment strip + second row (staggered coastal whites/sands)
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

  // V&A Waterfront, Granger Bay & Grain Silo commercial precinct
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

  // Green Point, De Waterkant & City Bowl hillside residential fabric
  const hillsideBuildings = useMemo(() => {
    const list: Array<{ x: number; z: number; w: number; h: number; d: number; rotY: number; color: string }> = [];
    const palette = ['#eeeae2', '#e0d6c8', '#d2c2b2', '#cfd6da', '#b98d73', '#dde2dc'];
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
        h: 6 + hash01(i * 37.9) * 15,
        d: 14 + hash01(i * 21.7) * 20,
        rotY: (hash01(i * 4.7) - 0.5) * 0.32,
        color: palette[i % palette.length],
      });
    }
    return list;
  }, []);

  // Moored white yachts inside Granger Bay Marina & V&A Victoria Basin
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

  // Lush realistic coastal trees & shrubs across Green Point Park, golf fringes, podium corners & boulevards
  const treePositions = useMemo(() => {
    const roundTrees: Array<{ x: number; z: number; scale: number; color: string }> = [];
    const palms: Array<{ x: number; z: number; scale: number }> = [];
    const greens = ['#466a3d', '#547846', '#3f5f37', '#61844e', '#4d7142'];

    for (let i = 0; i < 760; i++) {
      const r1 = hash01(i * 127.1 + 19.3);
      const r2 = hash01(i * 269.5 + 7.7);
      const r3 = hash01(i * 419.2 + 53.1);

      let x = 0;
      let z = 0;
      let scale = 0.88 + r3 * 0.86;
      if (i < 460) {
        // Dense organic groves inside Green Point Urban Park & Golf Club roughs
        x = -1040 + r1 * 860;
        z = -255 + r2 * 475;
        if (Math.hypot((x + 278) / 76, (z - 156) / 104) < 1) continue;
        if (x > -880 && x < -340 && z > 2 && z < 84) continue;
      } else if (i < 540) {
        // Podium perimeter landscaped trees framing all 4 chamfered sides
        const angle = ((i - 460) / 80) * Math.PI * 2;
        x = Math.cos(angle) * 188 + (r1 - 0.5) * 24;
        z = Math.sin(angle) * 214 + (r2 - 0.5) * 24;
        if (Math.abs(x) < 170 && Math.abs(z) < 194) continue;
        if (Math.abs(x) < 34 || Math.abs(z) < 34) continue; // Keep grand staircase approaches open
        scale = 0.82 + r3 * 0.55;
      } else if (i < 660) {
        // Tree-lined Helen Suzman Blvd & Somerset Rd avenues
        const t = (i - 540) / 120;
        x = -1050 + t * 2150;
        z = 232 + (i % 2 === 0 ? -24 : 26) + (r2 - 0.5) * 8;
        scale = 0.85 + r3 * 0.5;
      } else {
        // Sea Point / Beach Rd coastal palms & milkwoods
        x = -1140 + ((i - 660) / 100) * 1340;
        z = coastlineZAtX(x) + 26 + (r2 - 0.5) * 6;
        if (i % 2 === 0) {
          palms.push({ x, z, scale: 0.9 + r3 * 0.55 });
          continue;
        }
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
        dummy.position.set(t.x, y0 + 2.5 * t.scale, t.z);
        dummy.rotation.set(0, i * 1.1, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        trunksRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, y0 + 6.0 * t.scale, t.z);
        dummy.scale.set(t.scale * 1.45, t.scale * 0.88, t.scale * 1.45);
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
  }, [hillsideBuildings, mouilleBuildings, treePositions, waterfrontBuildings, yachts]);

  useFrame((_, rawDelta) => {
    oceanMat.uniforms.uTime.value += Math.min(rawDelta, 0.1);
  });

  useEffect(() => {
    return () => {
      groundTex.dispose();
      facadeTex.dispose();
      buildingBoxGeo.dispose();
      groundGeo.dispose();
      mountainGeo.dispose();
      lakeGeo.dispose();
      breakwaterGeo.dispose();
      wheelGeo.dispose();
      oceanMat.dispose();
    };
  }, [breakwaterGeo, buildingBoxGeo, facadeTex, groundGeo, groundTex, lakeGeo, mountainGeo, oceanMat, wheelGeo]);

  return (
    <group name="CapeTownBackdrop">
      {/* Silky distance-attenuated Atlantic Ocean / Table Bay custom shader plane */}
      <mesh position={[0, -0.45, -800]} rotation={[-Math.PI / 2, 0, 0]} material={oceanMat} raycast={noopRaycast}>
        <planeGeometry args={[7600, 6800]} />
      </mesh>

      {/* Google-Earth-accurate Green Point precinct terrain + 2048px aerial ground texture */}
      <mesh geometry={groundGeo} receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial map={groundTex} roughness={0.94} metalness={0.02} />
      </mesh>

      {/* Reflective sinuous Green Point Urban Park biodiversity wetland lake + footbridge */}
      <mesh geometry={lakeGeo} position={[0, 0.08, 0]} raycast={noopRaycast}>
        <meshStandardMaterial color="#357491" roughness={0.18} metalness={0.42} />
      </mesh>
      <mesh position={[-590, 0.9, 32]} rotation={[0, 0.25, 0]} raycast={noopRaycast}>
        <boxGeometry args={[6, 0.6, 42]} />
        <meshStandardMaterial color="#cfc4b0" roughness={0.85} />
      </mesh>

      {/* Green Point Athletics Stadium white cantilevered West Stand canopy */}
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

      {/* Granger Bay curved stone breakwater pier */}
      <mesh geometry={breakwaterGeo} position={[0, -0.35, 0]} receiveShadow castShadow raycast={noopRaycast}>
        <meshStandardMaterial color="#8f918d" roughness={0.9} />
      </mesh>

      {/* V&A Waterfront Cape Wheel iconic silhouette */}
      <group position={[755, 0, -60]} rotation={[0, 0.45, 0]}>
        <mesh geometry={wheelGeo} raycast={noopRaycast}>
          <meshStandardMaterial color="#f1f5f9" roughness={0.38} metalness={0.3} />
        </mesh>
      </group>

      {/* Robben Island silhouette across Table Bay (-Z horizon) */}
      <mesh position={[-1180, -0.5, -2650]} scale={[2.4, 0.14, 1.2]} raycast={noopRaycast}>
        <sphereGeometry args={[170, 20, 10]} />
        <meshStandardMaterial color="#7e948c" roughness={0.96} />
      </mesh>

      {/* Cargo ship silhouette + faint white wake out in Table Bay */}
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

      {/* Square candy-striped Green Point Lighthouse at Mouille Point headland */}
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

      {/* Moored white yachts in Granger Bay Marina & Victoria Basin (2 instanced draw calls) */}
      <instancedMesh ref={yachtsHullRef} args={[undefined, undefined, yachts.length]} raycast={noopRaycast}>
        <boxGeometry args={[3.4, 1.4, 9.5]} />
        <meshStandardMaterial color="#f6f9fc" roughness={0.35} />
      </instancedMesh>
      <instancedMesh ref={yachtsMastRef} args={[undefined, undefined, yachts.length]} raycast={noopRaycast}>
        <cylinderGeometry args={[0.1, 0.14, 7.6, 5]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.5} />
      </instancedMesh>

      {/* Windowless-roof Cape Town buildings across Mouille Point, V&A Waterfront & Green Point hillside */}
      <instancedMesh ref={mouilleRef} args={[buildingBoxGeo, undefined, mouilleBuildings.length]} castShadow receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial map={facadeTex} roughness={0.72} metalness={0.08} />
      </instancedMesh>
      <instancedMesh ref={waterfrontRef} args={[buildingBoxGeo, undefined, waterfrontBuildings.length]} castShadow receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial map={facadeTex} roughness={0.74} metalness={0.12} />
      </instancedMesh>
      <instancedMesh ref={hillsideRef} args={[buildingBoxGeo, undefined, hillsideBuildings.length]} receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial map={facadeTex} roughness={0.82} metalness={0.05} />
      </instancedMesh>

      {/* Lush multi-species realistic-scale coastal trees & Beach Rd palms */}
      <instancedMesh ref={trunksRef} args={[undefined, undefined, treePositions.roundTrees.length]} raycast={noopRaycast}>
        <cylinderGeometry args={[0.32, 0.48, 5.2, 5]} />
        <meshStandardMaterial color="#6e5e4e" roughness={0.94} />
      </instancedMesh>
      <instancedMesh ref={canopiesRef} args={[undefined, undefined, treePositions.roundTrees.length]} castShadow raycast={noopRaycast}>
        <dodecahedronGeometry args={[3.8, 0]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={palmsRef} args={[undefined, undefined, treePositions.palms.length]} raycast={noopRaycast}>
        <coneGeometry args={[2.6, 5.2, 6]} />
        <meshStandardMaterial color="#4f7b44" roughness={0.88} />
      </instancedMesh>

      {/* Rugged vertex-colored Table Mountain, Devil's Peak, Kloof Nek, Lion's Head & Signal Hill */}
      <mesh geometry={mountainGeo} receiveShadow raycast={noopRaycast}>
        <meshStandardMaterial vertexColors roughness={0.98} metalness={0.01} />
      </mesh>

      {/* Soft multi-puff Cape "tablecloth" cloud bank gently trailing behind the plateau edge */}
      <group position={[120, 355, 1980]}>
        {[
          [-260, 4, -10, 2.2, 0.16, 1.1],
          [-60, 10, 30, 2.8, 0.18, 1.2],
          [160, 2, 10, 2.5, 0.15, 1.0],
        ].map(([cx, cy, cz, sx, sy, sz], idx) => (
          <mesh key={idx} position={[cx, cy, cz]} scale={[sx, sy, sz]} raycast={noopRaycast}>
            <sphereGeometry args={[90, 14, 8]} />
            <meshBasicMaterial color="#f5fafe" transparent opacity={0.22} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
