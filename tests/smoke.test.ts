import { describe, expect, it } from 'vitest';
import type { CameraStage, FilterState, TierId } from '@/types/stadium';

describe('bootstrap smoke test', () => {
  it('supports shared domain types and defaults', () => {
    const stage: CameraStage = 'landing';
    const tier: TierId = 1;
    const filters: FilterState = {
      stand: 'ALL',
      tier,
      minPrice: 250,
      maxPrice: 3500,
      sortBy: 'value',
    };
    expect(stage).toBe('landing');
    expect(filters.minPrice).toBeLessThan(filters.maxPrice);
  });
});
