import { MathUtils, Vector3 } from 'three';
import { rowPlateCorners } from './seat-surfaces';
import { getStadiumDataset } from './stadium-data';
import type { CameraStage, SeatMeta, SectionMeta } from '@/types/stadium';

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

// Keep the skyline above the saddle roof. The landing lens is 37° at 16:10.
export const LANDING_POSE: CameraPose = {
  position: [-120, 125, -378],
  target: [3, 51, -3],
  fov: 37,
};

export const EXPLORE_POSE: CameraPose = {
  position: [-155, 184, -68],
  target: [-7, 1, -3],
  fov: 47,
};

export const ZOOM_EXPLORE_THRESHOLD = 245;
export const ZOOM_LANDING_THRESHOLD = 280;

// A drag can interrupt a flight on either side of the zoom thresholds. Only
// switch stages when the user moves toward the destination, ignoring roundoff.
export function zoomDestination(stage: CameraStage, before: number, after: number) {
  if (stage === 'landing' && after < ZOOM_EXPLORE_THRESHOLD && after < before - 0.001) return 'explore';
  if (stage === 'explore' && after > ZOOM_LANDING_THRESHOLD && after > before + 0.001) return 'landing';
  return null;
}

// Constrain the horizontal field as screens narrow, without changing the
// orbit radius (it controls switching between the two stadium stages).
function fitLens(pose: CameraPose, aspect: number, minHalfWidth: number) {
  const half = Math.tan(MathUtils.degToRad(pose.fov / 2));
  const tan = Math.max(half, minHalfWidth / Math.max(aspect, 0.1));
  return { ...pose, fov: MathUtils.radToDeg(2 * Math.atan(tan)) };
}

export function getLandingPose(aspect: number): CameraPose {
  // A higher vantage shows more of the roof in portrait.
  const portrait = MathUtils.smoothstep(1 - aspect, 0, 0.55);
  const pose: CameraPose = {
    position: [
      MathUtils.lerp(LANDING_POSE.position[0], -235, portrait),
      MathUtils.lerp(LANDING_POSE.position[1], 203, portrait),
      MathUtils.lerp(LANDING_POSE.position[2], -345, portrait),
    ],
    target: [3, MathUtils.lerp(LANDING_POSE.target[1], 8, portrait), -3],
    fov: LANDING_POSE.fov,
  };
  return fitLens(pose, aspect, Math.max(0.37, Math.min(0.6, aspect / 3)));
}

export function getExplorePose(aspect: number): CameraPose {
  // Turn the long axis up the screen in portrait.
  const t = MathUtils.smoothstep(1.35 - aspect, 0, 0.7);
  const pose: CameraPose = {
    position: [-155 + 135 * t, 184 + 36 * t, -68 - 57 * t],
    target: [-7 + 6 * t, 1, -3 - 3 * t],
    fov: EXPLORE_POSE.fov,
  };
  return fitLens(pose, aspect, 0.6 - 0.1 * t);
}

/**
 * Face the actual row chord. The side and end blocks have different widths
 * and depths, so a fixed distance or lens won't give a consistent close-up.
 */
export function getSectionFocusPose(section: SectionMeta, aspect = 1.6): CameraPose {
  const seats = getStadiumDataset().seatsBySection.get(section.id)!;
  const middle = Math.floor(section.rows / 2) * section.seatsPerRow;
  const start = seats[middle].pos;
  const end = seats[middle + section.seatsPerRow - 1].pos;
  const along = new Vector3(...end).sub(new Vector3(...start));
  const width = along.length();
  along.normalize();
  const center = new Vector3(...section.centerPos);
  const position = center.clone()
    .addScaledVector(new Vector3(-along.z, 0, along.x), Math.max(23, width * 1.17))
    .addScaledVector(along, -width * 0.12);
  position.y = Math.max(20, center.y + 11);
  const forward = center.clone().sub(position).normalize();
  const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(right, forward);
  const relative = new Vector3();
  let left = 0, rightmost = 0, vertical = 0;
  // Evaluate chair bases and the space above their backs for the selection pins.
  for (const seat of seats) {
    for (const height of [0, 1.4]) {
      relative.set(...seat.pos).sub(position);
      relative.y += height;
      const depth = relative.dot(forward);
      const x = relative.dot(right) / depth;
      left = Math.min(left, x);
      rightmost = Math.max(rightmost, x);
      vertical = Math.max(vertical, Math.abs(relative.dot(up)) / depth);
    }
  }
  const widthFraction = MathUtils.lerp(0.84, 0.6, MathUtils.smoothstep(aspect, 0.65, 1.55));
  // The stair edges are straight. Their projected extrema are at the top and
  // bottom, including when a short phone screen is framing a tall block.
  let aisle = 0;
  for (const row of [0, section.rows - 1]) {
    for (const corner of rowPlateCorners(section, row)) {
      relative.set(...corner).sub(position);
      aisle = Math.max(aisle, Math.abs(relative.dot(right) / relative.dot(forward)));
    }
  }
  const horizontal = Math.max(
    (rightmost - left) / (2 * widthFraction), -left / 0.9, rightmost / 0.9, aisle / 0.968
  );
  const tangent = Math.max(horizontal / Math.max(0.1, aspect), vertical / 0.61);
  return {
    position: position.toArray(),
    target: section.centerPos,
    fov: MathUtils.radToDeg(2 * Math.atan(tangent)),
  };
}

/**
 * First-person seated POV facing the rugby center spot at eye height (+1.15m above seat floor).
 */
export function getSeatedPovPose(seat: SeatMeta): CameraPose {
  return {
    position: [seat.pos[0], seat.pos[1] + 1.15, seat.pos[2]],
    target: [0, 1.5, 0],
    fov: 56,
  };
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Smooth cubic-eased quadratic Bezier camera flight arc lifted upward to clear bowl rims cleanly.
 */
export function evalFlightArc(
  from: [number, number, number],
  to: [number, number, number],
  t: number,
  arcLift = 22
): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  const u = easeInOutCubic(clamped);
  const inv = 1 - u;

  const ctrlX = (from[0] + to[0]) * 0.5;
  const ctrlY = Math.max(from[1], to[1]) + arcLift;
  const ctrlZ = (from[2] + to[2]) * 0.5;

  return [
    inv * inv * from[0] + 2 * inv * u * ctrlX + u * u * to[0],
    inv * inv * from[1] + 2 * inv * u * ctrlY + u * u * to[1],
    inv * inv * from[2] + 2 * inv * u * ctrlZ + u * u * to[2],
  ];
}

/**
 * A row faces the opposite way to a spectator. Interpolating two targets
 * directly in that turn makes the lens dive towards the floor, then flip.
 * Rotate around the horizon instead, keeping the pitch in view.
 */
export function evaluateFlight(
  from: CameraPose, to: CameraPose, t: number, lift: number, turn: boolean
): CameraPose {
  if (t <= 0) return from;
  if (t >= 1) return to;
  const position = evalFlightArc(from.position, to.position, t, lift);
  const u = easeInOutCubic(t);
  const fov = MathUtils.lerp(from.fov, to.fov, u);

  const a = new Vector3(...from.target).sub(new Vector3(...from.position));
  const b = new Vector3(...to.target).sub(new Vector3(...to.position));
  const yawA = Math.atan2(a.x, a.z);
  const change = Math.atan2(b.x, b.z) - yawA;
  const pan = MathUtils.smoothstep(t, 0, 1);
  const yaw = yawA + Math.atan2(Math.sin(change), Math.cos(change)) * pan;
  const target = evalFlightArc(from.target, to.target, t, 0);
  // For overhead moves keep the target near the bowl, but never cross the
  // optical axis. Facing straight down would flip the horizon in a single frame.
  const distance = turn
    ? MathUtils.lerp(Math.hypot(a.x, a.z), Math.hypot(b.x, b.z), pan)
    : Math.max(Math.hypot(target[0] - position[0], target[2] - position[2]),
        Math.abs(target[1] - position[1]) * 0.18);
  target[0] = position[0] + Math.sin(yaw) * distance;
  target[2] = position[2] + Math.cos(yaw) * distance;
  if (turn) target[1] = position[1] + MathUtils.lerp(a.y, b.y, pan);
  return { position, target, fov };
}
