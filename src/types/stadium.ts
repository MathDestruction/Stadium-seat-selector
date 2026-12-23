export type CameraStage = 'landing' | 'explore' | 'section' | 'seated';

export type StandName =
  | 'West Grandstand'
  | 'East Stand'
  | 'North End'
  | 'South End';

/** 0 = Lower Bowl (100s), 1 = Club Tier (200s), 2 = Upper Tier (300s) */
export type TierId = 0 | 1 | 2;

export type SortMode = 'value' | 'price-asc' | 'view-desc';

export interface SectionMeta {
  id: number;
  code: string;
  tier: TierId;
  tierLabel: string;
  stand: StandName;
  startAngle: number;
  endAngle: number;
  midAngle: number;
  rows: number;
  seatsPerRow: number;
  minPrice: number;
  maxPrice: number;
  avgPrice: number;
  avgViewScore: number;
  availableCount: number;
  maxContiguousAvailable: number;
  covered: boolean;
  centerPos: [number, number, number];
}

export interface SeatMeta {
  id: number;
  sectionId: number;
  sectionCode: string;
  tier: TierId;
  tierLabel: string;
  stand: StandName;
  row: number;
  seatNumber: number;
  price: number;
  viewScore: number;
  covered: boolean;
  available: boolean;
  angle: number;
  pos: [number, number, number];
  perks: string[];
}

export interface FilterState {
  stand: StandName | 'ALL';
  tier: TierId | 'ALL';
  minPrice: number;
  maxPrice: number;
  sortBy: SortMode;
}

export interface HoverTarget {
  kind: 'section' | 'seat';
  sectionId: number;
  seatId?: number;
  previewSeatIds?: number[];
  screenX: number;
  screenY: number;
}

export interface CameraSnapshot {
  stage: CameraStage;
  azimuth: number;
  radius: number;
  target: [number, number, number];
}
