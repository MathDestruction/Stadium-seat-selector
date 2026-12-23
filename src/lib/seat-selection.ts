import type { SeatMeta } from '@/types/stadium';

/**
 * Finds a contiguous run of `partySize` available seats strictly within the same section and row.
 * Prefers a run centered around `anchorSeatId`, shifting left/right near row edges or sold gaps.
 */
export function findContiguousBlock(
  sectionSeats: SeatMeta[],
  anchorSeatId: number,
  partySize: number
): number[] | null {
  if (partySize < 1) return null;
  const anchor = sectionSeats.find((s) => s.id === anchorSeatId);
  if (!anchor || !anchor.available) return null;
  if (partySize === 1) return [anchor.id];

  const rowSeats = sectionSeats
    .filter((s) => s.sectionId === anchor.sectionId && s.row === anchor.row)
    .sort((a, b) => a.seatNumber - b.seatNumber);

  const anchorIdx = rowSeats.findIndex((s) => s.id === anchorSeatId);
  if (anchorIdx === -1) return null;

  // Preferred start places anchor in the middle of the window
  const preferredStart = anchorIdx - Math.floor((partySize - 1) / 2);
  const candidates: number[] = [];
  for (let start = 0; start <= rowSeats.length - partySize; start++) {
    if (start <= anchorIdx && anchorIdx < start + partySize) {
      candidates.push(start);
    }
  }
  candidates.sort((a, b) => Math.abs(a - preferredStart) - Math.abs(b - preferredStart));

  for (const start of candidates) {
    let valid = true;
    const ids: number[] = [];
    for (let i = 0; i < partySize; i++) {
      const seat = rowSeats[start + i];
      if (!seat.available) {
        valid = false;
        break;
      }
      if (i > 0 && seat.seatNumber !== rowSeats[start + i - 1].seatNumber + 1) {
        valid = false;
        break;
      }
      ids.push(seat.id);
    }
    if (valid) return ids;
  }

  return null;
}

export function areSeatsContiguous(seats: SeatMeta[]): boolean {
  if (seats.length <= 1) return seats.length === 1;
  const sectionId = seats[0].sectionId;
  const row = seats[0].row;
  if (seats.some((s) => s.sectionId !== sectionId || s.row !== row)) return false;

  const sorted = [...seats].sort((a, b) => a.seatNumber - b.seatNumber);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].seatNumber !== sorted[i - 1].seatNumber + 1) return false;
  }
  return true;
}

/**
 * Resolves the initial first-person POV landing seat:
 * - Contiguous group: middle seat (left-of-center for even counts)
 * - Split / non-contiguous selection: first selected seat
 */
export function resolvePovSeat(seats: SeatMeta[]): SeatMeta | null {
  if (seats.length === 0) return null;
  if (seats.length === 1) return seats[0];

  if (areSeatsContiguous(seats)) {
    const sorted = [...seats].sort((a, b) => a.seatNumber - b.seatNumber);
    return sorted[Math.floor((sorted.length - 1) / 2)];
  }

  return seats[0];
}

export function toggleSeatSelection(params: {
  currentIds: number[];
  clickedSeat: SeatMeta;
  sectionSeats: SeatMeta[];
  partySize: number;
  keepTogether: boolean;
}): number[] {
  const { currentIds, clickedSeat, sectionSeats, partySize, keepTogether } = params;
  if (!clickedSeat.available) return currentIds;

  // Clicking an already-selected green seat deselects it for effortless swapping
  if (currentIds.includes(clickedSeat.id)) {
    return currentIds.filter((id) => id !== clickedSeat.id);
  }

  if (partySize === 1) {
    return [clickedSeat.id];
  }

  // One-click contiguous block selection when starting fresh with "Keep seats together"
  if (keepTogether && currentIds.length === 0) {
    const block = findContiguousBlock(sectionSeats, clickedSeat.id, partySize);
    if (block) return block;
  }

  // If already full and user clicks another open seat, replace the last seat or re-pick block
  if (currentIds.length >= partySize) {
    if (keepTogether) {
      const block = findContiguousBlock(sectionSeats, clickedSeat.id, partySize);
      if (block) return block;
    }
    return [...currentIds.slice(0, partySize - 1), clickedSeat.id];
  }

  return [...currentIds, clickedSeat.id];
}

export function clampSelectionToPartySize(selectedIds: number[], nextPartySize: number): number[] {
  const safeSize = Math.max(1, Math.min(6, Math.round(nextPartySize)));
  return selectedIds.length > safeSize ? selectedIds.slice(0, safeSize) : selectedIds;
}
