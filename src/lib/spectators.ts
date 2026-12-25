import * as THREE from 'three';
import type { CameraStage, SeatMeta } from '@/types/stadium';
import { getStadiumDataset } from './stadium-data';

export const MAX_DETAIL = 640;

export function getSpectatorLayout(stage: CameraStage, focused: number | null, eye: number | null) {
  const far: SeatMeta[] = [];
  const near: SeatMeta[] = [];
  if (stage === 'explore') return { far, near };
  const dataset = getStadiumDataset();
  const center = stage === 'seated' && eye !== null ? dataset.seatMap.get(eye)?.pos : null;

  for (const seat of dataset.seats) {
    if (seat.available || (stage === 'section' && seat.sectionId === focused)) continue;
    if (center) {
      const [x, y, z] = seat.pos;
      const distanceSq = (x - center[0]) ** 2 + (y - center[1]) ** 2 + (z - center[2]) ** 2;
      if (distanceSq < 1.6 ** 2) continue;
      if (distanceSq < 14 ** 2 && near.length < MAX_DETAIL) {
        near.push(seat);
        continue;
      }
    }
    far.push(seat);
  }
  return { far, near };
}

// An elliptical ring at height Y, with a cross-section and a local offset.
type Ring = [y: number, radiusX: number, radiusZ: number, z: number, x?: number];

/** Far silhouettes use 40 triangles. Reuse the same shape with finer shoulders,
 * sleeves, bent arms, knees, scarves and a cap peak close to the viewer. */
export function buildSpectatorGeometry(detailed: boolean) {
  const positions: number[] = [];
  const indices: number[] = [];
  const parts: number[] = [];
  const profile = (part: number, sides: number, rings: Ring[]) => {
    for (let row = 0; row < rings.length; row++) {
      const [y, rx, rz, z, x = 0] = rings[row];
      const start = parts.length;
      for (let i = 0; i < sides; i++) {
        const angle = i * 2 * Math.PI / sides;
        positions.push(x + rx * Math.sin(angle), y, z + rz * Math.cos(angle));
        parts.push(part);
        if (row === 0) continue;
        const a = start + i;
        const b = start + (i + 1) % sides;
        indices.push(a - sides, b - sides, a);
        if (rx > 0) indices.push(b - sides, b, a);
      }
    }
  };

  profile(0, detailed ? 8 : 5, [
    [0.27, 0.203, 0.137, 0.039],
    [0.734, detailed ? 0.209 : 0.272, 0.145, 0.04],
    [0.86, 0.086, 0.07, 0.067],
  ]);
  profile(1, detailed ? 9 : 4, [
    [0.814, 0.085, 0.082, 0.07],
    [0.936, 0.127, 0.132, 0.091],
    [1.065, 0.123, 0.13, 0.083],
    [1.147, 0, 0, 0.083],
  ]);

  if (detailed) {
    for (const side of [-1, 1]) {
      profile(2, 5, [
        [0.387, 0.057, 0.051, 0.337, side * 0.135],
        [0.479, 0.076, 0.093, 0.125, side * 0.238],
        [0.74, 0.088, 0.104, 0.044, side * 0.204],
        [0.81, 0, 0, 0.056, side * 0.156],
      ]);
      profile(3, 5, [
        [0.018, 0.069, 0.085, 0.357, side * 0.138],
        [0.266, 0.091, 0.105, 0.353, side * 0.138],
        [0.355, 0.108, 0.254, 0.19, side * 0.117],
        [0.414, 0, 0, 0.16, side * 0.118],
      ]);
    }
    profile(4, 7, [
      [1.026, 0.135, 0.162, 0.13],
      [1.044, 0.129, 0.17, 0.132],
      [1.055, 0, 0, 0.106],
    ]);
    profile(5, 8, [
      [0.753, 0.219, 0.149, 0.042],
      [0.805, 0.191, 0.141, 0.061],
      [0.853, 0.106, 0.094, 0.061],
    ]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 1));
  geometry.computeVertexNormals();
  return geometry;
}
