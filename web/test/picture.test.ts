import { describe, expect, it } from 'vitest';
import { type Box, drawnBoxes, FORMATS, type Measure, type PictureContent, type PictureFormat, type PictureLayout, pictureLayout, STORY_COVERED, type TextBox, wrap } from '../src/picture/layout.ts';
import { heroLegend, profileKey, profileShape } from '../src/picture/parts.ts';
import { coverShare, median, snowClassLabel, topSnowClass, viewTitle } from '../src/picture/view.ts';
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
    expect(heroNumber('forecast', '50–100 cm')).toEqual({ value: '50–100 cm', label: 'new snow, most in view' });
    expect(heroNumber('depth', 142, true)).toEqual({ value: '142 cm', label: 'estimated snow depth here' });
    expect(heroNumber('cover', 0.384)).toEqual({ value: '38%', label: 'of the view under snow' });
    expect(heroNumber('cover', 0)).toBeNull();
    expect(heroNumber('stations', 0.2)).toBeNull();
    expect(heroNumber('forecast', null)).toBeNull();
    expect(heroNumber('stations', 87)).toEqual({ value: '87 cm', label: 'deepest at a station in view' });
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

describe('pictureLayout', () => {
  // Barlow's letters average about half the font size; the frame measures with canvas instead.
  const measure: Measure = (text, font) => text.length * font.size * 0.5;
  const track: PictureContent = {
    kind: 'track',
    title: 'Seiser Alm & Schlern',
    subline: 'Hike, Sun 18 Oct 2026, snow seen from space 13–21 Nov',
    numbers: [
      { value: '5.2', label: 'km' },
      { value: '652', label: 'm up' },
      { value: '2,501', label: 'm top' },
      { value: '69%', label: 'on snow' },
    ],
    profile: true,
    passLine: '29% of the track seen on the tour day, 67% 3–8 days before.',
    legend: false,
    credits: pictureCredits({ layers: ['snow', 'stations', 'forecast', 'satellite'], sensor: 'Sentinel-2', snowAlong: true }),
    qr: false,
  };
  const view: PictureContent = {
    ...track,
    kind: 'view',
    title: 'Wilde Kreuzspitze / Picco della Croce',
    subline: 'Forecast: new snow by Fri 23 Oct, 06:00',
    numbers: [{ value: '96 cm', label: 'new snow, highest in view' }],
    profile: false,
    passLine: null,
    legend: true,
  };
  const formats = Object.keys(FORMATS) as PictureFormat[];
  const cases = formats.flatMap((f) => [track, view, { ...track, qr: true }, { ...view, qr: true }].map((c) => [f, c] as const));

  const parts = (l: PictureLayout): [string, Box][] =>
    Object.entries({ title: l.title, subline: l.subline, numbers: l.numbers, profile: l.profile, key: l.profileKey, pass: l.passLine, legend: l.legend, brand: l.brand, credits: l.credits, qr: l.qr }).filter(
      (e): e is [string, Box] => e[1] !== null,
    );
  const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it.each(cases)('keeps every part of %s inside the picture, apart and within its width', (format, c) => {
    const l = pictureLayout(format, c, measure);
    expect([l.w, l.h]).toEqual([FORMATS[format].w, FORMATS[format].h]);
    const ps = parts(l);
    for (const [name, b] of ps) {
      expect(b.x, name).toBeGreaterThanOrEqual(0);
      expect(b.y, name).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w, name).toBeLessThanOrEqual(l.w);
      expect(b.y + b.h, name).toBeLessThanOrEqual(l.h);
      if ('lines' in b) for (const line of (b as TextBox).lines) expect(measure(line, (b as TextBox).font), `${name}: ${line}`).toBeLessThanOrEqual(b.w);
    }
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) expect(overlap(ps[i][1], ps[j][1]), `${ps[i][0]} and ${ps[j][0]}`).toBe(false);
    // The track goes where nothing is drawn, with room to be seen.
    for (const [name, b] of ps) expect(overlap(l.free, b), `free box and ${name}`).toBe(false);
    // A share of the height Instagram leaves free on a story, less with a QR code beside the brand.
    const usable = l.h - (format === 'story' ? STORY_COVERED.top + STORY_COVERED.bottom : 0);
    expect(l.free.h).toBeGreaterThan(usable * (c.qr ? 0.25 : 0.3));
    expect(l.free.w).toBeGreaterThan(l.w * 0.38);
    if (l.card) for (const [name, b] of ps.filter(([n]) => n !== 'credits')) expect(b.y + b.h, name).toBeLessThanOrEqual(l.card.y + l.card.h);
  });

  it.each(formats.filter((f) => f !== 'wide'))('puts the title in the sky band and the numbers on the scrim (%s)', (format) => {
    const l = pictureLayout(format, track, measure);
    expect(l.sky).toBeGreaterThan(l.subline!.y + l.subline!.h);
    expect(l.h - l.scrim).toBeLessThan(l.numbers!.y - 100);
    expect(l.free.y).toBeGreaterThan(l.subline!.y + l.subline!.h);
  });

  it('keeps a story readable inside Instagram\'s covered zones, the track too', () => {
    for (const c of [track, view, { ...track, qr: true }]) {
      const l = pictureLayout('story', c, measure);
      for (const [name, b] of [...parts(l), ['free', l.free] as [string, Box]]) {
        expect(b.y, name).toBeGreaterThanOrEqual(STORY_COVERED.top);
        expect(b.y + b.h, name).toBeLessThanOrEqual(l.h - STORY_COVERED.bottom);
      }
    }
  });

  it('shrinks a long title, then breaks it, and never lets it run off', () => {
    const l = pictureLayout('portrait', view, measure);
    expect(l.title.font.size).toBeLessThan(78);
    expect(l.title.font.size).toBeGreaterThanOrEqual(78 * 0.75);
    expect(l.title.lines.join(' ')).toBe(view.title);
    const huge = pictureLayout('portrait', { ...view, title: 'Hoher Ferner '.repeat(20) }, measure);
    expect(huge.title.lines).toHaveLength(2);
    expect(huge.title.lines[1].endsWith('…')).toBe(true);
  });

  it('leaves out what a picture does not have', () => {
    const bare = pictureLayout('portrait', { ...view, subline: null, numbers: [], legend: false }, measure);
    expect([bare.subline, bare.numbers, bare.profile, bare.legend, bare.qr]).toEqual([null, null, null, null, null]);
    // A bigger free box without the numbers.
    expect(bare.free.h).toBeGreaterThan(pictureLayout('portrait', view, measure).free.h);
  });

  it.each(cases)('keeps summit labels off every drawn part of %s, and off nothing of the free box (#144)', (format, c) => {
    const l = pictureLayout(format, c, measure);
    const drawn = drawnBoxes(l, measure);
    const inside = (a: Box, b: Box) => b.x <= a.x && b.y <= a.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
    // Every part the frame draws over the map lies inside a box, with room around it; the numbers
    // as far as their texts reach.
    for (const [name, b] of parts(l)) {
      const n = name === 'numbers' ? l.numbers! : null;
      const reach = n ? Math.min(b.w, Math.max(...n.items.map((it, i) => it.x - b.x + (i ? 30 : 0) + measure(it.value, n.value)))) : b.w;
      expect(drawn.some((d) => inside({ x: b.x - 8, y: b.y - 8, w: reach + 16, h: b.h + 16 }, d)), name).toBe(true);
    }
    // The track's own room stays as it is: labels there are kept.
    for (const d of drawn) expect(overlap(l.free, d), `free box and ${JSON.stringify(d)}`).toBe(false);
  });

  it('keeps the labels beside a view\'s one number (#144)', () => {
    const l = pictureLayout('square', view, measure);
    const numbers = drawnBoxes(l, measure).find((d) => d.y < l.numbers!.y && d.y + d.h > l.numbers!.y + l.numbers!.h)!;
    // "96 cm" and "NEW SNOW, HIGHEST IN VIEW" reach less than half across.
    expect(numbers.x + numbers.w).toBeLessThan(l.w / 2);
    expect(numbers.x + numbers.w).toBeGreaterThan(l.numbers!.x + measure(view.numbers[0].label.toUpperCase(), l.numbers!.label));
  });

  it('wraps at spaces and cuts the last line with an ellipsis', () => {
    const font = { size: 10, weight: 400 } as const;
    expect(wrap('one two three four', 45, font, measure)).toEqual(['one two', 'three', 'four']);
    expect(wrap('one two three four', 45, font, measure, 2)).toEqual(['one two', 'three…']);
    expect(wrap('Hochwilde', 30, font, measure, 1)).toEqual(['Hochw…']);
  });
});

describe('the drawn parts', () => {
  const box = { x: 72, y: 1000, w: 936, h: 120 };
  // Five points 1 km apart, climbing 100 m each.
  const points = [0, 1, 2, 3, 4].map((k) => ({ distM: k * 1000, ele: 1500 + k * 100 }));

  it('draws the profile across the box, the highest point near the top', () => {
    const p = profileShape(points, ['bare', 'bare', 'snow', 'snow', 'snow'], [0, 0, 0, 0, 0], box)!;
    expect(p.line[0]).toEqual([72, 1120 - (40 / 460) * 120]);
    expect(p.line[4][0]).toBe(72 + 936);
    expect(p.line[4][1]).toBeCloseTo(1000 + (20 / 460) * 120);
    // Two runs: bare for the first two segments, then snow; each closed down to the ground line.
    expect(p.runs.map((r) => r.state)).toEqual(['bare', 'snow']);
    expect(p.runs[0].polygon).toHaveLength(5);
    expect(p.runs[0].polygon[0]).toEqual([72, 1120]);
    expect(p.runs[1].polygon.at(-1)).toEqual([1008, 1120]);
  });

  it('splits a run where an earlier pass saw the snow, and leaves out points off the grid', () => {
    const p = profileShape(points, ['snow', 'snow', null, 'unseen', 'unseen'], [0, 3, null, null, null], box)!;
    expect(p.runs.map((r) => `${r.state}${r.earlier ? ' earlier' : ''}`)).toEqual(['snow', 'snow earlier', 'unseen']);
  });

  it('needs two heights', () => {
    expect(profileShape([{ distM: 0, ele: 1500 }, { distM: 10, ele: null }], ['snow', 'snow'], [0, 0], box)).toBeNull();
  });

  it('keys only what the profile shows', () => {
    expect(profileKey(['snow', 'bare', null], [0, 0, null]).map((k) => k.label)).toEqual(['snow', 'bare']);
    expect(profileKey(['snow', 'unseen'], [2, null]).map((k) => k.label)).toEqual(['snow', 'not seen (cloud)', 'paler: earlier pass']);
  });

  it('gives each snow layer its legend in the map colours', () => {
    const forecast = heroLegend('forecast');
    expect(forecast).toMatchObject({ kind: 'ramp', title: 'New snow, cm', ticks: ['1', '5', '20', '50', '100', '200'] });
    expect(forecast.kind === 'ramp' && forecast.colors).toHaveLength(6);
    expect(heroLegend('depth')).toMatchObject({ title: 'Estimated snow depth, cm' });
    expect(heroLegend('cover')).toMatchObject({ kind: 'keys', title: 'Snow seen from space' });
  });
});

describe('view numbers and title', () => {
  it('shares the cells seen clear that lie under snow', () => {
    expect(coverShare(['snow', 'snow', 'bare', 'unseen', null])).toBeCloseTo(2 / 3);
    expect(coverShare(['unseen', null])).toBeNull();
  });

  it('takes the median', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it('finds the deepest snow class in a forecast frame by its colour', () => {
    const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    const cells = [[0, 0, 0, 0], [...rgb('#6fb1ea'), 215], [...rgb('#1f5cb4'), 215], [...rgb('#a9d4f5'), 215]];
    expect(topSnowClass(cells)).toBe(4);
    expect(snowClassLabel(4)).toBe('50–100 cm');
    expect(topSnowClass([[0, 0, 0, 0]])).toBeNull();
  });

  it('names a view after the summit nearest its middle', () => {
    const summits = [
      { name: 'Ortler / Ortles', lon: 10.54493, lat: 46.5091 },
      { name: 'Monte Cevedale', lon: 10.61659, lat: 46.44365 },
    ];
    expect(viewTitle(summits, [10.6, 46.45], 10_000, 12)).toBe('Monte Cevedale');
    expect(viewTitle(summits, [11.35, 46.5], 10_000, 12)).toBe('South Tyrol');
    expect(viewTitle(summits, [10.6, 46.45], 10_000, 8.5)).toBe('South Tyrol');
  });
});
