import type { SeatMeta, SectionMeta } from '@/types/stadium';

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

/**
 * Establishing NW hero shot showing Cape Town Stadium centered,
 * framed by Signal Hill/Lion's Head (-X/+Z) and Table Mountain (+Z) behind.
 */
export const LANDING_POSE: CameraPose = {
  position: [-215, 138, -250],
  target: [0, 14, 0],
  fov: 44,
};

export const EXPLORE_POSE: CameraPose = {
  position: [-140, 118, -162],
  target: [0, 8, 0],
  fov: 44,
};

export const ZOOM_EXPLORE_THRESHOLD = 250;
export const ZOOM_LANDING_THRESHOLD = 285;

/**
 * Places camera inside/above the opposite bowl side looking squarely at the focused section.
 */
export function getSectionFocusPose(section: SectionMeta): CameraPose {
  const oppositeAngle = section.midAngle + Math.PI;
  const rx = 56;
  const rz = 68;
  const camX = rx * Math.cos(oppositeAngle);
  const camZ = rz * Math.sin(oppositeAngle);
  const camY = Math.max(24, section.centerPos[1] + (section.tier === 0 ? 22 : section.tier === 1 ? 18 : 16));

  return {
    position: [camX, camY, camZ],
    target: [section.centerPos[0], section.centerPos[1], section.centerPos[2]],
    fov: 42,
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
