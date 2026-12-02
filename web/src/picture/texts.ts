// The words on a share picture (docs/design/share-snapshot.md): the subline, the snow dating along
// a track, the numbers, the hero number of a view, the credits and the file name. Pure functions,
// so the frame, the tests and a later link preview use the same words.

import { TZ } from '../format.ts';
import type { TrackStats } from '../gpx.ts';
import { dayRange, isoBefore, type PointSnow, snowPasses } from '../snow.ts';
import type { LayerKey } from '../viewState.ts';

export const APP_NAME = 'Cima Map';
export const ADDRESS = 'cimamap.com';

/** "29%": the picture writes shares without the space the panels use, to keep the numbers short. */
export const pct = (x: number): string => `${Math.round(x * 100)}%`;

/** Earlier passes get the pass line once they saw more than this share of the track. */
const EARLIER_PASSES_NAMED = 0.1;

/** The snow part of a track's subline, and the pass line under the profile; null where there is none. */
export interface SnowDating {
  snow: string | null;
  line: string | null;
}

/**
 * When the snow along a track was seen ("Dating the snow along the track" in the design).
 * `states` and `ages` come from `gpxSnow()`; `date` is the newest pass of the composite and
 * `oldest` its oldest pass; `tourDay` the GPX file's day (YYYY-MM-DD) or null.
 */
export function snowDating(a: {
  states: readonly PointSnow[];
  ages: readonly (number | null)[];
  date: string;
  oldest: string;
  tourDay: string | null;
}): SnowDating {
  if (!a.states.some((s) => s !== null)) return { snow: null, line: null };
  const p = snowPasses({ points: [...a.states], ages: [...a.ages] });
  if (!p) return { snow: `no clear view from space ${dayRange(a.oldest, a.date)}`, line: null };
  const snow = `snow seen from space ${dayRange(isoBefore(a.date, p.oldest), isoBefore(a.date, p.newest))}`;
  if (p.earlier <= EARLIER_PASSES_NAMED || !p.earlierDays) return { snow, line: null };
  const [lo, hi] = p.earlierDays;
  const before = lo === hi ? `${lo} day${lo === 1 ? '' : 's'} before` : `${lo}–${hi} days before`;
  const newest = a.date === a.tourDay ? 'the tour day' : dayRange(a.date, a.date);
  const line = p.onNewest
    ? `${pct(p.onNewest)} of the track seen on ${newest}, ${pct(p.earlier)} ${before}.`
    : `Not seen on ${newest}, the newest pass. ${pct(p.earlier)} seen ${before}.`;
  return { snow, line };
}

/** GPX <type> values as apps write them (Garmin, Strava, Komoot, Suunto), in the picture's words. */
const ACTIVITIES: [RegExp, string][] = [
  [/^(backcountry|touring|tour)_?ski|^ski_?tour|^skitour/, 'Ski tour'],
  [/^(resort|alpine|downhill)_?ski|^ski(ing)?$/, 'Ski'],
  [/^snowshoe/, 'Snowshoe hike'],
  [/^(cross_?country|nordic)_?ski/, 'Cross-country ski'],
  [/^via_?ferrata/, 'Via ferrata'],
  [/^(mountaineering|climbing|alpinism)/, 'Mountaineering'],
  [/^(trail_?)?run/, 'Run'],
  [/^(hike|hiking|trekking)/, 'Hike'],
  [/^walk/, 'Walk'],
  [/^(cycling|biking|ride|road_?cycling|road_?biking|mountain_?biking|mtb|gravel|e_?bike)/, 'Ride'],
];

/** "Hike" for "hiking", "Ski tour" for "backcountry_skiing"; null for numbers and unknown words. */
export function activityName(activity: string | null): string | null {
  if (!activity) return null;
  const key = activity.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return ACTIVITIES.find(([re]) => re.test(key))?.[1] ?? null;
}

/** The local day (Europe/Rome) of an ISO time, as YYYY-MM-DD; null without a time. */
export function tourDay(time: string | null): string | null {
  if (!time) return null;
  const t = Date.parse(time);
  if (!Number.isFinite(t)) return null;
  // en-CA writes dates as YYYY-MM-DD.
  return new Date(t).toLocaleDateString('en-CA', { timeZone: TZ });
}

/** "Sun 18 Oct 2026" for a YYYY-MM-DD day. */
export function longDay(day: string): string {
  return new Date(`${day}T12:00:00Z`)
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .replace(',', '');
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Hike, Sun 18 Oct 2026, snow seen from space 13–16 Oct"; the parts the file and the data have. */
export function trackSubline(a: { activity: string | null; time: string | null; snow: string | null }): string {
  const day = tourDay(a.time);
  const parts = [activityName(a.activity), day && longDay(day), a.snow].filter((x): x is string => !!x);
  return sentence(parts.join(', '));
}

/** The snow layer a view picture is about, in the order the design picks them; null when none is on. */
export type HeroKind = 'forecast' | 'depth' | 'cover' | 'stations';

export function heroKind(layers: readonly LayerKey[]): HeroKind | null {
  if (layers.includes('forecast')) return 'forecast';
  if (layers.includes('depth')) return 'depth';
  if (layers.includes('snow') || layers.includes('cover')) return 'cover';
  if (layers.includes('stations')) return 'stations';
  return null;
}

/** A number and its label, as the frame draws them. */
export interface PictureNumber {
  value: string;
  label: string;
}

/**
 * The hero number of a view picture. `value` is the most new snow in view as a snow class label
 * ("50–100 cm": the forecast pictures hold classes) for forecast, cm for depth and stations, a
 * share (0–1) for cover; `here` says a depth is at the selected point rather than the median in
 * view. Null when there is nothing worth showing (no snow in view).
 */
export function heroNumber(kind: HeroKind, value: number | string | null, here = false): PictureNumber | null {
  if (value === null) return null;
  if (kind === 'forecast') return typeof value === 'string' ? { value, label: 'new snow, most in view' } : null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (kind === 'cover') return value > 0 ? { value: pct(value), label: 'of the view under snow' } : null;
  const cm = Math.round(value);
  if (cm < 1) return null;
  const label = here ? 'estimated snow depth here' : kind === 'depth' ? 'estimated snow depth, middle of the view' : 'deepest at a station in view';
  return { value: `${cm.toLocaleString('en-GB')} cm`, label };
}

/** "Fri 23 Oct, 06:00" in local time. */
function dayTime(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ }).replace(',', '');
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  return `${day}, ${time}`;
}

/**
 * What a view picture shows and when. `cover` is the composite's oldest and newest pass: as on a
 * track, a view's snow comes from several passes, so the picture gives the range.
 */
export function viewSubline(
  kind: HeroKind | null,
  when: { forecastUntil?: string; cover?: [string, string]; depthDay?: string; stationsAt?: string },
): string | null {
  if (kind === 'forecast' && when.forecastUntil) return `Forecast: new snow by ${dayTime(when.forecastUntil)}`;
  if (kind === 'depth' && when.depthDay) return `Snow depth estimate, ${dayRange(when.depthDay, when.depthDay)}`;
  if (kind === 'cover' && when.cover) return `Snow seen from space, ${dayRange(...when.cover)}`;
  if (kind === 'stations' && when.stationsAt) return `Snow depth at weather stations, ${dayTime(when.stationsAt)}`;
  return null;
}

/**
 * A track's numbers: distance, climb, highest point and share on snow. Without heights only
 * distance and share on snow; without a clear view of any point no share on snow.
 */
export function trackNumbers(stats: Pick<TrackStats, 'distanceM' | 'ascentM' | 'highest'>, onSnow: number | null): PictureNumber[] {
  const n: PictureNumber[] = [{ value: (stats.distanceM / 1000).toFixed(1), label: 'km' }];
  if (stats.ascentM !== null && stats.highest) {
    n.push({ value: Math.round(stats.ascentM).toLocaleString('en-GB'), label: 'm up' });
    n.push({ value: Math.round(stats.highest[2]).toLocaleString('en-GB'), label: 'm top' });
  }
  if (onSnow !== null) n.push({ value: pct(onSnow), label: 'on snow' });
  return n;
}

const SNOW_LAYERS: readonly LayerKey[] = ['snow', 'cover', 'depth', 'forecast', 'confidence'];

/**
 * One credits line for the sources in the picture. `snowAlong` is true when a track picture shows
 * the snow along the track (its profile), whatever the layers.
 */
export function pictureCredits(a: { layers: readonly LayerKey[]; sensor: string | null; snowAlong?: boolean }): string {
  const on = (k: LayerKey) => a.layers.includes(k);
  // Terrain is always there, and so are the summit names from OpenStreetMap.
  const parts = ['© OpenStreetMap contributors', '© Mapterhorn'];
  if ((on('snow') || on('cover') || a.snowAlong) && a.sensor) {
    parts.push(a.sensor === 'Sentinel-2' ? 'snow Copernicus Sentinel-2' : 'snow Copernicus Land Monitoring Service');
  }
  if (on('satellite')) parts.push('image Copernicus Sentinel-2');
  if (on('stations') || on('depth') || on('confidence')) parts.push('stations Province of Bolzano and avalanche.report');
  if (on('forecast')) parts.push('forecast Open-Meteo (CC BY 4.0)');
  const snow = a.snowAlong || SNOW_LAYERS.some(on);
  return `${parts.join(', ')}.${snow ? ' Not for avalanche decisions.' : ''}`;
}

/** "cimamap-seiser-alm-schlern-2026-10-18.jpg". */
export function pictureFileName(title: string, day: string | null): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
    .replace(/-$/, '');
  return `${['cimamap', slug, day].filter(Boolean).join('-')}.jpg`;
}
