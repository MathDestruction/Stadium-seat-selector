import { describe, expect, it } from 'vitest';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { getSectionFocusPose } from '@/lib/camera-math';
import { getStadiumDataset, TIER_SPECS } from '@/lib/stadium-data';
import { groupsForMarkers } from '@/lib/seat-labels';
import { buildPickSurface, buildTierSteps } from '@/lib/seat-surfaces';

const { sections, seatsBySection } = getStadiumDataset();
const club = sections[28];
const material = new MeshBasicMaterial({side: DoubleSide});

describe('visible, continuous targets', () => {
  it('lets the gaps between individual seats select the right curved block', () => {
    const { geometry, faceIds } = buildPickSurface(sections);
    const mesh = new Mesh(geometry, material);
    for (const section of sections) {
      const ray = new Raycaster(new Vector3(...section.centerPos).setY(140), new Vector3(0, -1, 0));
      const [hit] = ray.intersectObject(mesh);
      expect(faceIds[hit.faceIndex!]).toBe(section.id);
    }
    geometry.dispose();
  });

  it('picks actual row corners and centres in every tier and stand', () => {
    for (const section of sections) {
      const seats = seatsBySection.get(section.id)!;
      const { geometry, faceIds } = buildPickSurface([section], seats);
      const mesh = new Mesh(geometry, material);
      const source = new Vector3(...getSectionFocusPose(section).position);
      for (const index of [0, section.seatsPerRow - 1, Math.floor(seats.length / 2), seats.length - 1]) {
        const seat = seats[index];
        const aim = new Vector3(...seat.pos);
        aim.y += 0.42;
        const [hit] = new Raycaster(source, aim.sub(source).normalize()).intersectObject(mesh);
        expect(faceIds[hit.faceIndex!]).toBe(seat.id);
      }
      geometry.dispose();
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
