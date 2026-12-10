export interface RegionLike {
  name: string;
  bbox: [number, number, number, number];
  polygons: [number, number][][][];
}
export interface TypicalRange {
  low: number;
  high: number;
  median: number;
  n: number;
  text: string;
}
export function quantile(sorted: number[], q: number): number | null;
export function roundCm(v: number): number;
export function typicalRange(values: number[]): TypicalRange | null;
export function regionAt<R extends RegionLike>(regions: R[], lon: number, lat: number): R | null;
export function regionName(r: RegionLike): string;
export function joinNames(names: string[]): string;
export function whereAndTypical<R extends RegionLike>(
  groups: Map<R, number[]>,
  opts?: { share?: number; max?: number; minCount?: number; minCm?: number },
): ({ regions: R[]; where: string } & TypicalRange) | null;
