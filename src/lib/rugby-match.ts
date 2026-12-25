import { Vector3 } from 'three';

type Team = 'RSA' | 'NZL' | 'REF';
type Role = 'inside' | 'outside' | 'support' | 'runner' | 'ruck' | 'tackler' | 'cover' | 'referee';

// World X, Z and heading in degrees from +Z. The backs attack north (-Z)
// from a breakdown on the far side of halfway as seen from Section 201.
const LINEUP: readonly [Team, Role, number, number, number][] = [
  ['RSA', 'inside', 12, 3, 153],
  ['RSA', 'outside', 17, 3, 203],
  ['RSA', 'support', 8, 5.8, 158],
  ['RSA', 'runner', 23, 8, 194],
  ['RSA', 'runner', 29, 14, 199],
  ['RSA', 'runner', 21, 23, 188],
  ['RSA', 'runner', 3, 10, 141],
  ['RSA', 'runner', -2, 6, 121],
  ['RSA', 'ruck', -6, 5.4, 174],
  ['RSA', 'ruck', -7.4, 5.2, 151],
  ['RSA', 'ruck', -6.8, 6.7, 183],
  ['RSA', 'runner', -12, 7, 132],
  ['RSA', 'runner', -18, 9, 163],
  ['RSA', 'runner', -28, 14, 143],
  ['RSA', 'runner', -9, 23, 168],

  ['NZL', 'tackler', 12.3, -1.9, 9],
  ['NZL', 'tackler', 18.7, -3.5, -26],
  ['NZL', 'tackler', 7, -1.1, 26],
  ['NZL', 'cover', 25, -6, -38],
  ['NZL', 'cover', 30, -15, -21],
  ['NZL', 'cover', 15, -10, -7],
  ['NZL', 'cover', 4, -22, 21],
  ['NZL', 'tackler', 1.7, 0.6, 44],
  ['NZL', 'tackler', -2.5, 1.5, 57],
  ['NZL', 'ruck', -6.1, 3.8, -9],
  ['NZL', 'ruck', -7.6, 3.7, 17],
  ['NZL', 'tackler', -12, 0.7, 32],
  ['NZL', 'cover', -18, -1.7, 39],
  ['NZL', 'cover', -28, -6.3, 55],
  ['NZL', 'cover', -21, -18, 29],
  ['REF', 'referee', 1, 4.4, 103],
];

export interface RugbyPlayer {
  team: Team;
  role: Role;
  x: number;
  z: number;
  yaw: number;
  lean: number;
  stride: number;
  lift: number;
  hip: number;
  shoulderY: number;
  shoulderZ: number;
  grip: Vector3 | null;
}

export interface RugbyFrame {
  players: RugbyPlayer[];
  ball: Vector3;
}

export function createRugbyFrame(): RugbyFrame {
  const players = LINEUP.map(([team, role]) => ({
    team, role, x: 0, z: 0, yaw: 0, lean: 0, stride: 0, lift: 0,
    hip: 0, shoulderY: 0, shoulderZ: 0,
    grip: role === 'inside' || role === 'outside' ? new Vector3() : null,
  }));
  const frame = { players, ball: new Vector3() };
  sampleRugbyPhase(frame, 0);
  return frame;
}

export const HAND_REACH = 0.31;
export const HAND_DROP = 0.21;

/** A two-way switch. Each passer advances, draws a tackler and releases
 * backwards to the other centre, then drops into support for the return. */
export function sampleRugbyPhase(frame: RugbyFrame, seconds: number): void {
  const halfCycle = 3.5;
  const phase = ((seconds - 0.85) * Math.PI) / halfCycle;
  const advance = Math.cos(phase);
  const cut = Math.sin(phase);
  for (let i = 0; i < frame.players.length; i++) {
    const p = frame.players[i];
    const [, role, x, z, heading] = LINEUP[i];
    const ruck = role === 'ruck';
    const tackle = role === 'tackler';
    const lane = role === 'outside' || x > 15 ? -1 : 1;
    const step = 6 * phase + i * 2.17;
    const weight = Math.sin(2 * phase + i * 1.4);
    const pace = p.grip ? 1 : role === 'support' ? 0.8 : tackle ? 0.63 : 0.32;

    p.x = x + (ruck ? 0 : 0.56 * pace * cut);
    p.z = z - (ruck ? 0.08 : p.grip ? 1.8 : 0.95 * pace) * advance * lane;
    p.yaw = (heading * Math.PI) / 180 + (p.grip ? -0.24 * lane * Math.cos(2 * phase) : weight * 0.1);
    p.lean = (ruck ? 1.04 : tackle ? 0.52 : role === 'referee' ? 0.14 : 0.32) + weight * 0.09;
    p.stride = ruck ? 0.34 : pace * 0.36 * Math.sin(step) + (tackle ? 0.12 : 0);
    p.lift = ruck ? 0 : pace * Math.cos(step) * 0.18;
    p.hip = 0.96 - p.lean * 0.2 + Math.abs(p.lift) * 0.18;
    p.shoulderY = p.hip + 0.57 * Math.cos(p.lean);
    p.shoulderZ = 0.57 * Math.sin(p.lean);
    if (p.grip) {
      const reach = p.shoulderZ + HAND_REACH;
      p.grip.set(p.x + Math.sin(p.yaw) * reach, p.shoulderY - HAND_DROP, p.z + Math.cos(p.yaw) * reach);
    }
  }

  const inside = frame.players[0].grip!;
  const outside = frame.players[1].grip!;
  const pass = (seconds + halfCycle - 0.6) / halfCycle;
  const toOutside = Math.floor(pass) % 2 === 1;
  const u = Math.min(1, (pass % 1) * halfCycle / 0.5);
  frame.ball.lerpVectors(toOutside ? inside : outside, toOutside ? outside : inside, u);
  frame.ball.y += 4 * 0.31 * u * (1 - u);
}
