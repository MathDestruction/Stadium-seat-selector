import * as THREE from 'three';
import { coastlineZAtX } from './procedural-textures';
import { hash01 } from './stadium-data';

const { smoothstep, lerp } = THREE.MathUtils;

export function hillsideHeightAtZ(x: number, z: number): number {
  return smoothstep(z, 320, 1540) * lerp(47, 32, smoothstep(x, -450, 380));
}

export function inHarbour(x: number, z: number, margin = 0): boolean {
  return (
    (x > 692 - margin && x < 918 + margin && z < 38 + margin) ||
    (x > 938 - margin && x < 1148 + margin && z < -58 + margin) ||
    (x > 168 - margin && x < 445 + margin && z < -238 + margin)
  );
}

const columns = 258;
const coastalX = (col: number) => col === 0 ? -3650 : col === columns ? 3650 : (col - 129) * 12.5;

export function buildAtlanticGeometry(): THREE.BufferGeometry {
  const ocean = new THREE.PlaneGeometry(1, 1, columns, 1);
  const pos = ocean.attributes.position;
  const shore = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = coastalX(i % (columns + 1));
    pos.setXYZ(i, x, -0.45, i <= columns ? -4200 : 3650);
    shore[i] = coastlineZAtX(x);
  }
  ocean.setAttribute('shoreZ', new THREE.BufferAttribute(shore, 1));
  ocean.deleteAttribute('uv');
  ocean.deleteAttribute('normal');
  return ocean;
}

export function buildPrecinctGroundGeometry(): THREE.BufferGeometry {
  // Follow the tide line with the first rows, so that the promenade always has
  // a dry ledge. Stretch the last strip on each side past the camera's fog.
  const rows = 72;
  const geo = new THREE.PlaneGeometry(1, 1, columns, rows);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let col = 0; col <= columns; col++) {
    const x = coastalX(col);
    const coast = coastlineZAtX(x);
    for (let row = 0; row <= rows; row++) {
      const i = row * (columns + 1) + col;
      let z: number;
      if (row <= 2) z = coast + (row - 1) * 11;
      else if (row <= 36) z = lerp(coast + 11, 320, (row - 2) / 34);
      else z = row === rows ? 3650 : 320 + (row - 36) * 36;
      let y = hillsideHeightAtZ(x, z);
      if (!row || inHarbour(x, z)) y = -2.4;
      else if (row === 1) y = -0.45;
      pos.setXYZ(i, x, y, z);
      uv.setXY(i, 0.5 + x / 3200, 0.5 - z / 3200);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// Irregular creases stay coherent across each cliff face. A cycle of evenly
// spaced ridges reads as fabric, especially as the camera moves past the rim.
function ridge(x: number): number {
  const cell = Math.floor(x);
  return lerp(hash01(cell), hash01(cell + 1), smoothstep(x, cell, cell + 1)) * 2 - 1;
}

function bell(x: number): number {
  return Math.exp(-x * x);
}

function mountainHeight(x: number, z: number): number {
  const relief = ridge(x / 144 + z / 383) * 6 + ridge(x / 41 - z / 87) * 3 + ridge(z / 26 + x / 21) * 1.5;
  const signal = 120 * bell((x + 620 + (z - 900) * 0.2) / 338) * bell((z - 945) / 423);
  const lion = Math.hypot((x + 866) / 315, (z - 1480) / 343);
  const lionsHead = 114 * bell(lion * 0.68) + 72 * bell(lion * 2.6) + 41 * bell(lion * 5);
  const apostles = (153 + ridge(x / 108) * 27) * bell((x + 1560) / 540) * bell((z - 1960) / 470);

  // A broad talus shelf, a much steeper sandstone wall and a nearly level rim.
  // Recesses follow the rock face from the foot of the cliff into the plateau.
  const s = x + (z - 1710) * (0.13 + 0.26 * ridge(x / 280)) + relief * 0.76;
  const gorge = bell((s - 390) / 34);
  const cut = 86 * gorge + 44 * bell((s - 762) / 62) + 57 * bell((s + 42) / 77);
  const wall = 1660 + ridge(s / 193) * 54 + ridge(s / 73) * 26 + ridge(s / 24) * 17 + cut;
  const side = Math.max(0, Math.abs(x - 345) - 608);
  const shelf = smoothstep(z + 3 * relief, wall - 920, wall + 65) * bell(side / 320);
  const cliff = smoothstep(z + relief, wall - 15, wall + 119) * bell(side / 132);
  const rim = 234 + ridge(x / 166) * 2.3 + ridge(x / 37) * 1.1 - gorge * 8;
  const table = Math.min(rim, 136 * shelf + 116 * cliff + relief) * (1 - smoothstep(z, 2050, 2580));

  const saddle = 137 * bell((x - 1130) / 372) * bell((z - 1790) / 380);
  const dx = x - 1425;
  const dz = z - 1730;
  const spur = 1 + 0.24 * Math.cos(Math.atan2(dz, dx) * 3 + 0.4);
  const devil = 218 * Math.max(0, 1 - Math.hypot(dx / 545, dz / 650) / spur);
  const foothills = (59 + ridge(x / 190) * 15 + ridge(x / 68) * 7)
    * bell((z - 998 - ridge(x / 175) * 105) / 275)
    * (1 - smoothstep(Math.abs(x), 1350, 1900));
  const lowerSlopes = Math.max(signal, lionsHead, apostles, saddle, devil, foothills) + relief;
  const base = hillsideHeightAtZ(x, z) - 5;
  // Keep the hidden skirt below the city. Clamping to the ground itself gives
  // two coplanar surfaces that flicker through every road in the foothills.
  return lerp(base, Math.max(base, table, lowerSlopes), smoothstep(z, 630, 890));
}

export function buildCapeMountainRangeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 280, 120);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5;
    const v = 0.5 - pos.getY(i);
    // Concentrate samples on the front face rather than the distant back slope.
    const x = u < 0.25 ? lerp(-2480, -585, u * 4) : lerp(-585, 2110, (u - 0.25) / 0.75);
    const z = v < 0.85 ? lerp(590, 1940, v / 0.85) : lerp(1940, 2640, (v - 0.85) / 0.15);
    pos.setXYZ(i, x, mountainHeight(x, z), z);
  }
  geo.computeVertexNormals();
  geo.deleteAttribute('uv');
  return geo;
}
