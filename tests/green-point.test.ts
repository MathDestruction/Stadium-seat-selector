import { describe, expect, it } from 'vitest';
import { buildArchitecturalBoxGeometry, buildOrganicTreeCanopyGeometry, buildPalmGeometry } from '@/lib/green-point-geometry';
import { createGreenPointLayout } from '@/lib/green-point';
import { coastlineZAtX } from '@/lib/procedural-textures';
import { inHarbour } from '@/lib/cape-terrain';

describe('Green Point precinct', () => {
  const { mouilleBuildings, hillsideBuildings, waterfrontBuildings, treePositions } = createGreenPointLayout();
  const buildings = [...mouilleBuildings, ...waterfrontBuildings, ...hillsideBuildings];
  const trees = [...treePositions.roundTrees, ...treePositions.palms];

  it('keeps large buildings back from the water and off the marina', () => {
    const overWater = buildings.filter(({ x, z, w, d }) => {
      const extent = Math.hypot(w, d) / 2;
      return z - extent <= coastlineZAtX(x) || inHarbour(x, z, extent);
    });
    expect(overWater.length).toBe(0);
  });

  it('leaves the stadium entrances and park sports grounds clear', () => {
    const obstacles = trees.filter(({ x, z }) =>
      (Math.abs(x) < 212 && Math.abs(z) < 38) ||
      (Math.abs(x) < 38 && Math.abs(z) < 222) ||
      Math.hypot((x + 485) / 52, (z - 142) / 42) < 1 ||
      (x > -810 && x < -716 && z > 128 && z < 194) ||
      inHarbour(x, z) || z < coastlineZAtX(x)
    );
    expect(obstacles.length).toBe(0);
  });

  it('keeps neighbouring homes on distinct plots', () => {
    const overlapping = hillsideBuildings.filter((a, i) => hillsideBuildings.some((b, j) =>
      i < j && Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 1 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 - 1
    ));
    expect(overlapping.length).toBe(0);
  });
});

describe('Green Point instanced geometry', () => {
  it('separates the house, terrace and high-rise wall textures while retaining a plain roof', () => {
    const ranges = [0, 1, 2].map((storeys) => {
      const geo = buildArchitecturalBoxGeometry(storeys);
      const { uv, normal } = geo.attributes;
      const wall = [];
      for (let i = 0; i < uv.count; i++) {
        if (normal.getY(i) > 0) expect(uv.getY(i)).toBeGreaterThan(0.86);
        if (normal.getY(i) === 0) wall.push(uv.getX(i));
      }
      geo.dispose();
      return { min: Math.min(...wall), max: Math.max(...wall) };
    });
    expect(ranges[0].max).toBeLessThan(ranges[1].min);
    expect(ranges[1].max).toBeLessThan(ranges[2].min);
    expect(ranges[2].max).toBeLessThanOrEqual(1);
  });

  it('keeps palms grounded and the entire urban canopy under the old triangle budget', () => {
    const palm = buildPalmGeometry();
    const crown = buildOrganicTreeCanopyGeometry();
    const { roundTrees, palms } = createGreenPointLayout().treePositions;
    palm.computeBoundingBox();
    expect(palm.boundingBox!.min.y).toBeLessThanOrEqual(0);
    const leaves = (crown.index?.count ?? crown.attributes.position.count) * roundTrees.length;
    const fronds = (palm.index?.count ?? palm.attributes.position.count) * palms.length;
    expect((leaves + fronds) / 3).toBeLessThan(240000);
    palm.dispose();
    crown.dispose();
  });
});
