import { describe, expect, it } from 'vitest';
import { buildCapeWheel, buildFreighter } from '@/lib/waterfront';

describe('landmarks seen on the bay orbit', () => {
  it('grounds the wheel on a quay and supports the central axle above the water', () => {
    const wheel = buildCapeWheel();
    const p = wheel.attributes.position;
    wheel.computeBoundingBox();
    expect(wheel.boundingBox!.min.y).toBeLessThan(-0.45);
    expect(wheel.boundingBox!.max.y).toBeGreaterThan(55);
    expect(wheel.boundingBox!.max.z).toBeGreaterThan(57);
    const axle = Array.from({ length: p.count }, (_, i) =>
      Math.hypot(p.getX(i), p.getY(i) - 31) < 2 && Math.abs(p.getZ(i)) >= 4);
    expect(axle.some(Boolean)).toBe(true);
    expect(wheel.attributes.color.count).toBe(p.count);
    expect(wheel.index!.count / 3).toBeLessThan(2500);
    wheel.dispose();
  });

  it('keeps the ship in the water with a narrower bow and a raised bridge aft', () => {
    const ship = buildFreighter();
    ship.computeBoundingBox();
    expect(ship.boundingBox!.min.y).toBeLessThan(-0.45);
    const p = ship.attributes.position;
    let bow = 0, beam = 0, bridge = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getX(i) > 70) bow = Math.max(bow, Math.abs(p.getZ(i)));
      if (Math.abs(p.getX(i)) < 20) beam = Math.max(beam, Math.abs(p.getZ(i)));
      if (p.getX(i) < -36) bridge = Math.max(bridge, p.getY(i));
    }
    expect(beam).toBeGreaterThan(10);
    expect(bow).toBeGreaterThan(0);
    expect(bow).toBeLessThan(beam * 0.5);
    expect(bridge).toBeGreaterThan(22);
    expect(ship.index!.count / 3).toBeLessThan(600);
    ship.dispose();
  });
});
