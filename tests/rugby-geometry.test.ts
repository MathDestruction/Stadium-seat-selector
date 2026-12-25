import { Box3, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createPitchFixtures, createRugbyFigures } from '@/lib/rugby-geometry';
import { createRugbyFrame, sampleRugbyPhase } from '@/lib/rugby-match';

describe('match models', () => {
  it('shows upright, front-facing LED panels from the stands and field on all four sides', () => {
    const fixtures = createPitchFixtures();
    const material = new MeshBasicMaterial();
    const boards = new Mesh(fixtures.boards, material);
    const frame = new Mesh(fixtures.frame, material);
    const ray = new Raycaster();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (const sign of [-1, 1]) {
        const shoot = (y: number) => {
          ray.set(new Vector3(sign > 0 ? 0 : dx * 72, y, sign > 0 ? 0 : dz * 72),
            new Vector3(dx * sign, 0, dz * sign));
          return ray.intersectObjects([boards, frame])[0];
        };
        const low = shoot(0.2);
        const high = shoot(1.1);
        expect(low.object).toBe(boards);
        expect(high.object).toBe(boards);
        expect(low.uv!.y).toBeLessThan(high.uv!.y);
      }
    }
    material.dispose();
    Object.values(fixtures).forEach((geometry) => geometry.dispose());
  });

  it('keeps the animated bodies grounded and within human scale throughout a pass', () => {
    const frame = createRugbyFrame();
    const figures = createRugbyFigures(frame);
    const bounds = new Box3();
    for (let i = 0; i <= 20; i++) {
      sampleRugbyPhase(frame, i * 0.1);
      figures.update();
      bounds.makeEmpty();
      for (const batch of figures.bodies) {
        batch.computeBoundingBox();
        bounds.union(batch.boundingBox!);
        expect(batch.count).toBeLessThanOrEqual(batch.instanceMatrix.count);
      }
      expect(bounds.min.y).toBeCloseTo(0, 1);
      expect(bounds.max.y).toBeGreaterThan(1.7);
      expect(bounds.max.y).toBeLessThan(2.05);
    }
    figures.dispose();
  });
});
