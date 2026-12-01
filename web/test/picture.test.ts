import { describe, expect, it } from 'vitest';
import type { PointSnow } from '../src/snow.ts';
import {
  activityName,
  heroKind,
  heroNumber,
  pictureCredits,
  pictureFileName,
  snowDating,
  trackNumbers,
  trackSubline,
  tourDay,
  viewSubline,
} from '../src/picture/texts.ts';

/** A track as runs of points: [count, state, view age]. */
function along(runs: [number, PointSnow, number | null][]) {
  const states: PointSnow[] = [];
  const ages: (number | null)[] = [];
  for (const [n, state, age] of runs) for (let i = 0; i < n; i++) states.push(state), ages.push(age);
  return { states, ages };
}

const NOV = { date: '2026-11-21', oldest: '2026-11-08', tourDay: null };

describe('snowDating, one test per row of the design table', () => {
  it('gives one date when a single pass saw every seen point', () => {
    expect(snowDating({ ...NOV, ...along([[90, 'snow', 0], [10, 'unseen', null]]) })).toEqual({ snow: 'snow seen from space 21 Nov', line: null });
  });

  it('gives the range and no pass line when earlier passes saw a tenth or less', () => {
    expect(snowDating({ ...NOV, ...along([[92, 'snow', 0], [8, 'bare', 8]]) })).toEqual({ snow: 'snow seen from space 13–21 Nov', line: null });
  });

  // The real track of #92: Pennes to Campolasta, data of 21 Nov.
  const pennes = along([[29, 'snow', 0], [49, 'snow', 3], [12, 'bare', 5], [6, 'snow', 8], [4, 'unseen', null]]);

  it('adds the pass line when earlier passes saw more than a tenth', () => {
    expect(snowDating({ ...NOV, ...pennes })).toEqual({
      snow: 'snow seen from space 13–21 Nov',
      line: '29% of the track seen on 21 Nov, 67% 3–8 days before.',
    });
  });

  it('says "the tour day" when the newest pass is the day in the GPX file', () => {
    expect(snowDating({ ...NOV, tourDay: '2026-11-21', ...pennes }).line).toBe('29% of the track seen on the tour day, 67% 3–8 days before.');
  });

  it('says so when the newest pass saw none of the track', () => {
    expect(snowDating({ ...NOV, ...along([[50, 'snow', 3], [46, 'bare', 8], [4, 'unseen', null]]) })).toEqual({
      snow: 'snow seen from space 13–18 Nov',
      line: 'Not seen on 21 Nov, the newest pass. 96% seen 3–8 days before.',
    });
  });

  it('gives the span of the composite when no pass saw the track clearly', () => {
    expect(snowDating({ ...NOV, ...along([[100, 'unseen', null]]) })).toEqual({ snow: 'no clear view from space 8–21 Nov', line: null });
  });

  it('says nothing for a track outside the grid, and writes a range across a month end', () => {
    expect(snowDating({ ...NOV, ...along([[10, null, null]]) })).toEqual({ snow: null, line: null });
    const s = snowDating({ date: '2026-11-03', oldest: '2026-10-20', tourDay: null, ...along([[60, 'snow', 0], [40, 'snow', 6]]) });
    expect(s).toEqual({ snow: 'snow seen from space 28 Oct – 3 Nov', line: '60% of the track seen on 3 Nov, 40% 6 days before.' });
  });
});

describe('track texts', () => {
  it('names activities as the apps write them, and nothing it does not know', () => {
    expect(activityName('hiking')).toBe('Hike');
    expect(activityName('backcountry_skiing')).toBe('Ski tour');
    expect(activityName('Ski Touring')).toBe('Ski tour');
    expect(activityName('resort_skiing')).toBe('Ski');
    expect(activityName('trail_running')).toBe('Run');
    expect(activityName('mountain_biking')).toBe('Ride');
    expect(activityName('9')).toBeNull();
    expect(activityName(null)).toBeNull();
  });

  it('takes the tour day in local time', () => {
    expect(tourDay('2026-10-17T22:30:00.000Z')).toBe('2026-10-18');
    expect(tourDay(null)).toBeNull();
  });

  it('builds the subline from what the file and the data have', () => {
    const snow = 'snow seen from space 13–16 Oct';
    expect(trackSubline({ activity: 'hiking', time: '2026-10-18T08:00:00Z', snow })).toBe('Hike, Sun 18 Oct 2026, snow seen from space 13–16 Oct');
    expect(trackSubline({ activity: null, time: null, snow })).toBe('Snow seen from space 13–16 Oct');
    expect(trackSubline({ activity: null, time: null, snow: null })).toBe('');
  });

  it('gives four numbers, fewer without heights or a clear view', () => {
    const stats = { distanceM: 5234, ascentM: 651.6, highest: [11.6, 46.5, 2501.2] as [number, number, number] };
    expect(trackNumbers(stats, 0.69).map((n) => `${n.value} ${n.label}`)).toEqual(['5.2 km', '652 m up', '2,501 m top', '69% on snow']);
    expect(trackNumbers({ distanceM: 12_340, ascentM: null, highest: null }, 0.4).map((n) => n.value)).toEqual(['12.3', '40%']);
    expect(trackNumbers(stats, null)).toHaveLength(3);
  });
});

describe('view texts', () => {
  it('picks the hero by the top snow layer that is on', () => {
    expect(heroKind(['snow', 'stations', 'forecast', 'depth'])).toBe('forecast');
    expect(heroKind(['snow', 'depth'])).toBe('depth');
    expect(heroKind(['cover', 'stations'])).toBe('cover');
    expect(heroKind(['stations', 'hillshade'])).toBe('stations');
    expect(heroKind(['hillshade', 'sun'])).toBeNull();
  });

  it('writes the hero number, and none when there is no snow', () => {
    expect(heroNumber('forecast', 96.4)).toEqual({ value: '96 cm', label: 'new snow, highest in view' });
    expect(heroNumber('depth', 142, true)).toEqual({ value: '142 cm', label: 'estimated snow depth here' });
    expect(heroNumber('cover', 0.384)).toEqual({ value: '38%', label: 'of the view under snow' });
    expect(heroNumber('cover', 0)).toBeNull();
    expect(heroNumber('stations', 0.2)).toBeNull();
    expect(heroNumber('forecast', null)).toBeNull();
  });

  it('says what the view shows and when, in local time', () => {
    expect(viewSubline('forecast', { forecastUntil: '2026-10-23T04:00:00Z' })).toBe('Forecast: new snow by Fri 23 Oct, 06:00');
    expect(viewSubline('cover', { cover: ['2026-11-08', '2026-11-21'] })).toBe('Snow seen from space, 8–21 Nov');
    expect(viewSubline('depth', { depthDay: '2026-10-20' })).toBe('Snow depth estimate, 20 Oct');
    expect(viewSubline('stations', { stationsAt: '2026-12-01T13:00:00Z' })).toBe('Snow depth at weather stations, Tue 1 Dec, 14:00');
    expect(viewSubline(null, {})).toBeNull();
  });
});

describe('pictureCredits', () => {
  it('credits every source in the picture and adds the avalanche line with snow', () => {
    expect(pictureCredits({ layers: ['snow', 'stations', 'forecast'], sensor: 'Sentinel-2' })).toBe(
      '© OpenStreetMap contributors, © Mapterhorn, snow Copernicus Sentinel-2, stations Province of Bolzano and avalanche.report, forecast Open-Meteo (CC BY 4.0). Not for avalanche decisions.',
    );
    expect(pictureCredits({ layers: ['hillshade', 'satellite'], sensor: 'Sentinel-2' })).toBe(
      '© OpenStreetMap contributors, © Mapterhorn, image Copernicus Sentinel-2.',
    );
    expect(pictureCredits({ layers: ['hillshade'], sensor: 'MODIS', snowAlong: true })).toBe(
      '© OpenStreetMap contributors, © Mapterhorn, snow Copernicus Land Monitoring Service. Not for avalanche decisions.',
    );
  });
});

describe('pictureFileName', () => {
  it('makes a plain file name from the title and the day', () => {
    expect(pictureFileName('Seiser Alm & Schlern', '2026-10-18')).toBe('cimamap-seiser-alm-schlern-2026-10-18.jpg');
    expect(pictureFileName('Großer Möseler / Gran Mesule', null)).toBe('cimamap-grosser-moseler-gran-mesule.jpg');
    expect(pictureFileName('', null)).toBe('cimamap.jpg');
  });
});
