import * as THREE from 'three';
import { AISLE_GAP_DEG, TIER_SPECS, tierRowCount, type TierSpec } from './stadium-data';
import type { SeatMeta, SectionMeta } from '@/types/stadium';

type Point = [number, number, number];

function at(spec: TierSpec, angle: number, row: number, height: number): Point {
  return [
    (spec.baseRX + row * spec.tread) * Math.cos(angle),
    height,
    (spec.baseRZ + row * spec.tread) * Math.sin(angle),
  ];
}

function indexed(positions: number[], indices: number[]) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** Model one merged bank of treads per tier. Keep the riser normals separate
 * and darken the back edge where each tread meets the next step. */
export function buildTierSteps(spec: TierSpec) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const span = (2 * Math.PI) / spec.sectionCount;
  for (let block = 0; block < spec.sectionCount; block++) {
    const rows = tierRowCount(spec, (block + 0.5) * span);
    const strip = (from: number, y0: number, value0: number, to: number, y1: number, value1: number) => {
      for (let i = 0; i <= 8; i++) {
        const angle = (block + i / 8) * span;
        const n = positions.length / 3;
        positions.push(...at(spec, angle, from, y0), ...at(spec, angle, to, y1));
        colors.push(value0, value0, value0, value1, value1, value1);
        if (i > 0) indices.push(n - 2, n, n - 1, n - 1, n, n + 1);
      }
    };

    // The rebate and lip catch the light along the leading edge of each tier.
    strip(-1.1, spec.baseY - 1.9, 0.19, -1.1, spec.baseY - 1.76, 0.24);
    strip(-1.1, spec.baseY - 1.76, 0.51, -1.1, spec.baseY - 0.19, 0.66);
    strip(-1.1, spec.baseY - 0.19, 0.23, -1.1, spec.baseY - 0.12, 0.23);
    strip(-1.1, spec.baseY - 0.12, 0.93, -1.1, spec.baseY, 1);
    for (let r = 0; r < rows; r++) {
      const y = spec.baseY + r * spec.rise;
      if (r) strip(r - 0.5, y - spec.rise, 0.38, r - 0.5, y, 0.76);
      strip(r ? r - 0.5 : -1.1, y, 1, r + 0.5, y, 0.54);
    }
    const top = spec.baseY + (rows - 1) * spec.rise;
    strip(rows - 0.5, top, 0.56, spec.maxRows + 2.2, top, 0.75);
    strip(spec.maxRows + 2.2, top, 0.75, spec.maxRows + 2.2, top - 4.8, 0.32);
  }
  const geo = indexed(positions, indices);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function surfacePoint(section: SectionMeta, u: number, row: number, lift: number) {
  const spec = TIER_SPECS[section.tier];
  const angle = section.startAngle + u * (section.endAngle - section.startAngle);
  return at(spec, angle, row, spec.baseY + row * spec.rise + lift);
}

/**
 * One continuous target per block in explore mode. In close-up, subdivide
 * only the active block into cells, centred on each actual seat. This avoids
 * raycasting the entire stadium and makes the spaces between chairs usable.
 */
export function buildPickSurface(sections: SectionMeta[], seats?: SeatMeta[]) {
  const positions: number[] = [];
  const indices: number[] = [];
  const faceIds: number[] = [];
  for (const section of sections) {
    const columns = seats ? section.seatsPerRow : 12;
    const rows = seats ? section.rows : 1;
    const step = seats ? (seats[1].angle - seats[0].angle) / (section.endAngle - section.startAngle) : 0;
    for (let y = 0; y <= rows; y++) {
      const row = (y * section.rows / rows) - 0.5;
      for (let x = 0; x <= columns; x++) {
        const u = seats ? 0.5 + (x - columns / 2) * step : x / columns;
        const n = positions.length / 3;
        positions.push(...surfacePoint(section, u, row, seats ? 0.42 : 0.93));
        if (x && y) {
          const previous = n - columns - 1;
          indices.push(previous - 1, n - 1, previous, previous, n - 1, n);
          const id = seats ? seats[(y - 1) * columns + x - 1].id : section.id;
          faceIds.push(id, id);
        }
      }
    }
  }
  return {geometry: indexed(positions, indices), faceIds};
}

/** A world-space border has consistent weight on both sides of the bowl. */
export function buildBlockOutline(section: SectionMeta) {
  const edge = (u: number, row: number) => new THREE.Vector3(...surfacePoint(section, u, row, 1.08));
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) points.push(edge(i / 16, -0.5));
  for (let i = 16; i >= 0; i--) points.push(edge(i / 16, section.rows - 0.5));
  const line = new THREE.CurvePath<THREE.Vector3>();
  points.forEach((p, i) => line.add(new THREE.LineCurve3(p, points[(i + 1) % points.length])));
  return new THREE.TubeGeometry(line, 84, 0.34, 5, true);
}

/** Align a gallery bay with each block, between its landing and the next tier. */
export function buildTierFront(tier: 0 | 1) {
  const lower = TIER_SPECS[tier], upper = TIER_SPECS[tier + 1];
  const bottom = lower.baseY + (lower.maxRows - 1) * lower.rise;
  const top = upper.baseY - 1.9;
  const positions: number[] = [];
  const indices: number[] = [];
  const uvs: number[] = [];
  const segments = lower.sectionCount * 12;
  for (let i = 0; i <= segments; i++) {
    const angle = i * 2 * Math.PI / segments;
    positions.push(...at(upper, angle, -1.1, bottom), ...at(upper, angle, -1.1, top));
    const u = i / segments * lower.sectionCount;
    uvs.push(u, 0, u, 1);
    const n = i * 2;
    if (i) indices.push(n - 2, n, n - 1, n - 1, n, n + 1);
  }
  const geometry = indexed(positions, indices);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** Each row has a marker on the tread of both adjacent stairs. */
export function rowPlateCorners(section: SectionMeta, row: number): Point[] {
  const spec = TIER_SPECS[section.tier];
  const halfGap = THREE.MathUtils.degToRad(AISLE_GAP_DEG / 2);
  const corners: Point[] = [];
  for (const angle of [section.startAngle - halfGap, section.endAngle + halfGap]) {
    for (const v of [0, 1]) {
      const y = spec.baseY + row * spec.rise + 0.06 + 0.39 * v;
      const [x, , z] = at(spec, angle, row + (v - 0.5) * 0.46, y);
      for (const offset of [-0.37, 0.37]) {
        corners.push([x - Math.sin(angle) * offset, y, z + Math.cos(angle) * offset]);
      }
    }
  }
  return corners;
}

export function buildRowPlates(section: SectionMeta) {
  const positions: number[] = [];
  const indices: number[] = [];
  const uvs: number[] = [];
  for (let r = 0; r < section.rows; r++) {
    for (const corner of rowPlateCorners(section, r)) positions.push(...corner);
    const top = 1 - r / section.rows;
    const bottom = 1 - (r + 1) / section.rows;
    for (const n of [r * 8, r * 8 + 4]) {
      uvs.push(0, bottom, 1, bottom, 0, top, 1, top);
      indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  }
  const geometry = indexed(positions, indices);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}
