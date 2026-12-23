import { beforeEach, describe, expect, it } from 'vitest';
import { getStadiumDataset } from '@/lib/stadium-data';
import { useStadiumStore } from '@/stores/stadium-store';

describe('stadium-store', () => {
  beforeEach(() => {
    useStadiumStore.getState().startNewSearch();
    useStadiumStore.getState().returnToLanding();
    useStadiumStore.getState().resetFilters();
    useStadiumStore.getState().setPartySize(1);
    useStadiumStore.getState().setKeepTogether(true);
    if (useStadiumStore.getState().hideRoof) {
      useStadiumStore.getState().toggleHideRoof();
    }
  });

  it('auto-transitions from landing to explore when applying a filter', () => {
    expect(useStadiumStore.getState().stage).toBe('landing');
    useStadiumStore.getState().setFilter({ tier: 1 });
    expect(useStadiumStore.getState().stage).toBe('explore');
  });

  it('clears prior section seats when switching to a different section', () => {
    const ds = getStadiumDataset();
    const secA = ds.sections[0];
    const secB = ds.sections[1];
    const openA = ds.seatsBySection.get(secA.id)!.find((s) => s.available)!;

    useStadiumStore.getState().focusSection(secA.id);
    useStadiumStore.getState().clickSeat(openA.id);
    expect(useStadiumStore.getState().selectedSeatIds).toEqual([openA.id]);

    useStadiumStore.getState().focusSection(secB.id);
    expect(useStadiumStore.getState().focusedSectionId).toBe(secB.id);
    expect(useStadiumStore.getState().selectedSeatIds).toEqual([]);
  });

  it('selects contiguous group of 3, lands on middle seat in POV, and preserves seats on Change seats', () => {
    const ds = getStadiumDataset();
    const sec = ds.sections.find((s) => s.maxContiguousAvailable >= 3)!;
    const secSeats = ds.seatsBySection.get(sec.id)!;
    // Find a run of 3 contiguous available seats
    let targetSeatId: number | null = null;
    for (let i = 0; i < secSeats.length - 2; i++) {
      const a = secSeats[i];
      const b = secSeats[i + 1];
      const c = secSeats[i + 2];
      if (a.available && b.available && c.available && a.row === b.row && b.row === c.row && b.seatNumber === a.seatNumber + 1 && c.seatNumber === b.seatNumber + 1) {
        targetSeatId = b.id;
        break;
      }
    }
    expect(targetSeatId).not.toBeNull();

    useStadiumStore.getState().setPartySize(3);
    useStadiumStore.getState().focusSection(sec.id);
    useStadiumStore.getState().clickSeat(targetSeatId!);

    const selected = useStadiumStore.getState().selectedSeatIds;
    expect(selected).toHaveLength(3);

    useStadiumStore.getState().enterSeatedView();
    expect(useStadiumStore.getState().stage).toBe('seated');
    expect(useStadiumStore.getState().activePovSeatId).toBe(selected[1]);

    // Change seats must preserve all 3 selected green seats!
    useStadiumStore.getState().changeSeats();
    expect(useStadiumStore.getState().stage).toBe('section');
    expect(useStadiumStore.getState().selectedSeatIds).toEqual(selected);

    // Lowering partySize below selected count trims excess seats safely
    useStadiumStore.getState().setPartySize(2);
    expect(useStadiumStore.getState().selectedSeatIds).toEqual(selected.slice(0, 2));
  });

  it('blocks enterSeatedView when fewer than partySize seats are selected', () => {
    const ds = getStadiumDataset();
    const sec = ds.sections[0];
    const open = ds.seatsBySection.get(sec.id)!.find((s) => s.available)!;

    useStadiumStore.getState().setPartySize(2);
    useStadiumStore.getState().setKeepTogether(false);
    useStadiumStore.getState().focusSection(sec.id);
    useStadiumStore.getState().clickSeat(open.id);
    expect(useStadiumStore.getState().selectedSeatIds).toHaveLength(1);

    useStadiumStore.getState().enterSeatedView();
    expect(useStadiumStore.getState().stage).toBe('section');
  });
});
