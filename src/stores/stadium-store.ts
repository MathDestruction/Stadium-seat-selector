import { create } from 'zustand';
import {
  clampSelectionToPartySize,
  resolvePovSeat,
  toggleSeatSelection,
} from '@/lib/seat-selection';
import { PRICE_BOUNDS, getStadiumDataset } from '@/lib/stadium-data';
import type { CameraStage, FilterState, HoverTarget, SeatMeta } from '@/types/stadium';

/**
 * Transient 3D scene state read/mutated inside useFrame — never triggers React re-renders.
 */
export interface TransientSceneState {
  camAzimuth: number;
  camRadius: number;
  camPos: [number, number, number];
  camTarget: [number, number, number];
  seatedYaw: number;
  seatedPitch: number;
  seatedFov: number;
  roofOpacityCurrent: number;
  zoomCommand: number; // +1 zoom in, -1 zoom out, consumed by CameraRig
  resetRequested: number; // incremented to trigger reset flight
}

export const transientScene: TransientSceneState = {
  camAzimuth: Math.atan2(-250, -215),
  camRadius: Math.hypot(-215, 138, -250),
  camPos: [-215, 138, -250],
  camTarget: [0, 14, 0],
  seatedYaw: 0,
  seatedPitch: -0.1,
  seatedFov: 56,
  roofOpacityCurrent: 0.94,
  zoomCommand: 0,
  resetRequested: 0,
};

export const DEFAULT_FILTERS: FilterState = {
  stand: 'ALL',
  tier: 'ALL',
  minPrice: PRICE_BOUNDS.min,
  maxPrice: PRICE_BOUNDS.max,
  sortBy: 'value',
};

export interface StadiumStoreState {
  stage: CameraStage;
  partySize: number;
  keepTogether: boolean;
  hideRoof: boolean;
  focusedSectionId: number | null;
  selectedSeatIds: number[];
  activePovSeatId: number | null;
  hoverTarget: HoverTarget | null;
  filters: FilterState;
  reservationOpen: boolean;
  bookingReference: string | null;
  announcement: string;

  enterExplore: () => void;
  returnToLanding: () => void;
  focusSection: (sectionId: number) => void;
  backToExplore: () => void;
  setPartySize: (n: number) => void;
  setKeepTogether: (v: boolean) => void;
  toggleHideRoof: () => void;
  clickSeat: (seatId: number) => void;
  clearSelectedSeats: () => void;
  enterSeatedView: () => void;
  setActivePovSeat: (seatId: number) => void;
  changeSeats: () => void;
  setFilter: (partial: Partial<FilterState>) => void;
  resetFilters: () => void;
  setHoverTarget: (target: HoverTarget | null) => void;
  openReservation: () => void;
  closeReservation: () => void;
  startNewSearch: () => void;
}

function getSelectedMetas(ids: number[]): SeatMeta[] {
  const { seatMap } = getStadiumDataset();
  return ids.map((id) => seatMap.get(id)).filter((s): s is SeatMeta => Boolean(s));
}

function generateBookingRef(selectedIds: number[]): string {
  const hash = selectedIds.reduce((acc, id, idx) => (acc * 31 + id * (idx + 7)) % 9000, 1000);
  const code = String(1000 + (hash % 9000));
  return `CTS-BOK-${code}`;
}

export const useStadiumStore = create<StadiumStoreState>((set, get) => ({
  stage: 'landing',
  partySize: 1,
  keepTogether: true,
  hideRoof: false,
  focusedSectionId: null,
  selectedSeatIds: [],
  activePovSeatId: null,
  hoverTarget: null,
  filters: { ...DEFAULT_FILTERS },
  reservationOpen: false,
  bookingReference: null,
  announcement: '',

  enterExplore: () => {
    set((state) => {
      if (state.stage === 'explore') return state;
      return {
        stage: 'explore',
        hoverTarget: null,
        announcement: 'Roof switched to semi-transparent view. Click any section to zoom in.',
      };
    });
  },

  returnToLanding: () => {
    set({
      stage: 'landing',
      focusedSectionId: null,
      hoverTarget: null,
      announcement: 'Returned to stadium overview.',
    });
  },

  focusSection: (sectionId: number) => {
    const { sectionMap } = getStadiumDataset();
    const sec = sectionMap.get(sectionId);
    if (!sec) return;

    set((state) => {
      const sameSection = state.focusedSectionId === sectionId;
      return {
        stage: 'section',
        focusedSectionId: sectionId,
        selectedSeatIds: sameSection ? state.selectedSeatIds : [],
        activePovSeatId: sameSection ? state.activePovSeatId : null,
        hoverTarget: null,
        announcement: `Focused on Section ${sec.code}, ${sec.stand}, ${sec.tierLabel}.`,
      };
    });
  },

  backToExplore: () => {
    set({
      stage: 'explore',
      focusedSectionId: null,
      selectedSeatIds: [],
      activePovSeatId: null,
      hoverTarget: null,
      announcement: 'Returned to stadium seating bowl.',
    });
  },

  setPartySize: (n: number) => {
    const clamped = Math.max(1, Math.min(6, Math.round(n)));
    set((state) => {
      const nextIds = clampSelectionToPartySize(state.selectedSeatIds, clamped);
      const nextPov =
        state.activePovSeatId && nextIds.includes(state.activePovSeatId)
          ? state.activePovSeatId
          : resolvePovSeat(getSelectedMetas(nextIds))?.id ?? null;

      return {
        partySize: clamped,
        selectedSeatIds: nextIds,
        activePovSeatId: nextPov,
        announcement: `Party size set to ${clamped} ${clamped === 1 ? 'seat' : 'seats'}.`,
      };
    });
  },

  setKeepTogether: (v: boolean) => {
    set({
      keepTogether: v,
      announcement: v ? 'Contiguous seat grouping enabled.' : 'Individual seat picking enabled.',
    });
  },

  toggleHideRoof: () => {
    set((state) => {
      const next = !state.hideRoof;
      return {
        hideRoof: next,
        announcement: next ? 'Stadium roof hidden.' : 'Stadium roof restored.',
      };
    });
  },

  clickSeat: (seatId: number) => {
    const state = get();
    const { seatMap, seatsBySection } = getStadiumDataset();
    const seat = seatMap.get(seatId);
    if (!seat || !seat.available) return;
    if (state.focusedSectionId !== null && seat.sectionId !== state.focusedSectionId) return;

    const sectionSeats = seatsBySection.get(seat.sectionId) ?? [];
    const nextIds = toggleSeatSelection({
      currentIds: state.selectedSeatIds,
      clickedSeat: seat,
      sectionSeats,
      partySize: state.partySize,
      keepTogether: state.keepTogether,
    });

    const msg =
      nextIds.length === state.partySize
        ? `${nextIds.length} of ${state.partySize} seats selected. Ready to view from seat.`
        : `${nextIds.length} of ${state.partySize} seats selected.`;

    set({
      selectedSeatIds: nextIds,
      announcement: msg,
    });
  },

  clearSelectedSeats: () => {
    set({
      selectedSeatIds: [],
      activePovSeatId: null,
      announcement: 'Cleared selected seats.',
    });
  },

  enterSeatedView: () => {
    const state = get();
    if (state.selectedSeatIds.length !== state.partySize || state.selectedSeatIds.length === 0) {
      return;
    }
    const povSeat = resolvePovSeat(getSelectedMetas(state.selectedSeatIds));
    if (!povSeat) return;

    transientScene.seatedYaw = 0;
    transientScene.seatedPitch = -0.08;
    transientScene.seatedFov = 56;

    set({
      stage: 'seated',
      activePovSeatId: povSeat.id,
      hoverTarget: null,
      announcement: `Viewing match from Section ${povSeat.sectionCode}, Row ${povSeat.row}, Seat ${povSeat.seatNumber}.`,
    });
  },

  setActivePovSeat: (seatId: number) => {
    const state = get();
    if (!state.selectedSeatIds.includes(seatId)) return;
    const { seatMap } = getStadiumDataset();
    const seat = seatMap.get(seatId);
    if (!seat) return;

    transientScene.seatedYaw = 0;
    transientScene.seatedPitch = -0.08;

    set({
      activePovSeatId: seatId,
      announcement: `Moved view to Section ${seat.sectionCode}, Row ${seat.row}, Seat ${seat.seatNumber}.`,
    });
  },

  changeSeats: () => {
    set((state) => ({
      stage: 'section',
      hoverTarget: null,
      announcement: `Returned to section view with ${state.selectedSeatIds.length} selected ${state.selectedSeatIds.length === 1 ? 'seat' : 'seats'} preserved.`,
    }));
  },

  setFilter: (partial: Partial<FilterState>) => {
    set((state) => {
      const nextFilters = { ...state.filters, ...partial };
      if (nextFilters.minPrice > nextFilters.maxPrice) {
        if (partial.minPrice !== undefined) nextFilters.maxPrice = nextFilters.minPrice;
        else nextFilters.minPrice = nextFilters.maxPrice;
      }
      const nextStage: CameraStage = state.stage === 'landing' ? 'explore' : state.stage;
      return {
        filters: nextFilters,
        stage: nextStage,
      };
    });
  },

  resetFilters: () => {
    set({
      filters: { ...DEFAULT_FILTERS },
      announcement: 'Filters reset to show all sections.',
    });
  },

  setHoverTarget: (target: HoverTarget | null) => {
    set({ hoverTarget: target });
  },

  openReservation: () => {
    const state = get();
    if (state.selectedSeatIds.length === 0) return;
    set({
      reservationOpen: true,
      bookingReference: generateBookingRef(state.selectedSeatIds),
    });
  },

  closeReservation: () => {
    set({ reservationOpen: false });
  },

  startNewSearch: () => {
    set({
      stage: 'explore',
      focusedSectionId: null,
      selectedSeatIds: [],
      activePovSeatId: null,
      hoverTarget: null,
      reservationOpen: false,
      bookingReference: null,
      announcement: 'Started a new seat search.',
    });
  },
}));
