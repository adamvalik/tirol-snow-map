import { readFileSync } from 'node:fs';
import { DOMParser } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';
import { distanceM, lineLengthM } from '../../shared/geo.ts';
import { parseGpx, trimEnds } from '../src/gpx.ts';
import {
  bestInGroup,
  cameraGroups,
  type CameraResult,
  fitError,
  fitStep,
  HIDDEN_MAX,
  hiddenShare,
  leastHidden,
  placement,
  trackExtentM,
  trackZoomLimit,
} from '../src/picture/camera.ts';

const xml = (text: string) => new DOMParser().parseFromString(text, 'application/xml') as unknown as Document;
const seiser = parseGpx(readFileSync(new URL('../../fixtures/gpx/track-ele.gpx', import.meta.url), 'utf8'), xml).lines;
// The long line of the mock-ups, up the Sarntal from Sarnthein to Pens (16 km south to north).
const sarntal = [[[11.3566, 46.643], [11.372, 46.667], [11.396, 46.697], [11.405, 46.726], [11.425, 46.757], [11.4151, 46.7807]]];
// The free box of a 3:4 Poster: 140 px margins on a 1080 px picture, at pixel ratio 2.
const BOX_W = (1080 - 280) / 2;

describe('trackZoomLimit', () => {
  it('lets a short track keep its surroundings', () => {
    expect(trackExtentM(seiser) / 1000).toBeCloseTo(5.1, 1);
    // Measured on the mock-ups: limit 13.07 for the Seiser Alm track.
    expect(trackZoomLimit(seiser, BOX_W)).toBeCloseTo(13.07, 1);
  });

  it('never holds a long track back below where its fit ends', () => {
    expect(trackExtentM(sarntal) / 1000).toBeCloseTo(16.2, 0);
    // Measured: the fit needed 11.03–11.28, the limit is 12.37.
    expect(trackZoomLimit(sarntal, BOX_W)).toBeCloseTo(12.37, 1);
  });

  it('keeps 2.5 km of ground for a walk around a hut, and never comes closer than 14.5', () => {
    const hut = [[[11.6, 46.5], [11.6005, 46.5003]]];
    // Any track under 10 km across keeps the same 2.5 km of ground as the Seiser Alm track.
    expect(trackZoomLimit(hut, BOX_W)).toBeCloseTo(trackZoomLimit(seiser, BOX_W), 2);
    expect(trackZoomLimit(hut, 2000)).toBe(14.5);
  });
});

describe('the terrain-aware fit', () => {
  const box = { l: 70, r: 470, t: 150, b: 380 };
  const at = (l: number, r: number, t: number, b: number) => [
    { x: l, y: t },
    { x: r, y: b },
  ];

  it('measures where the track lands and how much it must grow', () => {
    const p = placement(at(170, 370, 215, 315), box);
    expect(p.scale).toBe(2);
    expect(p.width).toBe(1);
    // A tall thin track is held by the height; it fills only part of the width.
    const tall = placement(at(260, 280, 150, 380), box);
    expect(tall.scale).toBe(1);
    expect(tall.width).toBeCloseTo(0.05);
  });

  it('pans to the middle and zooms in, damped', () => {
    const step = fitStep(placement(at(100, 300, 100, 200), box), box, 11, 13);
    expect(step!.dx).toBe(-70);
    expect(step!.dy).toBe(-115);
    // Twice as large is one zoom level; damped by 0.9.
    expect(step!.zoom).toBeCloseTo(11.9);
  });

  it('scores how far a round is from filling the box, so the best round can be kept', () => {
    const filled = placement(at(70, 470, 200, 330), box);
    expect(fitError(filled, box, 12, 13)).toBeCloseTo(0, 5);
    // Half the size, centred: one zoom level off.
    expect(fitError(placement(at(170, 370, 215, 315), box), box, 12, 13)).toBeCloseTo(1, 5);
    // The same at the zoom limit is as good as it gets.
    expect(fitError(placement(at(170, 370, 215, 315), box), box, 13, 13)).toBeCloseTo(0, 5);
    // A quarter of the box's width off to the left.
    expect(fitError(placement(at(-30, 370, 200, 330), box), box, 12, 13)).toBeCloseTo(0.25, 5);
  });

  it('stops when the track fills the box, or is centred at the limit', () => {
    expect(fitStep(placement(at(70, 470, 200, 330), box), box, 12, 13)).toBeNull();
    expect(fitStep(placement(at(170, 370, 215, 315), box), box, 13, 13)).toBeNull();
    // Not yet centred at the limit: still pans, without going past the limit.
    expect(fitStep(placement(at(100, 300, 215, 315), box), box, 13, 13)).toMatchObject({ dx: -70, zoom: 13 });
  });
});

describe('the ridge check', () => {
  // A ridge 3,000 m high between 11.45 and 11.46 E; the valley at 1,000 m elsewhere.
  const terrain = (lng: number) => (lng > 11.45 && lng < 11.46 ? 3000 : 1000);
  const camera = { lng: 11.4, lat: 46.5, alt: 2000 };

  it('counts the points behind the ridge', () => {
    const points = [
      [11.42, 46.5],
      [11.44, 46.5],
      [11.5, 46.5],
      [11.55, 46.5],
    ];
    expect(hiddenShare(points, camera, terrain)).toBe(0.5);
  });

  it('sees over the ridge from high enough, and skips points without terrain', () => {
    expect(hiddenShare([[11.5, 46.5]], { ...camera, alt: 6000 }, terrain)).toBe(0);
    expect(hiddenShare([[11.5, 46.5]], camera, () => null)).toBe(0);
  });
});

describe('the cameras tried when a ridge hides the track', () => {
  it('tries the nearest cameras first', () => {
    const groups = cameraGroups(58);
    expect(groups.map((g) => g.map((c) => `${c.turn}/${c.pitch}`))).toEqual([
      ['45/58', '-45/58'],
      ['0/50', '45/50', '-45/50'],
      ['90/58', '-90/58'],
      ['0/45', '45/45', '-45/45', '90/50', '-90/50'],
    ]);
  });

  const c = (turn: number, hidden: number, width: number): CameraResult => ({ turn, pitch: 58, hidden, width });

  it('keeps the camera of a group that hides little and fills most of the width', () => {
    expect(bestInGroup([c(45, 0.01, 0.5), c(-45, 0, 0.8)])).toMatchObject({ turn: -45 });
    expect(bestInGroup([c(45, 0.01, 0.9), c(-45, HIDDEN_MAX + 0.01, 1)])).toMatchObject({ turn: 45 });
    expect(bestInGroup([c(45, 0.1, 0.9)])).toBeNull();
  });

  it('keeps the camera that hides least when none passes', () => {
    expect(leastHidden(c(0, 0.18, 1), [c(45, 0.2, 1), c(90, 0.05, 0.3)])).toMatchObject({ turn: 90 });
    expect(leastHidden(c(0, 0.05, 1), [c(45, 0.05, 1)])).toMatchObject({ turn: 0 });
  });
});

describe('trimEnds', () => {
  // Points about 111 m apart going north, with heights.
  const north = (n: number, lat0 = 46.5) => Array.from({ length: n }, (_, i) => [11.5, lat0 + i * 0.001, 1000 + i]);

  it('cuts 300 m off each end', () => {
    const line = north(21);
    const t = trimEnds([line]);
    expect(t).toHaveLength(1);
    expect(distanceM(line[0], t[0][0])).toBeCloseTo(300, 0);
    expect(distanceM(t[0].at(-1)!, line.at(-1)!)).toBeCloseTo(300, 0);
    expect(lineLengthM(t[0])).toBeCloseTo(lineLengthM(line) - 600, 0);
    // Heights are interpolated at the cut.
    expect(t[0][0][2]).toBeCloseTo(1000 + 300 / distanceM(line[0], line[1]), 1);
  });

  it('takes at most a quarter of a short track at each end', () => {
    const line = north(5);
    expect(lineLengthM(trimEnds([line])[0])).toBeCloseTo(lineLengthM(line) / 2, 0);
  });

  it('drops a first segment that lies inside the cut', () => {
    const t = trimEnds([north(2), north(20, 46.6)]);
    expect(t).toHaveLength(1);
    expect(t[0][0][1]).toBeGreaterThan(46.6);
  });
});
