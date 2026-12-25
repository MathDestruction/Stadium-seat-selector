import { expect, it } from 'vitest';
import { describeSelection, selectionMarkers, tooltipPosition } from '@/lib/seat-labels';
import { getStadiumDataset } from '@/lib/stadium-data';

const club = getStadiumDataset().seatsBySection.get(29)!;

it('shows actual row and seats even when the first seat is not number one', () => {
  expect(describeSelection([club[5]])).toBe('Row 1 · Seat 6');
  expect(describeSelection([club[6], club[5]])).toBe('Row 1 · Seats 6–7');
  expect(describeSelection([club[2], club[4]])).toBe('Row 1 · Seats 3, 5');
  const length = club.filter(seat => seat.row === 1).length;
  expect(describeSelection([club[length + 3], club[1]])).toBe('R1 · 2  /  R2 · 4');
});

it('keeps the entire tip in the viewport without covering the cursor', () => {
  for (const [width, height] of [[1440, 900], [320, 580], [390, 844]]) {
    for (const x of [0, 20, width / 2, width]) {
      for (const y of [0, 12, 100, height]) {
        const p = tooltipPosition(x, y, width, height);
        expect(p.left).toBeGreaterThanOrEqual(8);
        expect(p.top).toBeGreaterThanOrEqual(8);
        expect(p.left + p.width).toBeLessThanOrEqual(width - 8);
        expect(p.top + p.height).toBeLessThanOrEqual(height - 8);
        expect(p.top > y || p.top + p.height < y || x < p.left || p.left + p.width < x).toBe(true);
      }
    }
  }
});

it('uses one readable range for a tight group on small screens without joining split rows', () => {
  const pair = [club[16], club[15]];
  expect(selectionMarkers(pair, false).map(m => m.label)).toEqual(['16', '17']);
  const [joined] = selectionMarkers(pair, true);
  expect(joined.label).toBe('16–17');
  expect(joined.pos[0]).toBeCloseTo((club[16].pos[0] + club[15].pos[0]) / 2);
  const length = club.filter(seat => seat.row === 1).length;
  const split = selectionMarkers([...pair, club[length + 15]], true);
  expect(split.map(m => m.label)).toEqual(['16', '17', '16']);
});
