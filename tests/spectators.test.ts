import { describe, expect, it } from 'vitest';
import { getStadiumDataset } from '@/lib/stadium-data';
import { buildSpectatorGeometry, getSpectatorLayout } from '@/lib/spectators';

const { seatMap, seats } = getStadiumDataset();
const sold = seats.filter((seat) => !seat.available);

describe('spectator placement', () => {
  it('leaves the section map and the entire focused block free of spectators', () => {
    const map = getSpectatorLayout('explore', null, null);
    expect(map.far.length + map.near.length).toBe(0);
    const focus = getSpectatorLayout('section', 29, 7561);
    expect(focus.near).toHaveLength(0);
    expect(focus.far.length).toBeGreaterThan(0);
    expect(focus.far.some((seat) => seat.sectionId === 29 || seat.available)).toBe(false);
  });

  it('uses only distant models for the arrival view', () => {
    const arrival = getSpectatorLayout('landing', null, null);
    expect(arrival.near).toHaveLength(0);
    expect(arrival.far.length).toBe(sold.length);
  });

  it.each([7561, 1, 20134])('reserves nearby detail for occupied seats around seat %i', (id) => {
    const eye = seatMap.get(id)!;
    const { near, far } = getSpectatorLayout('seated', eye.sectionId, id);
    expect(near.length).toBeGreaterThan(0);
    expect(near.length).toBeLessThan(sold.length * 0.05);
    const distance = ({ pos }: typeof eye) => Math.hypot(
      pos[0] - eye.pos[0], pos[1] - eye.pos[1], pos[2] - eye.pos[2]
    );
    expect(Math.min(...near.map(distance))).toBeGreaterThanOrEqual(1.5);
    expect(Math.max(...near.map(distance))).toBeLessThan(18);
    expect(Math.min(...far.map(distance))).toBeGreaterThan(10);
    const visible = [...near, ...far];
    expect(visible.every((seat) => !seat.available)).toBe(true);
    expect(new Set(visible).size).toBe(visible.length);
    expect(visible.length).toBeGreaterThan(sold.length - 24);
  });
});

it('keeps the seated silhouettes within chair width and saves detail for the nearest rows', () => {
  const far = buildSpectatorGeometry(false);
  const near = buildSpectatorGeometry(true);
  for (const geometry of [far, near]) {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    expect(max.x - min.x).toBeLessThan(0.8);
    expect(max.y).toBeGreaterThan(1);
    expect(max.y).toBeLessThan(1.3);
    const { position, normal } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      if (position.getZ(i) > 0.12 && position.getY(i) > 0.88 && position.getY(i) < 1.01) {
        expect(normal.getZ(i)).toBeGreaterThan(0);
      }
    }
  }
  expect(far.index!.count / 3).toBeLessThan(50);
  expect(near.index!.count).toBeGreaterThan(far.index!.count);
  far.dispose();
  near.dispose();
});
