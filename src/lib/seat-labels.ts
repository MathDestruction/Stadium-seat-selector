import type { SeatMeta } from '@/types/stadium';

export function groupsForMarkers(selection: SeatMeta[]) {
  const groups: SeatMeta[][] = [];
  const sorted = [...selection].sort((a, b) => a.row - b.row || a.seatNumber - b.seatNumber);
  for (const seat of sorted) {
    const previous = groups.at(-1)?.at(-1);
    if (!previous || previous.row !== seat.row || previous.seatNumber + 1 !== seat.seatNumber) {
      groups.push([seat]);
    } else {
      groups[groups.length - 1].push(seat);
    }
  }
  return groups;
}

export function describeSelection(seats: SeatMeta[]) {
  const byRow = new Map<number, string[]>();
  for (const run of groupsForMarkers(seats)) {
    const { row, seatNumber } = run[0];
    const range = run.length === 1 ? String(seatNumber) : `${seatNumber}–${run[run.length - 1].seatNumber}`;
    const rowLabels = byRow.get(row) ?? [];
    rowLabels.push(range);
    byRow.set(row, rowLabels);
  }
  return Array.from(byRow, ([row, labels]) => {
    const ids = labels.join(', ');
    if (byRow.size > 1) return `R${row} · ${ids}`;
    return `Row ${row} · ${seats.length === 1 ? 'Seat' : 'Seats'} ${ids}`;
  }).join('  /  ');
}

export function tooltipPosition(x: number, y: number, viewportWidth: number, viewportHeight: number) {
  const width = Math.min(252, viewportWidth - 16);
  const height = 72;
  const left = Math.min(viewportWidth - width - 8, Math.max(8, x - width / 2));
  const top = y > height + 26 ? y - height - 18 : y + 18;
  return { left, top: Math.min(top, viewportHeight - height - 8), width, height };
}
