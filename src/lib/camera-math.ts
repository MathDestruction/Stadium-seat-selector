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
  position: [-235, 138, -345],
  target: [12, 22, 42],
  fov: 49,
};

export const EXPLORE_POSE: CameraPose = {
  position: [-128, 118, -148],
  target: [0, 10, 0],
  fov: 44,
};

export const ZOOM_EXPLORE_THRESHOLD = 245;
export const ZOOM_LANDING_THRESHOLD = 280;

/**
 * Places camera cleanly in front of the focused section (~58-68m away inside the bowl)
 * looking squarely at its center so individual seats and rows are large and easy to click.
 */
export function getSectionFocusPose(section: SectionMeta): CameraPose {
  const cx = section.centerPos[0];
  const cy = section.centerPos[1];
  const cz = section.centerPos[2];
  const len = Math.hypot(cx, cz) || 1;
  // Inward radial unit vector pointing toward pitch center
  const inX = -cx / len;
  const inZ = -cz / len;
  // Stand ~54m in front of the section (closer for Lower, slightly wider for Upper)
  const standOff = section.tier === 0 ? 48 : section.tier === 1 ? 52 : 58;
  // Tangent offset gives a flattering slight 3/4 view across the rows
  const tanX = -inZ * 10;
  const tanZ = inX * 10;
  const camX = cx + inX * standOff + tanX;
  const camZ = cz + inZ * standOff + tanZ;
  const camY = Math.max(20, cy + (section.tier === 0 ? 15 : 13));

  return {
    position: [camX, camY, camZ],
    target: [cx, cy, cz],
    fov: 44,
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
