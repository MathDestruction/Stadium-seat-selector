'use client';

import { useEffect, useMemo } from 'react';
import { formatZAR, getStadiumDataset } from '@/lib/stadium-data';
import { useStadiumStore } from '@/stores/stadium-store';
import { StadiumCanvas } from './canvas/StadiumCanvas';

/**
 * Stage 1 Review Shell — minimal floating controls to validate 3D stadium, Cape Town backdrop,
 * semi-transparent roof pass-through, Hide Roof toggle, green multi-seat selection, and Seated POV.
 * Replaced by full HudShell in Tasks 7-8 after Stage 1 sign-off.
 */
export function StadiumExperience() {
  const stage = useStadiumStore((s) => s.stage);
  const partySize = useStadiumStore((s) => s.partySize);
  const hideRoof = useStadiumStore((s) => s.hideRoof);
  const focusedSectionId = useStadiumStore((s) => s.focusedSectionId);
  const selectedSeatIds = useStadiumStore((s) => s.selectedSeatIds);
  const activePovSeatId = useStadiumStore((s) => s.activePovSeatId);
  const hoverTarget = useStadiumStore((s) => s.hoverTarget);

  const enterExplore = useStadiumStore((s) => s.enterExplore);
  const returnToLanding = useStadiumStore((s) => s.returnToLanding);
  const backToExplore = useStadiumStore((s) => s.backToExplore);
  const setPartySize = useStadiumStore((s) => s.setPartySize);
  const toggleHideRoof = useStadiumStore((s) => s.toggleHideRoof);
  const enterSeatedView = useStadiumStore((s) => s.enterSeatedView);
  const changeSeats = useStadiumStore((s) => s.changeSeats);
  const setActivePovSeat = useStadiumStore((s) => s.setActivePovSeat);

  const ds = useMemo(() => getStadiumDataset(), []);
  const focusedSection = focusedSectionId ? ds.sectionMap.get(focusedSectionId) : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const s = useStadiumStore.getState();
        if (s.stage === 'seated') s.changeSeats();
        else if (s.stage === 'section') s.backToExplore();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const hoveredSection =
    hoverTarget?.kind === 'section' ? ds.sectionMap.get(hoverTarget.sectionId) : null;
  const hoveredSeat =
    hoverTarget?.kind === 'seat' && hoverTarget.seatId
      ? ds.seatMap.get(hoverTarget.seatId)
      : null;

  const readyForPov = selectedSeatIds.length === partySize && selectedSeatIds.length > 0;

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#cfe3f5]">
      <StadiumCanvas />

      {/* Minimal Stage 1 Review HUD */}
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4">
        <header className="flex items-start justify-between gap-4">
          <div className="glass-panel pointer-events-auto rounded-2xl px-4 py-2.5">
            <h1 className="text-sm font-semibold text-[#16202a]">
              Cape Town Stadium
            </h1>
            <p className="text-xs text-[#4c5d6e]">
              Springboks vs All Blacks • Green Point
            </p>
          </div>

          <div className="glass-panel pointer-events-auto flex items-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-medium">
            <span className="text-[#4c5d6e]">Seats:</span>
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPartySize(n)}
                className={`h-7 w-7 rounded-lg tabular-nums transition ${
                  partySize === n
                    ? 'bg-[#0b4f3a] text-white'
                    : 'bg-white/70 text-[#16202a] hover:bg-white'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </header>

        <div className="flex items-end justify-between gap-4">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={toggleHideRoof}
              aria-pressed={hideRoof}
              className={`glass-panel rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                hideRoof
                  ? 'bg-[#0b4f3a] text-white'
                  : 'text-[#16202a] hover:bg-white'
              }`}
            >
              {hideRoof ? 'Show roof' : 'Hide roof'}
            </button>
            {stage !== 'landing' && (
              <button
                type="button"
                onClick={returnToLanding}
                className="glass-panel rounded-xl px-3.5 py-2 text-xs font-semibold text-[#16202a] hover:bg-white"
              >
                Reset view
              </button>
            )}
          </div>

          <div className="glass-panel pointer-events-auto flex items-center gap-2 rounded-2xl px-3 py-2">
            {stage === 'landing' && (
              <button
                type="button"
                id="btn-select-seats"
                onClick={enterExplore}
                className="rounded-xl bg-[#0b4f3a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0d6247]"
              >
                Select seats
              </button>
            )}
            {stage === 'explore' && (
              <span className="px-2 py-1 text-xs font-medium text-[#16202a]">
                Click any section through the semi-transparent roof to zoom in
              </span>
            )}
            {stage === 'section' && (
              <>
                <button
                  type="button"
                  onClick={backToExplore}
                  className="rounded-xl bg-white/80 px-3 py-2 text-xs font-semibold text-[#16202a] hover:bg-white"
                >
                  Back to stadium
                </button>
                <span className="px-2 text-xs text-[#4c5d6e] tabular-nums">
                  {focusedSection ? `Section ${focusedSection.code}` : ''} • {selectedSeatIds.length}/{partySize} selected
                </span>
                <button
                  type="button"
                  id="btn-view-from-seat"
                  disabled={!readyForPov}
                  onClick={enterSeatedView}
                  className="rounded-xl bg-[#15803d] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {partySize > 1 ? 'View from seats' : 'View from seat'}
                </button>
              </>
            )}
            {stage === 'seated' && (
              <>
                <button
                  type="button"
                  id="btn-change-seats"
                  onClick={changeSeats}
                  className="rounded-xl bg-white/85 px-3.5 py-2 text-xs font-semibold text-[#16202a] hover:bg-white"
                >
                  Change seats
                </button>
                {selectedSeatIds.length > 1 &&
                  selectedSeatIds.map((id, idx) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActivePovSeat(id)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        activePovSeatId === id
                          ? 'bg-[#0b4f3a] text-white'
                          : 'bg-white/75 text-[#16202a] hover:bg-white'
                      }`}
                    >
                      Seat {idx + 1}
                    </button>
                  ))}
              </>
            )}
          </div>

          <div className="w-[140px]" />
        </div>
      </div>

      {/* Minimal hover tooltip for Stage 1 verification */}
      {hoverTarget && (hoveredSection || hoveredSeat) && (
        <div
          className="glass-panel pointer-events-none fixed z-20 rounded-xl px-3 py-2 text-xs text-[#16202a]"
          style={{
            left: Math.min(hoverTarget.screenX + 16, (typeof window !== 'undefined' ? window.innerWidth : 1280) - 240),
            top: Math.max(hoverTarget.screenY - 56, 12),
          }}
        >
          {hoveredSeat ? (
            <>
              <div className="font-semibold">
                Section {hoveredSeat.sectionCode} • Row {hoveredSeat.row} • Seat {hoveredSeat.seatNumber}
              </div>
              <div className="text-[#4c5d6e] tabular-nums">
                {hoveredSeat.available
                  ? `${formatZAR(hoveredSeat.price)} • ${hoveredSeat.viewScore}% view`
                  : 'Unavailable'}
              </div>
            </>
          ) : hoveredSection ? (
            <>
              <div className="font-semibold">
                Section {hoveredSection.code} • {hoveredSection.stand}
              </div>
              <div className="text-[#4c5d6e] tabular-nums">
                {hoveredSection.tierLabel} • {formatZAR(hoveredSection.minPrice)}–{formatZAR(hoveredSection.maxPrice)}
              </div>
            </>
          ) : null}
        </div>
      )}
    </main>
  );
}
