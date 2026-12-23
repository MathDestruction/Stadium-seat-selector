import type { FilterState, SeatMeta, SectionMeta, StandName, TierId } from '@/types/stadium';

export const PITCH_DIMS = {
  playLength: 100,
  inGoal: 10,
  totalLength: 120,
  width: 68,
  apronX: 39,
  apronZ: 65,
} as const;

export const PRICE_BOUNDS = {
  min: 250,
  max: 3500,
} as const;

export interface TierSpec {
  id: TierId;
  label: string;
  shortLabel: string;
  baseRX: number;
  baseRZ: number;
  baseY: number;
  minRows: number;
  maxRows: number;
  tread: number;
  rise: number;
  seatSpacing: number;
  sectionCount: number;
  codeStart: number;
}

export const TIER_SPECS: readonly TierSpec[] = [
  {
    id: 0,
    label: 'Lower Bowl',
    shortLabel: '100s',
    baseRX: 47,
    baseRZ: 73,
    baseY: 1.6,
    minRows: 18,
    maxRows: 18,
    tread: 0.88,
    rise: 0.44,
    seatSpacing: 0.88,
    sectionCount: 28,
    codeStart: 101,
  },
  {
    id: 1,
    label: 'Club Tier',
    shortLabel: '200s',
    baseRX: 64,
    baseRZ: 90,
    baseY: 14.5,
    minRows: 10,
    maxRows: 10,
    tread: 0.9,
    rise: 0.52,
    seatSpacing: 0.9,
    sectionCount: 20,
    codeStart: 201,
  },
  {
    id: 2,
    label: 'Upper Tier',
    shortLabel: '300s',
    baseRX: 75,
    baseRZ: 101,
    baseY: 23.0,
    minRows: 13,
    maxRows: 18,
    tread: 0.92,
    rise: 0.65,
    seatSpacing: 0.92,
    sectionCount: 28,
    codeStart: 301,
  },
] as const;

export const AISLE_GAP_DEG = 1.4;

/**
 * Cape Town Stadium saddle roof/facade contour (meters).
 * Peaks near 49m at East/West sidelines (theta = 0, pi) and dips to 38m at North/South ends.
 */
export function stadiumRimHeight(theta: number): number {
  return 38.0 + 11.0 * Math.pow(Math.abs(Math.cos(theta)), 1.6);
}

/**
 * Maps bowl angle (radians, 0=+X East, pi/2=+Z South, pi=-X West, 3pi/2=-Z North) to stand name.
 */
export function standAtAngle(theta: number): StandName {
  const deg = ((((theta * 180) / Math.PI) % 360) + 360) % 360;
  if (deg < 55 || deg >= 305) return 'East Stand';
  if (deg >= 55 && deg < 125) return 'South End';
  if (deg >= 125 && deg < 235) return 'West Grandstand';
  return 'North End';
}

export function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Deterministic Springboks vs All Blacks Test match ZAR pricing (R250 - R3,500), rounded to R50.
 */
export function computeSeatPriceZAR(
  tier: TierId,
  theta: number,
  rowIndex: number,
  totalRows: number
): number {
  const centrality = Math.abs(Math.cos(theta)); // 1 on East/West halfway, 0 at North/South ends
  const rowFrac = totalRows > 1 ? rowIndex / (totalRows - 1) : 0.5;
  const rowMid = 1 - Math.abs(rowFrac - 0.45) * 1.1; // peaks slightly below halfway up each tier

  let raw: number;
  if (tier === 1) {
    raw = 1420 + 1820 * Math.pow(centrality, 1.25) + (rowMid - 0.5) * 280;
  } else if (tier === 0) {
    raw = 950 + 1250 * Math.pow(centrality, 1.25) + (rowMid - 0.3) * 320;
  } else {
    raw = 350 + 560 * Math.pow(centrality, 1.3) + (1 - rowFrac) * 140;
  }

  const rounded = Math.round(raw / 50) * 50;
  return Math.max(PRICE_BOUNDS.min, Math.min(PRICE_BOUNDS.max, rounded));
}

export function isSeatCovered(tier: TierId, rowIndex: number, totalRows: number): boolean {
  if (tier >= 1) return true;
  return rowIndex >= Math.floor(totalRows * 0.45);
}

export function computeViewScore(
  tier: TierId,
  theta: number,
  rowIndex: number,
  totalRows: number,
  rx: number,
  rz: number
): number {
  const centrality = Math.abs(Math.cos(theta));
  const dist = Math.hypot(rx, rz);
  const distScore = Math.max(0, Math.min(1, 1 - (dist - 82) / 68));
  const rowFrac = totalRows > 1 ? rowIndex / (totalRows - 1) : 0.5;
  const elevScore = tier === 1 ? 0.96 : tier === 0 ? 0.5 + rowFrac * 0.4 : 0.68 - rowFrac * 0.14;
  const coverBonus = isSeatCovered(tier, rowIndex, totalRows) ? 3 : 0;

  const score = 38 * centrality + 28 * distScore + 29 * elevScore + coverBonus + 3;
  return Math.max(40, Math.min(99, Math.round(score)));
}

export function seatPerks(tier: TierId, centrality: number, covered: boolean): string[] {
  const perks: string[] = [];
  if (tier === 1) {
    perks.push('Padded club seat', 'Hospitality lounge access');
  } else if (tier === 0) {
    perks.push(centrality > 0.65 ? 'Prime touchline proximity' : 'Close to in-goal action');
  } else {
    perks.push('Full tactical pitch view', 'Fast concourse access');
  }
  if (centrality > 0.72) perks.push('Near halfway line');
  if (covered) perks.push('Under glass roof canopy');
  return perks;
}

export function tierRowCount(spec: TierSpec, midAngle: number): number {
  if (spec.minRows === spec.maxRows) return spec.minRows;
  const wave = Math.pow(Math.abs(Math.cos(midAngle)), 1.5);
  return Math.round(spec.minRows + (spec.maxRows - spec.minRows) * wave);
}

export interface StadiumDataset {
  sections: SectionMeta[];
  seats: SeatMeta[];
  sectionMap: Map<number, SectionMeta>;
  seatMap: Map<number, SeatMeta>;
  seatsBySection: Map<number, SeatMeta[]>;
}

let cachedDataset: StadiumDataset | null = null;

function buildStadiumDataset(): StadiumDataset {
  const sections: SectionMeta[] = [];
  const seats: SeatMeta[] = [];
  const sectionMap = new Map<number, SectionMeta>();
  const seatMap = new Map<number, SeatMeta>();
  const seatsBySection = new Map<number, SeatMeta[]>();

  const gapRad = (AISLE_GAP_DEG * Math.PI) / 180;
  let nextSectionId = 1;
  let nextSeatId = 1;

  for (const spec of TIER_SPECS) {
    const sectorSpan = (Math.PI * 2) / spec.sectionCount;

    for (let s = 0; s < spec.sectionCount; s++) {
      const startAngle = s * sectorSpan + gapRad * 0.5;
      const endAngle = (s + 1) * sectorSpan - gapRad * 0.5;
      const midAngle = (startAngle + endAngle) * 0.5;
      const stand = standAtAngle(midAngle);
      const rows = tierRowCount(spec, midAngle);
      const sectionId = nextSectionId++;
      const code = String(spec.codeStart + s);

      // Estimate seats per row using arc length at the middle row
      const midRow = rows * 0.5;
      const midRX = spec.baseRX + midRow * spec.tread;
      const midRZ = spec.baseRZ + midRow * spec.tread;
      const dx = -midRX * Math.sin(midAngle);
      const dz = midRZ * Math.cos(midAngle);
      const arcPerRad = Math.hypot(dx, dz);
      const seatsPerRow = Math.max(8, Math.floor(((endAngle - startAngle) * arcPerRad) / spec.seatSpacing));

      const sectionSeats: SeatMeta[] = [];
      let minPrice = Infinity;
      let maxPrice = -Infinity;
      let priceSum = 0;
      let viewSum = 0;
      let availableCount = 0;
      let maxContiguousAvailable = 0;
      let posXSum = 0;
      let posYSum = 0;
      let posZSum = 0;

      for (let r = 0; r < rows; r++) {
        const rx = spec.baseRX + r * spec.tread;
        const rz = spec.baseRZ + r * spec.tread;
        const y = spec.baseY + r * spec.rise;
        const covered = isSeatCovered(spec.id, r, rows);

        // Build deterministic clustered availability runs across each row (~32% available)
        const rowAvail: boolean[] = new Array(seatsPerRow).fill(false);
        let cursor = Math.floor(hash01(sectionId * 131 + r * 37) * 5);
        while (cursor < seatsPerRow) {
          const runLen = 2 + Math.floor(hash01(sectionId * 97 + r * 53 + cursor * 17) * 5); // 2..6
          for (let k = 0; k < runLen && cursor + k < seatsPerRow; k++) {
            rowAvail[cursor + k] = true;
          }
          const soldGap = 5 + Math.floor(hash01(sectionId * 71 + r * 29 + cursor * 41) * 11); // 5..15
          cursor += runLen + soldGap;
        }
        // Guarantee every section has at least one 4-seat block in a desirable mid-row
        if (r === Math.floor(rows * 0.4) && seatsPerRow >= 6) {
          const start = Math.max(0, Math.floor((seatsPerRow - 4) * 0.5));
          for (let k = 0; k < 4; k++) rowAvail[start + k] = true;
        }

        let currentRun = 0;
        for (let k = 0; k < seatsPerRow; k++) {
          const u = seatsPerRow > 1 ? k / (seatsPerRow - 1) : 0.5;
          const angle = startAngle + (endAngle - startAngle) * (0.04 + u * 0.92);
          const x = rx * Math.cos(angle);
          const z = rz * Math.sin(angle);
          const price = computeSeatPriceZAR(spec.id, angle, r, rows);
          const viewScore = computeViewScore(spec.id, angle, r, rows, rx, rz);
          const centrality = Math.abs(Math.cos(angle));
          const available = rowAvail[k];

          if (available) {
            availableCount++;
            currentRun++;
            if (currentRun > maxContiguousAvailable) maxContiguousAvailable = currentRun;
          } else {
            currentRun = 0;
          }

          const seat: SeatMeta = {
            id: nextSeatId++,
            sectionId,
            sectionCode: code,
            tier: spec.id,
            tierLabel: spec.label,
            stand,
            row: r + 1,
            seatNumber: k + 1,
            price,
            viewScore,
            covered,
            available,
            angle,
            pos: [x, y, z],
            perks: seatPerks(spec.id, centrality, covered),
          };

          sectionSeats.push(seat);
          seats.push(seat);
          seatMap.set(seat.id, seat);

          if (price < minPrice) minPrice = price;
          if (price > maxPrice) maxPrice = price;
          priceSum += price;
          viewSum += viewScore;
          posXSum += x;
          posYSum += y;
          posZSum += z;
        }
      }

      const count = sectionSeats.length;
      const meta: SectionMeta = {
        id: sectionId,
        code,
        tier: spec.id,
        tierLabel: spec.label,
        stand,
        startAngle,
        endAngle,
        midAngle,
        rows,
        seatsPerRow,
        minPrice,
        maxPrice,
        avgPrice: Math.round(priceSum / count),
        avgViewScore: Math.round(viewSum / count),
        availableCount,
        maxContiguousAvailable,
        covered: spec.id >= 1,
        centerPos: [posXSum / count, posYSum / count, posZSum / count],
      };

      sections.push(meta);
      sectionMap.set(sectionId, meta);
      seatsBySection.set(sectionId, sectionSeats);
    }
  }

  return { sections, seats, sectionMap, seatMap, seatsBySection };
}

export function getStadiumDataset(): StadiumDataset {
  if (!cachedDataset) {
    cachedDataset = buildStadiumDataset();
  }
  return cachedDataset;
}

export function filterSections(
  sections: SectionMeta[],
  filters: FilterState,
  partySize: number
): SectionMeta[] {
  const filtered = sections.filter((sec) => {
    if (filters.stand !== 'ALL' && sec.stand !== filters.stand) return false;
    if (filters.tier !== 'ALL' && sec.tier !== filters.tier) return false;
    if (sec.maxPrice < filters.minPrice || sec.minPrice > filters.maxPrice) return false;
    if (sec.availableCount < partySize) return false;
    return true;
  });

  const sorted = [...filtered];
  if (filters.sortBy === 'price-asc') {
    sorted.sort((a, b) => a.minPrice - b.minPrice || b.avgViewScore - a.avgViewScore);
  } else if (filters.sortBy === 'view-desc') {
    sorted.sort((a, b) => b.avgViewScore - a.avgViewScore || a.minPrice - b.minPrice);
  } else {
    // Best value = view score balanced against price
    sorted.sort((a, b) => {
      const va = a.avgViewScore / Math.sqrt(a.avgPrice / 500);
      const vb = b.avgViewScore / Math.sqrt(b.avgPrice / 500);
      return vb - va;
    });
  }
  return sorted;
}

export function formatZAR(amount: number): string {
  return `R${amount.toLocaleString('en-ZA')}`;
}
