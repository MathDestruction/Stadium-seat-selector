import { describe, expect, it } from 'vitest';
import {
  EXPLORE_POSE,
  LANDING_POSE,
  ZOOM_EXPLORE_THRESHOLD,
  ZOOM_LANDING_THRESHOLD,
  evalFlightArc,
  getSeatedPovPose,
  getSectionFocusPose,
} from '@/lib/camera-math';
import { getStadiumDataset } from '@/lib/stadium-data';

describe('camera-math', () => {
  it('positions landing pose to the NW so Table Mountain (+Z) sits behind the stadium', () => {
    expect(LANDING_POSE.position[0]).toBeLessThan(0);
    expect(LANDING_POSE.position[2]).toBeLessThan(0);
    expect(LANDING_POSE.position[1]).toBeGreaterThan(100);
    expect(ZOOM_EXPLORE_THRESHOLD).toBeLessThan(ZOOM_LANDING_THRESHOLD);
    expect(
      Math.hypot(EXPLORE_POSE.position[0], EXPLORE_POSE.position[1], EXPLORE_POSE.position[2])
    ).toBeLessThan(
      Math.hypot(LANDING_POSE.position[0], LANDING_POSE.position[1], LANDING_POSE.position[2])
    );
  });

  it('computes safe elevated section focus poses across all tiers', () => {
    const { sections } = getStadiumDataset();
    for (const sec of sections) {
      const pose = getSectionFocusPose(sec);
      expect(pose.position[1]).toBeGreaterThanOrEqual(20);
      expect(pose.target).toEqual(sec.centerPos);
      // Camera must stand closer to pitch center than the section it looks at
      const camRad = Math.hypot(pose.position[0], pose.position[2]);
      const secRad = Math.hypot(sec.centerPos[0], sec.centerPos[2]);
      expect(camRad).toBeLessThan(secRad);
    }
  });

  it('elevates seated POV camera to +1.15m eye height facing pitch center', () => {
    const { seats } = getStadiumDataset();
    const seat = seats[100];
    const pose = getSeatedPovPose(seat);
    expect(pose.position[0]).toBeCloseTo(seat.pos[0], 4);
    expect(pose.position[1]).toBeCloseTo(seat.pos[1] + 1.15, 4);
    expect(pose.position[2]).toBeCloseTo(seat.pos[2], 4);
    expect(pose.target[0]).toBe(0);
    expect(pose.target[2]).toBe(0);
  });

  it('evaluates flight arc with exact endpoints and lifted midpoint', () => {
    const start: [number, number, number] = [-100, 40, -100];
    const end: [number, number, number] = [100, 40, 100];
    expect(evalFlightArc(start, end, 0, 24)).toEqual(start);
    expect(evalFlightArc(start, end, 1, 24)).toEqual(end);
    const mid = evalFlightArc(start, end, 0.5, 24);
    expect(mid[1]).toBeGreaterThan(40);
    expect(mid[0]).toBeCloseTo(0, 3);
    expect(mid[2]).toBeCloseTo(0, 3);
  });
});
