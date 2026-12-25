import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { getLandingPose } from '@/lib/camera-math';
import {
  buildAtlanticGeometry,
  buildCapeMountainRangeGeometry,
  buildPrecinctGroundGeometry,
  hillsideHeightAtZ,
} from '@/lib/cape-terrain';
import { coastlineZAtX } from '@/lib/procedural-textures';

describe('Cape Town waterfront', () => {
  it('carries the coastal promenade through the headland without steps in the shoreline', () => {
    let largestStep = 0;
    for (let x = -1600; x < 1600; x += 1) {
      largestStep = Math.max(largestStep, Math.abs(coastlineZAtX(x + 1) - coastlineZAtX(x)));
    }
    expect(largestStep).toBeLessThan(1);
    expect(coastlineZAtX(-450)).toBeLessThan(coastlineZAtX(-1050));
    expect(coastlineZAtX(305)).toBeGreaterThan(coastlineZAtX(140));
  });

  it('keeps the promenade ashore and extends the sides of the ground beyond the visible bay', () => {
    const ground = buildPrecinctGroundGeometry();
    const p = ground.attributes.position;
    let dryPoints = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const inland = p.getZ(i) - coastlineZAtX(x);
      if (x < 0 && x > -1200 && inland > 6 && inland < 22 && p.getY(i) >= 0) dryPoints++;
    }
    ground.computeBoundingBox();
    expect(dryPoints).toBeGreaterThan(65);
    // A 420 m orbit approaching either side must see haze before the mesh ends.
    expect(ground.boundingBox!.min.x).toBeLessThan(-2100);
    expect(ground.boundingBox!.max.x).toBeGreaterThan(2100);
    ground.dispose();
  });

  it('keeps the surf depth aligned to the waterline across the bay', () => {
    const ocean = buildAtlanticGeometry();
    const ground = buildPrecinctGroundGeometry();
    const { position, shoreZ } = ocean.attributes;
    const land = ground.attributes.position;
    const shore = new Map<number, number>();
    for (let i = 0; i < land.count; i++) {
      if (Math.abs(land.getY(i) + 0.45) < 0.01) shore.set(land.getX(i), land.getZ(i));
    }
    expect(shoreZ).toBeDefined();
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      if (shore.has(x)) expect(shoreZ.getX(i)).toBeCloseTo(shore.get(x)!, 3);
      shore.delete(x);
    }
    expect(shore.size).toBe(0);
    ground.dispose();
    ocean.dispose();
  });
});

describe('Cape Town skyline', () => {
  it('projects a level tabletop below the sky, separated from Devil’s Peak by a saddle', () => {
    const range = buildCapeMountainRangeGeometry();
    const vertices = range.attributes.position;
    const summit = (x: number) => {
      let highest = -Infinity;
      for (let i = 0; i < vertices.count; i++) {
        if (Math.abs(vertices.getX(i) - x) < 15) highest = Math.max(highest, vertices.getY(i));
      }
      return highest;
    };
    const pose = getLandingPose(1.6);
    const camera = new THREE.PerspectiveCamera(pose.fov, 1.6, 0.4, 7500);
    camera.position.set(...pose.position);
    camera.lookAt(...pose.target);
    camera.updateMatrixWorld();
    const p = new THREE.Vector3();
    let top = -Infinity;
    for (let i = 0; i < vertices.count; i++) {
      p.fromBufferAttribute(vertices, i).project(camera);
      if (Math.abs(p.x) <= 1 && Math.abs(p.z) <= 1) top = Math.max(top, p.y);
    }
    // Leave the top of the screen clear for the match and party controls.
    expect((1 - top) / 2).toBeGreaterThan(0.11);
    expect((1 - top) / 2).toBeLessThan(0.18);
    const plateau = [50, 255, 490, 720, 900].map(summit);
    expect(Math.max(...plateau) - Math.min(...plateau)).toBeLessThan(10);
    expect(summit(1150) + 30).toBeLessThan(summit(1430));
    expect(summit(1430)).toBeLessThan(Math.min(...plateau));
    range.dispose();
  });

  it('keeps the mountain skirt clear of the urban terrain to prevent depth flicker', () => {
    const range = buildCapeMountainRangeGeometry();
    const p = range.attributes.position;
    let coincident = 0;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getY(i) - hillsideHeightAtZ(p.getX(i), p.getZ(i))) < 0.05) coincident++;
    }
    expect(coincident / p.count).toBeLessThan(0.005);
    range.dispose();
  });
});
