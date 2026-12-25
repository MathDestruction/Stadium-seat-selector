import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  EXPLORE_POSE,
  LANDING_POSE,
  ZOOM_EXPLORE_THRESHOLD,
  ZOOM_LANDING_THRESHOLD,
  evalFlightArc,
  evaluateFlight,
  getLandingPose,
  zoomDestination,
  getExplorePose,
  type CameraPose,
  getSeatedPovPose,
  getSectionFocusPose,
} from '@/lib/camera-math';
import { buildRowPlates } from '@/lib/seat-surfaces';
import { getStadiumDataset, stadiumRimHeight } from '@/lib/stadium-data';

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

function frameBounds(pose: CameraPose, aspect: number, points: number[][]) {
  const camera = new PerspectiveCamera(pose.fov, aspect, 0.4, 7500);
  camera.position.set(...pose.position);
  camera.lookAt(...pose.target);
  camera.updateMatrixWorld();
  let left = Infinity;
  let right = -Infinity;
  let top = -Infinity;
  let bottom = Infinity;
  for (const p of points) {
    const v = new Vector3().fromArray(p).project(camera);
    left = Math.min(left, v.x);
    right = Math.max(right, v.x);
    top = Math.max(top, v.y);
    bottom = Math.min(bottom, v.y);
  }
  return { width: (right - left) / 2, x: Math.max(right, -left), y: Math.max(top, -bottom) };
}

const sizes = [1440 / 900, 1280 / 720, 390 / 844, 320 / 700, 1, 2.1];
const dataset = getStadiumDataset();
const club = dataset.sections.find((s) => s.code === '201')!;
const rim = Array.from({length: 144}, (_, i) => {
  const a = i * Math.PI / 72;
  const curve = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), 2 / 2.32);
  return [122.7 * curve(Math.cos(a)), stadiumRimHeight(a), 141.7 * curve(Math.sin(a))];
});

describe('framing the stadium', () => {
  it('gives the shell and the focused club block most of the desktop width', () => {
    const points = dataset.seatsBySection.get(club.id)!.map(s => s.pos);
    for (const aspect of sizes.slice(0, 2)) {
      for (const width of [
        frameBounds(LANDING_POSE, aspect, rim).width,
        frameBounds(getSectionFocusPose(club, aspect), aspect, points).width,
      ]) {
        expect(width).toBeGreaterThan(0.55);
        expect(width).toBeLessThan(0.65);
      }
    }
  });

  it.each(sizes)('keeps the full roof and bowl on screen at aspect %s', aspect => {
    const hero = frameBounds(getLandingPose(aspect), aspect, rim);
    expect(hero.x).toBeLessThan(0.96);
    expect(hero.y).toBeLessThan(0.75);
    const explore = getExplorePose(aspect);
    const bowl = frameBounds(explore, aspect, dataset.seats.map(s => s.pos));
    expect(bowl.x).toBeLessThan(0.97);
    expect(bowl.y).toBeLessThan(0.88);
    expect(new Vector3(...explore.position).distanceTo(new Vector3(...explore.target))).toBeLessThan(ZOOM_LANDING_THRESHOLD);
  });

  it.each(sizes)('protects the outermost seats and labels for every block at aspect %s', aspect => {
    for (const section of dataset.sections) {
      const pose = getSectionFocusPose(section, aspect);
      const seats = dataset.seatsBySection.get(section.id)!;
      const points = seats.flatMap(({pos: [x,y,z]}) => [[x,y,z],[x,y+1.4,z]]);
      const b = frameBounds(pose, aspect, points);
      expect(b.x, section.code).toBeLessThan(0.94);
      expect(b.y, section.code).toBeLessThan(0.68);
    }
  });

  it('keeps the row numbers on both sides on a phone screen', () => {
    const aspect = 390 / 844;
    for (const section of dataset.sections) {
      const geometry = buildRowPlates(section);
      const { position } = geometry.attributes;
      const points = Array.from({ length: position.count }, (_, i) =>
        new Vector3().fromBufferAttribute(position, i).toArray());
      const b = frameBounds(getSectionFocusPose(section, aspect), aspect, points);
      expect(b.x, section.code).toBeLessThan(0.985);
      geometry.dispose();
    }
  });

  it('sweeps around at eye level instead of looking straight down on the way to the seat', () => {
    const from = getSectionFocusPose(club);
    const to = getSeatedPovPose(dataset.seatsBySection.get(club.id)![0]);
    for (const [a, b] of [[from, to], [to, from]]) {
      expect(evaluateFlight(a, b, 0, 4, true)).toEqual(a);
      expect(evaluateFlight(a, b, 1, 4, true)).toEqual(b);
      let previous: Vector3 | undefined;
      for (let i = 0; i <= 60; i++) {
        const pose = evaluateFlight(a, b, i / 60, 4, true);
        const look = new Vector3(...pose.target).sub(new Vector3(...pose.position)).normalize();
        expect(Math.abs(look.y)).toBeLessThan(0.6);
        if (previous) expect(look.angleTo(previous)).toBeLessThan(0.18);
        previous = look;
      }
    }
  });
});

it('keeps an even pan to and from near-side blocks, including opposite headings', () => {
  for (const aspect of [1.6, 390 / 844]) {
    const bowl = getExplorePose(aspect);
    for (const section of dataset.sections) {
      const close = getSectionFocusPose(section, aspect);
      for (const [a, b] of [[bowl, close], [close, bowl]]) {
        let last = 0, maxTurn = 0, steepest = 0;
        for (let i = 0; i <= 90; i++) {
          const pose = evaluateFlight(a, b, i / 90, 12, false);
          const look = new Vector3(...pose.target).sub(new Vector3(...pose.position)).normalize();
          const yaw = Math.atan2(look.x, look.z);
          if (i) maxTurn = Math.max(maxTurn, Math.abs(Math.atan2(Math.sin(yaw - last), Math.cos(yaw - last))));
          last = yaw;
          steepest = Math.max(steepest, Math.abs(look.y));
        }
        expect(maxTurn, section.code).toBeLessThan(Math.PI / 30);
        expect(steepest, section.code).toBeLessThan(Math.sin(82 * Math.PI / 180));
      }
    }
  }
});

it('only crosses between the aerial and bowl in the direction of a deliberate zoom', () => {
  expect(zoomDestination('landing', 251, 241)).toBe('explore');
  expect(zoomDestination('explore', 276, 289)).toBe('landing');
  // Taking over an unfinished flight with a pan should leave its stage intact.
  expect(zoomDestination('explore', 354, 354.00001)).toBeNull();
  expect(zoomDestination('landing', 218, 230)).toBeNull();
  expect(zoomDestination('explore', 342, 323)).toBeNull();
  expect(zoomDestination('section', 32, 31)).toBeNull();
});
