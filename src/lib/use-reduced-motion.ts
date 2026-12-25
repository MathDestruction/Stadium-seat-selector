'use client';

import { useSyncExternalStore } from 'react';

const query = '(prefers-reduced-motion: reduce)';

export function reducedMotionPreferred(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(query).matches;
}

function subscribe(notify: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, reducedMotionPreferred, () => false);
}
