import { describe, expect, it } from 'vitest';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { getExplorePose, getSectionFocusPose } from '@/lib/camera-math';
import { getStadiumDataset, TIER_SPECS } from '@/lib/stadium-data';
import { groupsForMarkers } from '@/lib/seat-labels';
import { buildPickSurface, buildRowPlates, buildTierFront, buildTierSteps } from '@/lib/seat-surfaces';

const { sections, seatsBySection } = getStadiumDataset();
const club = sections[28];
const material = new MeshBasicMaterial({side: DoubleSide});

describe('visible, continuous targets', () => {
  it('lets the gaps between individual seats select the right curved block', () => {
    const { geometry, faceIds } = buildPickSurface(sections);
    const mesh = new Mesh(geometry, material);
    for (const aspect of [1.6, 16 / 9, 390 / 844, 320 / 568, 4 / 3, 844 / 390]) {
      const origin = new Vector3(...getExplorePose(aspect).position);
      for (const section of sections) {
        const point = new Vector3(...section.centerPos);
        point.y += 0.93;
        const ray = new Raycaster(origin, point.sub(origin).normalize());
        const [hit] = ray.intersectObject(mesh);
        expect(faceIds[hit.faceIndex!], section.code).toBe(section.id);
      }
    }
    geometry.dispose();
  });

  it('maps every chair centre to the same ID from the focused camera', () => {
    const ray = new Raycaster();
    const aim = new Vector3();
    for (const section of sections) {
      const seats = seatsBySection.get(section.id)!;
      const { geometry, faceIds } = buildPickSurface([section], seats);
      const mesh = new Mesh(geometry, material);
      const source = new Vector3(...getSectionFocusPose(section).position);
      const misses = seats.filter(seat => {
        aim.set(...seat.pos);
        aim.y += 0.42;
        ray.set(source, aim.sub(source).normalize());
        const [hit] = ray.intersectObject(mesh);
        return !hit || faceIds[hit.faceIndex!] !== seat.id;
      });
      geometry.dispose();
      expect(misses.map(seat => seat.id), section.code).toEqual([]);
    }
  });

  it('grounds the first, middle and last chair on a level tread', () => {
    for (const spec of TIER_SPECS) {
      const geometry = buildTierSteps(spec);
      const mesh = new Mesh(geometry, material);
      for (const section of sections.filter(s => s.tier === spec.id)) {
        const seats = seatsBySection.get(section.id)!;
        for (const index of [0, Math.floor(seats.length / 2), seats.length - 1]) {
          const [x, y, z] = seats[index].pos;
          const [hit] = new Raycaster(new Vector3(x, y + 0.2, z), new Vector3(0, -1, 0)).intersectObject(mesh);
          expect(hit.point.y).toBeCloseTo(y, 2);
        }
      }
      geometry.dispose();
    }
  });

  it('labels actual seat numbers in contiguous runs and separates split rows', () => {
    const chairs = seatsBySection.get(club.id)!;
    const selection = [chairs[4], chairs[0], chairs[1], chairs[club.seatsPerRow]];
    expect(groupsForMarkers(selection).map(group => group.map(s => s.seatNumber))).toEqual([[1, 2], [5], [1]]);
    expect(selection[0].seatNumber).toBe(5);
  });
});

describe('orientation within the bowl', () => {
  it('fills both concourse gaps between each top landing and the fascia above', () => {
    for (const tier of [0, 1] as const) {
      const front = buildTierFront(tier);
      const lower = TIER_SPECS[tier];
      const upper = TIER_SPECS[tier + 1];
      front.computeBoundingBox();
      expect(front.boundingBox!.min.y).toBeCloseTo(lower.baseY + (lower.maxRows - 1) * lower.rise, 2);
      expect(front.boundingBox!.max.y).toBeCloseTo(upper.baseY - 1.9, 2);
      expect(front.attributes.uv.getX(front.attributes.uv.count - 1)).toBe(lower.sectionCount);
      front.dispose();
    }
  });

  it('numbers both aisles for every visible row without covering a seat', () => {
    for (const section of sections) {
      const geometry = buildRowPlates(section);
      const positions = geometry.attributes.position;
      expect(positions.count).toBe(2 * section.rows * 4);
      const seats = seatsBySection.get(section.id)!;
      for (let r = 0; r < section.rows; r++) {
        for (const side of [0, 1]) {
          const seat = seats[r * section.seatsPerRow + (side ? section.seatsPerRow - 1 : 0)];
          const i = (r * 2 + side) * 4;
          const center = new Vector3().fromBufferAttribute(positions, i)
            .lerp(new Vector3().fromBufferAttribute(positions, i + 3), 0.5);
          expect(Math.hypot(center.x - seat.pos[0], center.z - seat.pos[2])).toBeGreaterThan(0.76);
          expect(center.y).toBeGreaterThan(seat.pos[1]);
          expect(center.y).toBeLessThan(seat.pos[1] + 0.5);
        }
      }
      geometry.dispose();
    }
  });
});
