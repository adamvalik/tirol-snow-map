import { describe, expect, it } from 'vitest';
import { joinNames, regionAt, roundCm, typicalRange, whereAndTypical } from '../../scripts/social/typical.mjs';

const square = (name: string, w: number, s: number, e: number, n: number) => ({
  name,
  bbox: [w, s, e, n] as [number, number, number, number],
  polygons: [[[[w, s], [e, s], [e, n], [w, n], [w, s]] as [number, number][]]],
});

describe('typical snow for headlines', () => {
  it('rounds to whole cm under 10 and to 5 cm above', () => {
    expect(roundCm(7.4)).toBe(7);
    expect(roundCm(37)).toBe(35);
    expect(roundCm(38)).toBe(40);
  });

  it('gives the middle half, not the extreme', () => {
    const r = typicalRange([30, 32, 35, 38, 40, 42, 119]);
    expect(r?.text).toBe('35 to 40 cm');
    expect(r?.high).toBeLessThan(119);
  });

  it('says about one amount when the middle half is narrow', () => {
    expect(typicalRange([20, 21, 21, 22])?.text).toBe('about 20 cm');
  });

  it('finds the region a point lies in', () => {
    const a = square('Schnals Ridge', 10, 46, 11, 47);
    const b = square('Ortler Range', 11, 46, 12, 47);
    expect(regionAt([a, b], 10.5, 46.5)?.name).toBe('Schnals Ridge');
    expect(regionAt([a, b], 11.5, 46.5)?.name).toBe('Ortler Range');
    expect(regionAt([a, b], 13, 46.5)).toBeNull();
  });

  it('names the snowiest regions and leaves out the dry ones', () => {
    const a = square('Schnals Ridge', 10, 46, 11, 47);
    const b = square('Stubai Alps South', 11, 46, 12, 47);
    const c = square('Gröden Dolomites', 12, 46, 13, 47);
    const t = whereAndTypical(new Map([[a, [40, 45, 50]], [b, [30, 35, 38]], [c, [1, 2, 2]]]));
    expect(t?.where).toBe('Schnals Ridge and Stubai Alps South');
    expect(t?.text).toBe('35 to 45 cm');
  });

  it('joins names in plain English', () => {
    expect(joinNames(['A'])).toBe('A');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B and C');
  });
});
