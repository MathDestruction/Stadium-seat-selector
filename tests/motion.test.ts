import { expect, it, vi } from 'vitest';
import { reducedMotionPreferred } from '@/lib/use-reduced-motion';

it('reads the system setting live and remains safe before a browser is available', () => {
  expect(reducedMotionPreferred()).toBe(false);
  const media = { matches: true };
  vi.stubGlobal('window', {matchMedia: (q: string) => q === '(prefers-reduced-motion: reduce)' && media});
  try {
    expect(reducedMotionPreferred()).toBe(true);
    media.matches = false;
    expect(reducedMotionPreferred()).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});
