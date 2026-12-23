import { describe, expect, it } from 'vitest';
import type { SeatMeta } from '@/types/stadium';
import {
  areSeatsContiguous,
  clampSelectionToPartySize,
  findContiguousBlock,
  resolvePovSeat,
  toggleSeatSelection,
} from '@/lib/seat-selection';

function makeSeat(id: number, row: number, seatNumber: number, available = true, sectionId = 1): SeatMeta {
  return {
    id,
    sectionId,
    sectionCode: '101',
    tier: 0,
    tierLabel: 'Lower Bowl',
    stand: 'East Stand',
    row,
    seatNumber,
    price: 1800,
    viewScore: 88,
    covered: false,
    available,
    angle: 0,
    pos: [50 + row, 2 + row * 0.4, seatNumber * 0.9],
    perks: ['Pitchside atmosphere'],
  };
}

describe('seat-selection', () => {
  const row1 = [
    makeSeat(1, 1, 1, true),
    makeSeat(2, 1, 2, true),
    makeSeat(3, 1, 3, false), // sold gap
    makeSeat(4, 1, 4, true),
    makeSeat(5, 1, 5, true),
    makeSeat(6, 1, 6, true),
    makeSeat(7, 1, 7, true),
  ];
  const row2 = [makeSeat(8, 2, 1, true), makeSeat(9, 2, 2, true)];
  const seats = [...row1, ...row2];

  it('finds contiguous block strictly inside same row without crossing sold gaps', () => {
    expect(findContiguousBlock(seats, 5, 3)).toEqual([4, 5, 6]);
    expect(findContiguousBlock(seats, 4, 3)).toEqual([4, 5, 6]);
    expect(findContiguousBlock(seats, 7, 3)).toEqual([5, 6, 7]);
    // Only seats 1 & 2 are open before sold seat 3
    expect(findContiguousBlock(seats, 1, 3)).toBeNull();
    // Cannot wrap from seat 7 (row 1) to seat 8 (row 2)
    expect(findContiguousBlock(seats, 7, 5)).toBeNull();
    // Unavailable anchor returns null
    expect(findContiguousBlock(seats, 3, 1)).toBeNull();
  });

  it('detects contiguity accurately', () => {
    expect(areSeatsContiguous([row1[3], row1[4], row1[5]])).toBe(true);
    expect(areSeatsContiguous([row1[1], row1[3]])).toBe(false);
    expect(areSeatsContiguous([row1[6], row2[0]])).toBe(false);
  });

  it('resolves POV seat: middle seat for contiguous groups, first seat for split groups', () => {
    expect(resolvePovSeat([])).toBeNull();
    expect(resolvePovSeat([row1[3], row1[4], row1[5]])?.id).toBe(5);
    expect(resolvePovSeat([row1[3], row1[4], row1[5], row1[6]])?.id).toBe(5);
    // Split group -> first selected seat
    expect(resolvePovSeat([row1[0], row1[5], row1[6]])?.id).toBe(1);
  });

  it('handles one-click contiguous group selection, individual picking, deselection, and unavailable clicks', () => {
    // Clicking unavailable seat is a no-op
    expect(
      toggleSeatSelection({
        currentIds: [],
        clickedSeat: row1[2],
        sectionSeats: seats,
        partySize: 2,
        keepTogether: true,
      })
    ).toEqual([]);

    // One-click contiguous 3-seat block
    const group = toggleSeatSelection({
      currentIds: [],
      clickedSeat: row1[4],
      sectionSeats: seats,
      partySize: 3,
      keepTogether: true,
    });
    expect(group).toEqual([4, 5, 6]);

    // Clicking selected seat deselects it for swapping
    expect(
      toggleSeatSelection({
        currentIds: group,
        clickedSeat: row1[4],
        sectionSeats: seats,
        partySize: 3,
        keepTogether: true,
      })
    ).toEqual([4, 6]);

    // Individual mode picks one seat at a time up to partySize
    const s1 = toggleSeatSelection({
      currentIds: [],
      clickedSeat: row1[0],
      sectionSeats: seats,
      partySize: 2,
      keepTogether: false,
    });
    expect(s1).toEqual([1]);
    const s2 = toggleSeatSelection({
      currentIds: s1,
      clickedSeat: row1[6],
      sectionSeats: seats,
      partySize: 2,
      keepTogether: false,
    });
    expect(s2).toEqual([1, 7]);
  });

  it('trims selected seats safely when lowering partySize', () => {
    expect(clampSelectionToPartySize([1, 2, 3, 4], 2)).toEqual([1, 2]);
    expect(clampSelectionToPartySize([1, 2], 4)).toEqual([1, 2]);
    expect(clampSelectionToPartySize([1, 2, 3], 1)).toEqual([1]);
  });
});
