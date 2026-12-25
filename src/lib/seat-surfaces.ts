import * as THREE from 'three';
import { TIER_SPECS, tierRowCount, type TierSpec } from './stadium-data';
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

    strip(-1.1, spec.baseY - 1.9, 0.42, -1.1, spec.baseY, 0.87);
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
