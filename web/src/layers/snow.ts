// Snow seen from space (the white picture and the 250 m snow share), the estimated snow depth and its
// uncertainty: four pictures from one snow.json, swapped together by the day slider.
import type * as maplibregl from 'maplibre-gl';
import type { SnowFile } from '../../../shared/types.ts';
import { selectedDay } from '../app/day.ts';
import { setAge } from '../app/ages.ts';
import { $ } from '../app/dom.ts';
import { isOn, setAvailable } from '../app/switches.ts';
import { setNewSnow, setWarning } from '../app/warnings.ts';
import { NO_SNOW_SENSOR_COLOR, SNOW_CLASSES } from '../colors.ts';
import { FORECAST_LAYER } from '../forecastAnim.ts';
import { ageHours, formatAge } from '../format.ts';
import { shortDate } from '../satellite.ts';
import {
  loadSnow,
  type PointSnow,
  pointSnowHtml,
  routeSnowHtml,
  routeSnowPoints,
  type RouteSnow,
  SNOW_LAYERS,
  type SnowLayer,
  SnowLayers,
  SnowValues,
} from '../snow.ts';
import type { LayerKey } from '../viewState.ts';
import type { App, LayerModule } from './types.ts';

/** The snow layers are rebuilt on every pipeline run. */
const SNOW_STALE_AFTER_HOURS = 14;
const SNOW_TOGGLES: Record<SnowLayer, LayerKey> = { white: 'snow', cover: 'cover', depth: 'depth', confidence: 'confidence' };
const SNOW_KEYS = Object.entries(SNOW_TOGGLES) as [SnowLayer, LayerKey][];

let app: App;
let loading: Promise<SnowFile | null>;
/** The latest snow.json, once loaded. */
let latest: SnowFile | null = null;
/** The one on the map: the latest, or the slider day's. */
let shown: SnowFile | null = null;
let values: SnowValues | null = null;
let layers: SnowLayers | null = null;

export const latestSnow = () => latest;
export const shownSnow = () => shown;

// The values behind a tap (the data PNG, about 360 KB) are only needed for a tap, so they load once
// the map is idle, leaving the first view the bandwidth (#82). A tap that comes earlier starts the
// load at once and shows a placeholder, filled in when the values arrive.

/** Starts the load of the values now, instead of waiting for the map to be idle. */
let demand: () => void = () => undefined;
const demanded = new Promise<void>((resolve) => (demand = resolve));

/** Placeholders in open panels, by id, with what to draw in them once the values are loaded. */
const pending = new Map<string, () => string>();
let pendingId = 0;

/** The summary if the values are loaded; otherwise a placeholder filled in when they are. */
function whenLoaded(render: () => string): string {
  if (!shown) return '';
  if (values) return render();
  demand();
  const id = `snow-pending-${++pendingId}`;
  pending.set(id, render);
  return `<p class="loading" id="${id}">Loading the snow here…</p>`;
}

/** Fills the placeholders still on the page; drops the ones whose panel was closed. */
function fillPending() {
  for (const [id, render] of pending) {
    const el = document.getElementById(id);
    if (el) el.outerHTML = shown && values ? render() : '';
  }
  pending.clear();
}

/** Resolves once the map has drawn what it is loading (at once if it has). */
const whenIdle = (map: maplibregl.Map) => new Promise<void>((resolve) => (map.loaded() ? resolve() : map.once('idle', () => resolve())));

/** The snow summary at a point, or '' without snow data. */
export const pointSnow = (lon: number, lat: number): string => whenLoaded(() => pointSnowHtml(shown!, values!.at(lon, lat)));

/** The snow summary along evenly spaced points of a route, or ''; `what` names it ("route", "slope"). */
export const routeSnowSummary = (points: readonly number[][], what?: string): string =>
  whenLoaded(() => routeSnowHtml(shown!, routeSnowPoints(values!, points), what));

/** Snow seen from space along a route, as numbers for a panel or a chart. */
export interface SnowAlong {
  /** Shares of the points in snow and unseen, lowest snow, deepest estimate; null when no point is in the grid. */
  route: RouteSnow | null;
  /** Each point's cell, in the order the points were given. */
  points: PointSnow[];
  /** Days before `date` of the pass that saw each point's cell; null where `points[i]` is 'unseen' or null. */
  ages: (number | null)[];
  sensor: 'Sentinel-2' | 'VIIRS' | 'MODIS';
  /** Newest satellite pass in the picture, YYYY-MM-DD; `ages` count back from it (`snowPasses` sums them up). */
  date: string;
  /** The day slider's day (YYYY-MM-DD), or null for the latest data. */
  day: string | null;
  /** Whether the file has the depth estimate (route.maxDepthCm means something). */
  depth: boolean;
}

/**
 * The snow along evenly spaced [lon, lat, ele] points for the day on the map, or null while the
 * snow is loading or the day has no satellite picture. Ask again after `onSnowShown`.
 */
export function snowAlong(points: readonly number[][]): SnowAlong | null {
  if (shown && !values) demand();
  if (!shown || !values || !shown.cover.available) return null;
  const { route, points: states, ages } = routeSnowPoints(values, points);
  return { route, points: states, ages, sensor: shown.cover.sensor, date: shown.cover.date, day: selectedDay(), depth: !!shown.depth };
}

const shownListeners: (() => void)[] = [];
/** Waiting for the values once (`shownSnowValues`). */
let valueWaiters: (() => void)[] = [];

/** The values of the snow on the map, loaded now if they are not yet; null without snow or values. */
export async function shownSnowValues(): Promise<SnowValues | null> {
  if (!shown) return null;
  if (!values) {
    demand();
    await new Promise<void>((resolve) => valueWaiters.push(resolve));
  }
  return values;
}

/** Called whenever the snow on the map changes (first load, another day on the slider), once its values are ready. */
export function onSnowShown(listener: () => void) {
  shownListeners.push(listener);
}

/** Puts a snow.json on the map (or none); switches for pictures it lacks are greyed out. */
export function showSnow(file: SnowFile | null) {
  shown = file;
  values = null;
  const present = file && layers ? layers.show(file) : new Set<SnowLayer>();
  for (const [layer, key] of SNOW_KEYS) {
    setAvailable(key, present.has(layer), selectedDay() ? 'Not available for this day' : 'Not available in the current data');
  }
  $('snow-date').textContent = file?.cover.available ? shortDate(file.cover.date) : '';
  const fresh = file?.cover.available ? file.cover.newSnow : undefined;
  setNewSnow(
    fresh
      ? `New snow since the satellite view: ${fresh.withSnow} of ${fresh.stations} stations it saw bare on ${shortDate(fresh.viewDate)} or earlier now report snow.`
      : null,
  );
  if (!selectedDay()) {
    setAge('satellite', file?.cover.available ? file.cover.date : null, !!file && ageHours(file.generatedAt) > SNOW_STALE_AFTER_HOURS, 'none');
  }
  // Not awaited: the layers, the stations and the clicks do not wait for the values.
  void loadValues(file);
}

/** Loads the values behind a tap for the snow on the map, then tells the listeners. */
async function loadValues(file: SnowFile | null) {
  if (file) {
    // After the map has drawn the new snow, unless a tap needs the values sooner.
    if (app) await Promise.race([whenIdle(app.map), demanded]);
    // Another day was picked while waiting or loading.
    if (shown !== file) return;
    const loaded = await SnowValues.load(file).catch(() => null);
    if (shown !== file) return;
    values = loaded;
  }
  fillPending();
  for (const l of shownListeners) l();
  const waiting = valueWaiters;
  valueWaiters = [];
  for (const w of waiting) w();
}

export const snow: LayerModule = {
  keys: ['snow', 'cover', 'depth', 'confidence'],
  legends: { 'snow-legend': ['stations', 'depth'] },

  setup(a) {
    app = a;
    loading = loadSnow().then(
      (f) => {
        latest = f;
        if (ageHours(f.generatedAt) > SNOW_STALE_AFTER_HOURS) setWarning('snow', `Snow layers were last updated ${formatAge(f.generatedAt)}.`);
        return f;
      },
      () => {
        setWarning('snow', 'Snow layers could not be loaded.');
        return null;
      },
    );
    // The depth legend: one bar of the classes (no snow in brown, set a little apart), with the class
    // boundaries in cm underneath, shown while the station dots or the depth estimate (which share
    // its colours) are on.
    $('legend-bar').innerHTML = SNOW_CLASSES.map((c) => `<span style="background:${c.color}" title="${c.label}"></span>`).join('');
    $('legend-ticks').innerHTML = SNOW_CLASSES.map((c) => `<span>${parseInt(c.label, 10)}</span>`).join('');
    $('bare-swatch').style.background = SNOW_CLASSES[0].color;
    $('no-sensor-swatch').style.background = NO_SNOW_SENSOR_COLOR;
  },

  async init() {
    const { map, basemap } = app;
    // Snow seen by Sentinel-2 goes under the shading so it reads like a snowed-in model; the 250 m
    // cell layers go above the shading and below roads and labels.
    // A layer first added on a day switch still lands in this order, below the forecast.
    const order = [SNOW_LAYERS.cover, SNOW_LAYERS.depth, SNOW_LAYERS.confidence, FORECAST_LAYER];
    layers = new SnowLayers(
      map,
      (key) =>
        key === 'white'
          ? 'hillshade'
          : (order.slice(order.indexOf(SNOW_LAYERS[key]) + 1).find((id) => map.getLayer(id)) ?? basemap.lines[0]?.id),
      { white: isOn('snow'), cover: isOn('cover'), depth: isOn('depth'), confidence: isOn('confidence') },
    );
    showSnow(await loading);
  },

  setVisible(key, on) {
    const layer = SNOW_KEYS.find(([, k]) => k === key)?.[0];
    if (layer) layers?.setVisible(layer, on);
  },
};
