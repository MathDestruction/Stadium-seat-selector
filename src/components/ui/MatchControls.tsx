'use client';

import {
  ArrowLeft, ArrowRight, Check, Eye, Layers, MapPin, MousePointer2,
  Orbit, RotateCcw, Ticket, UsersRound,
} from 'lucide-react';
import { describeSelection, tooltipPosition } from '@/lib/seat-labels';
import { formatZAR, getStadiumDataset } from '@/lib/stadium-data';
import { useStadiumStore } from '@/stores/stadium-store';
import type { CameraStage } from '@/types/stadium';

export function MatchHeading() {
  return (
    <header className="event glass-panel">
      <span className="venue-mark" aria-hidden="true" />
      <div>
        <h1>Springboks <span>vs</span> All Blacks</h1>
        <p><MapPin size={14} aria-hidden />Cape Town Stadium, Green Point</p>
      </div>
    </header>
  );
}

function PartyPicker() {
  const partySize = useStadiumStore(s => s.partySize);
  const setPartySize = useStadiumStore(s => s.setPartySize);
  return (
    <div className="party glass-panel" role="group" aria-label="Number of seats">
      <span><UsersRound size={17} aria-hidden />Seats</span>
      {[1, 2, 3, 4].map(n => (
        <button key={n} type="button" aria-pressed={n === partySize} onClick={() => setPartySize(n)}>
          {n}
        </button>
      ))}
    </div>
  );
}

function ViewTools({ stage }: { stage: CameraStage }) {
  const hidden = useStadiumStore(s => s.hideRoof);
  const toggle = useStadiumStore(s => s.toggleHideRoof);
  const reset = useStadiumStore(s => s.returnToLanding);
  const roofLabel = hidden ? 'Show roof' : 'Hide roof';
  return (
    <div className="view-tools">
      <button type="button" className="glass-panel tool" aria-label={roofLabel} title={roofLabel}
        aria-pressed={hidden} onClick={toggle}>
        <Layers size={19} aria-hidden /><span>{roofLabel}</span>
      </button>
      {stage !== 'landing' && (
        <button type="button" className="glass-panel tool" aria-label="Reset view" title="Reset view" onClick={reset}>
          <RotateCcw size={18} aria-hidden /><span>Reset view</span>
        </button>
      )}
    </div>
  );
}

function SeatKey() {
  return (
    <ul className="seat-key glass-panel" aria-label="Seat key">
      <li><i className="available" />Available</li>
      <li><i className="unavailable" />Unavailable</li>
      <li><i className="selected"><Check size={11} strokeWidth={3} aria-hidden /></i>Selected</li>
    </ul>
  );
}

function SeatsDock({ seated }: { seated: boolean }) {
  const sectionId = useStadiumStore(s => s.focusedSectionId);
  const ids = useStadiumStore(s => s.selectedSeatIds);
  const size = useStadiumStore(s => s.partySize);
  const active = useStadiumStore(s => s.activePovSeatId);
  const { backToExplore, changeSeats, enterSeatedView, setActivePovSeat } = useStadiumStore.getState();
  const { seatMap, sectionMap } = getStadiumDataset();
  const section = sectionId && sectionMap.get(sectionId);
  if (!section) return null;

  const seats = ids.map(id => seatMap.get(id)!);
  const current = seats.find(s => s.id === active);
  const split = seats.some(s => s.row !== seats[0].row);
  const ready = seats.length === size;
  const selection = seated && current ? describeSelection([current]) : describeSelection(seats);

  return (
    <div className="action-dock glass-panel">
      <button type="button" className="back" onClick={seated ? changeSeats : backToExplore}
        aria-label={seated ? 'Change seats' : 'Back to stadium'} title={seated ? 'Change seats' : 'Back to stadium'}
        id={seated ? 'btn-change-seats' : undefined}>
        <ArrowLeft size={18} aria-hidden />
        <span>{seated ? 'Change seats' : 'Back to stadium'}</span>
      </button>
      <div className="seat-summary">
        <strong>
          Section {section.code}
          {!seated && <span>{seats.length} of {size} selected</span>}
        </strong>
        <p>{selection || section.stand + ' · ' + section.tierLabel}</p>
      </div>
      {seated ? (
        seats.length > 1 && (
          <div className="seat-switcher" role="group" aria-label="View from selected seats">
            {seats.map(seat => (
              <button key={seat.id} type="button" aria-pressed={active === seat.id}
                aria-label={`Row ${seat.row}, Seat ${seat.seatNumber}`} onClick={() => setActivePovSeat(seat.id)}>
                {split ? `R${seat.row} · ` : 'Seat '}{seat.seatNumber}
              </button>
            ))}
          </div>
        )
      ) : (
        <button type="button" id="btn-view-from-seat" className="primary" disabled={!ready} onClick={enterSeatedView}>
          <Eye size={19} aria-hidden />{size > 1 ? 'View from seats' : 'View from seat'}
        </button>
      )}
    </div>
  );
}

export function MatchControls() {
  const stage = useStadiumStore(s => s.stage);
  const enterExplore = useStadiumStore(s => s.enterExplore);
  const announcement = useStadiumStore(s => s.announcement);
  return (
    <>
      {stage !== 'seated' && <PartyPicker />}
      {stage === 'section' && <SeatKey />}
      <ViewTools stage={stage} />
      <div className="actions">
        {stage === 'landing' && (
          <button type="button" className="primary start" id="btn-select-seats" onClick={enterExplore}>
            <Ticket size={21} aria-hidden />Select seats<ArrowRight size={19} aria-hidden />
          </button>
        )}
        {stage === 'explore' && (
          <p className="prompt glass-panel"><MousePointer2 size={18} aria-hidden />Choose a section</p>
        )}
        {(stage === 'section' || stage === 'seated') && <SeatsDock seated={stage === 'seated'} />}
      </div>
      <p className="gesture glass-panel"><Orbit size={17} aria-hidden />
        {stage === 'seated' ? 'Drag to look around' : 'Drag to orbit'}
      </p>
      <span className="visually-hidden" role="status">{announcement}</span>
      <HoverTip />
    </>
  );
}

// Only this small overlay needs to subscribe to every pointer coordinate.
function HoverTip() {
  const target = useStadiumStore(s => s.hoverTarget);
  if (!target) return null;
  const { sectionMap, seatMap } = getStadiumDataset();
  const section = sectionMap.get(target.sectionId);
  if (!section) return null;
  const seat = target.seatId ? seatMap.get(target.seatId) : undefined;
  const title = seat ? describeSelection([seat]) : `Section ${section.code} · ${section.stand}`;
  const detail = seat
    ? seat.available ? `${formatZAR(seat.price)} · ${seat.viewScore}% view` : 'Unavailable'
    : `${section.tierLabel} · ${formatZAR(section.minPrice)}–${formatZAR(section.maxPrice)}`;
  return (
    <div className="hover-tip glass-panel" role="tooltip"
      style={tooltipPosition(target.screenX, target.screenY, window.innerWidth, window.innerHeight)}>
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  );
}
