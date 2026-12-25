import { describe, expect, it } from 'vitest';
import { createRugbyFrame, sampleRugbyPhase } from '@/lib/rugby-match';
import { PITCH_DIMS } from '@/lib/stadium-data';

describe('Test match', () => {
  it('keeps two full sides and a referee inside the field without colliding', () => {
    const frame = createRugbyFrame();
    expect(frame.players.filter((p) => p.team === 'RSA')).toHaveLength(15);
    expect(frame.players.filter((p) => p.team === 'NZL')).toHaveLength(15);
    expect(frame.players.filter((p) => p.team === 'REF')).toHaveLength(1);
    let minDistance = Infinity;
    let maxX = 0;
    let maxZ = 0;
    for (let step = 0; step <= 240; step++) {
      sampleRugbyPhase(frame, step / 20);
      frame.players.forEach((p, index) => {
        maxX = Math.max(maxX, Math.abs(p.x));
        maxZ = Math.max(maxZ, Math.abs(p.z));
        for (let i = 0; i < index; i++) {
          const q = frame.players[i];
          minDistance = Math.min(minDistance, Math.hypot(p.x - q.x, p.z - q.z));
        }
      });
    }
    expect(maxX).toBeLessThan(PITCH_DIMS.width / 2 - 1);
    expect(maxZ).toBeLessThan(PITCH_DIMS.playLength / 2 - 1);
    expect(minDistance).toBeGreaterThan(0.9);
  });

  it('opens with two close passing options behind the ball and a defender closing down', () => {
    const { players, ball } = createRugbyFrame();
    const carrier = players.find((p) => p.grip?.distanceTo(ball) === 0)!;
    expect(carrier.team).toBe('RSA');
    expect(Math.cos(carrier.yaw)).toBeLessThan(-0.5);
    const nearby = players.filter((p) => Math.hypot(p.x - carrier.x, p.z - carrier.z) < 7);
    expect(nearby.filter((p) => p.team === 'RSA' && p.z > carrier.z)).toHaveLength(2);
    expect(nearby.some((p) => p.team === 'NZL' && p.z < carrier.z && Math.cos(p.yaw) > 0.5)).toBe(true);
  });

  it('moves the ball continuously from hand to hand, passing backwards', () => {
    const frame = createRugbyFrame();
    const previous = frame.ball.clone();
    const handlers = new Set<number>();
    let longestStep = 0;
    let passes = 0;
    let inFlight = false;
    for (let step = 0; step <= 600; step++) {
      sampleRugbyPhase(frame, step / 60);
      longestStep = Math.max(longestStep, previous.distanceTo(frame.ball));
      const holder = frame.players.findIndex((p) => p.grip && p.grip.distanceTo(frame.ball) < 0.001);
      if (holder === -1) {
        if (!inFlight) passes++;
        expect(frame.ball.z).toBeGreaterThan(previous.z);
        expect(frame.ball.y).toBeGreaterThan(0.9);
      } else {
        handlers.add(holder);
        expect(frame.players[holder].team).toBe('RSA');
      }
      inFlight = holder === -1;
      previous.copy(frame.ball);
    }
    expect(longestStep).toBeLessThan(0.3);
    expect(handlers.size).toBe(2);
    expect(passes).toBeGreaterThanOrEqual(2);
  });
});
