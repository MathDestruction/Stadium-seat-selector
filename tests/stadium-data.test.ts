import { describe, expect, it } from 'vitest';
import {
  PRICE_BOUNDS,
  computeSeatPriceZAR,
  computeViewScore,
  filterSections,
  getStadiumDataset,
  stadiumRimHeight,
  standAtAngle,
} from '@/lib/stadium-data';

describe('stadium-data', () => {
  it('models Cape Town Stadium saddle rim wave peaking at East/West sidelines', () => {
    expect(stadiumRimHeight(0)).toBeCloseTo(49, 1);
    expect(stadiumRimHeight(Math.PI)).toBeCloseTo(49, 1);
    expect(stadiumRimHeight(Math.PI / 2)).toBeCloseTo(38, 1);
    expect(stadiumRimHeight((3 * Math.PI) / 2)).toBeCloseTo(38, 1);
  });

  it('maps bowl angles to compass-accurate stands', () => {
    expect(standAtAngle(0)).toBe('East Stand');
    expect(standAtAngle(Math.PI / 2)).toBe('South End');
    expect(standAtAngle(Math.PI)).toBe('West Grandstand');
    expect(standAtAngle((3 * Math.PI) / 2)).toBe('North End');
  });

  it('produces realistic Springboks vs All Blacks ZAR pricing across all tiers', () => {
    const clubHalfway = computeSeatPriceZAR(1, 0, 4, 10);
    const lowerHalfway = computeSeatPriceZAR(0, 0, 10, 18);
    const clubEnd = computeSeatPriceZAR(1, Math.PI / 2, 4, 10);
    const lowerEnd = computeSeatPriceZAR(0, Math.PI / 2, 10, 18);
    const upperSide = computeSeatPriceZAR(2, Math.PI, 8, 18);
    const upperEnd = computeSeatPriceZAR(2, Math.PI / 2, 12, 13);

    expect(clubHalfway).toBeGreaterThanOrEqual(2400);
    expect(clubHalfway).toBeLessThanOrEqual(3500);
    expect(lowerHalfway).toBeGreaterThanOrEqual(1650);
    expect(lowerHalfway).toBeLessThanOrEqual(2600);
    expect(clubEnd).toBeGreaterThanOrEqual(1200);
    expect(clubEnd).toBeLessThanOrEqual(1950);
    expect(lowerEnd).toBeGreaterThanOrEqual(750);
    expect(lowerEnd).toBeLessThanOrEqual(1450);
    expect(upperSide).toBeGreaterThanOrEqual(650);
    expect(upperSide).toBeLessThanOrEqual(1150);
    expect(upperEnd).toBeGreaterThanOrEqual(250);
    expect(upperEnd).toBeLessThanOrEqual(550);

    expect(clubHalfway).toBeGreaterThan(clubEnd);
    expect(lowerHalfway).toBeGreaterThan(lowerEnd);
    expect(upperSide).toBeGreaterThan(upperEnd);
  });

  it('clamps view scores within 40..99 and favors halfway sideline seats', () => {
    const prime = computeViewScore(1, 0, 4, 10, 68, 94);
    const cornerBack = computeViewScore(2, Math.PI / 2, 12, 13, 86, 112);
    expect(prime).toBeGreaterThanOrEqual(85);
    expect(prime).toBeLessThanOrEqual(99);
    expect(cornerBack).toBeGreaterThanOrEqual(40);
    expect(cornerBack).toBeLessThanOrEqual(99);
    expect(prime).toBeGreaterThan(cornerBack);
  });

  it('generates a deterministic 76-section bowl with 18k-35k seats and clustered availability', () => {
    const ds1 = getStadiumDataset();
    const ds2 = getStadiumDataset();
    expect(ds1).toBe(ds2);
    expect(ds1.sections).toHaveLength(76);
    expect(ds1.seats.length).toBeGreaterThanOrEqual(18000);
    expect(ds1.seats.length).toBeLessThanOrEqual(35000);

    const available = ds1.seats.filter((s) => s.available).length;
    const ratio = available / ds1.seats.length;
    expect(ratio).toBeGreaterThan(0.24);
    expect(ratio).toBeLessThan(0.42);

    const sectionsWithPairs = ds1.sections.filter((sec) => sec.maxContiguousAvailable >= 2).length;
    expect(sectionsWithPairs).toBeGreaterThan(70);

    for (const sec of ds1.sections) {
      expect(sec.minPrice).toBeGreaterThanOrEqual(PRICE_BOUNDS.min);
      expect(sec.maxPrice).toBeLessThanOrEqual(PRICE_BOUNDS.max);
    }
  });

  it('filters sections cleanly and returns empty array for impossible constraints', () => {
    const { sections } = getStadiumDataset();
    const clubWest = filterSections(
      sections,
      { stand: 'West Grandstand', tier: 1, minPrice: 2000, maxPrice: 3500, sortBy: 'view-desc' },
      2
    );
    expect(clubWest.length).toBeGreaterThan(0);
    expect(clubWest.every((s) => s.stand === 'West Grandstand' && s.tier === 1)).toBe(true);
    expect(clubWest.every((s) => s.availableCount >= 2)).toBe(true);

    const empty = filterSections(
      sections,
      { stand: 'North End', tier: 1, minPrice: 250, maxPrice: 350, sortBy: 'price-asc' },
      6
    );
    expect(empty).toEqual([]);
  });
});
