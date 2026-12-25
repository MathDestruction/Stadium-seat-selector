'use client';

import dynamic from 'next/dynamic';
import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import { useStadiumStore } from '@/stores/stadium-store';
import { MatchControls, MatchHeading } from './ui/MatchControls';

const StadiumCanvas = dynamic(
  () => import('./canvas/StadiumCanvas').then(m => m.StadiumCanvas),
  { ssr: false }
);

// Keep the arrival still and event details even on a device without WebGL.
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <>
          <div className="arrival">
            <p role="alert" className="loading glass-panel">
              The stadium couldn’t load. Check that WebGL is enabled and reload.
            </p>
          </div>
          <div className="hud"><MatchHeading /></div>
        </>
      );
    }
    return this.props.children;
  }
}

export function StadiumExperience() {
  const stage = useStadiumStore(s => s.stage);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.repeat || e.defaultPrevented) return;
      const state = useStadiumStore.getState();
      if (state.stage === 'seated') state.changeSeats();
      else if (state.stage === 'section') state.backToExplore();
      else if (state.stage === 'explore') state.returnToLanding();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <main className="stadium" data-stage={stage} data-ready={ready}>
      <SceneBoundary>
        <StadiumCanvas onReady={onReady} />
        <div className="arrival" aria-hidden={ready}>
          {!ready && <p role="status" className="loading glass-panel"><i />Loading stadium…</p>}
        </div>
        <div className="hud">
          <MatchHeading />
          {ready && <MatchControls />}
        </div>
      </SceneBoundary>
    </main>
  );
}
