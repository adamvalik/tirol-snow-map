// What goes on a share picture, from the app's state: the track and the snow along it, or the
// view, its snow layer and the number that sums it up (docs/design/share-snapshot.md, "Two kinds of
// picture"). Everything is read when the sheet asks, so it follows the day and the layers.

import type * as maplibregl from 'maplibre-gl';
import { cellAt, MODEL_GRID } from '../../../shared/grid.ts';
import { selectedDay } from '../app/day.ts';
import { isOn } from '../app/switches.ts';
import summitsData from '../data/summits.json';
import { TZ, metres } from '../format.ts';
import { trimEnds } from '../gpx.ts';
import { currentFrame, forecastFile, frameInfo } from '../layers/forecast.ts';
import { gpxSnow, gpxTrack } from '../layers/gpx.ts';
import { shownSnow, shownSnowValues } from '../layers/snow.ts';
import { latestStations } from '../layers/stations.ts';
import { pointSnowState } from '../snow.ts';
import { LAYER_KEYS, type LayerKey } from '../viewState.ts';
import { FORMATS, type PictureContent, type PictureFormat } from './layout.ts';
import type { PictureSpec } from './render.ts';
import {
  type HeroKind,
  heroKind,
  heroNumber,
  pictureCredits,
  pictureFileName,
  snowDating,
  tourDay,
  trackNumbers,
  trackSubline,
  viewSubline,
} from './texts.ts';
import { coverShare, median, snowClassLabel, topSnowClass, viewTitle } from './view.ts';

/** What the person chose in the sheet. */
export interface PictureChoices {
  kind: 'track' | 'view';
  format: PictureFormat;
  /** The title as typed; null for the one the picture suggests. */
  title: string | null;
  numbers: boolean;
  qr: boolean;
  hideEnds: boolean;
  /** Keep the camera set with "Adjust view", and the width of its outline on the screen. */
  keepCamera: boolean;
  viewWidth?: number;
}

/** A picture to render, with what the sheet shows and names it by. */
export interface PictureRequest {
  spec: Omit<PictureSpec, 'link' | 'signal' | 'limitMs'>;
  /** The suggested title, shown in the title field until the person types one. */
  title: string;
  fileName: string;
}

const DATA = `${import.meta.env.BASE_URL}data/`;
const layersOn = (): LayerKey[] => LAYER_KEYS.filter((k) => isOn(k));
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });

/** A track picture of the track on the map; null without one. */
export async function trackPicture(c: PictureChoices): Promise<PictureRequest | null> {
  const t = gpxTrack();
  if (!t) return null;
  // The snow along the track needs the values behind the snow picture, loaded on first use.
  await shownSnowValues();
  const along = gpxSnow();
  const file = shownSnow();
  const day = tourDay(t.track.time);
  const oldest = file?.cover.available ? (file.cover.composite.at(-1)?.date ?? file.cover.date) : null;
  const dating = along && oldest ? snowDating({ states: along.points, ages: along.ages, date: along.date, oldest, tourDay: day }) : { snow: null, line: null };
  // A share on snow only when some point was seen clearly.
  const seen = along?.ages.some((a) => a !== null);
  const onSnow = seen && along?.route ? along.route.snow : null;
  const lines = c.hideEnds ? trimEnds(t.track.lines) : t.track.lines;
  const title = t.title;
  const content: PictureContent = {
    kind: 'track',
    title: c.title ?? title,
    subline: trackSubline({ activity: t.track.activity, time: t.track.time, snow: dating.snow }) || null,
    numbers: c.numbers ? trackNumbers(t.stats, onSnow) : [],
    profile: t.profile.points.some((p) => p.ele !== null),
    passLine: dating.line,
    legend: false,
    credits: pictureCredits({ layers: layersOn(), sensor: along?.sensor ?? null, snowAlong: !!along }),
    qr: c.qr,
  };
  const top = t.stats.highest;
  return {
    title,
    fileName: pictureFileName(c.title ?? title, day ?? along?.date ?? today()),
    spec: {
      format: c.format,
      content,
      track: lines,
      drawTrack: c.hideEnds ? lines : null,
      keepCamera: c.keepCamera,
      viewWidth: c.viewWidth,
      profile: { points: t.profile.points, states: along?.points ?? [], ages: along?.ages ?? [] },
      pins: top ? [{ lngLat: [top[0], top[1]], label: metres(top[2]) }] : [],
    },
  };
}

/** Ground points under an even grid over a part of the screen (CSS pixels of the map). */
function samplePoints(map: maplibregl.Map, box: { x: number; y: number; w: number; h: number }, n = 24): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const p = map.unproject([box.x + ((i + 0.5) / n) * box.w, box.y + ((j + 0.5) / n) * box.h]);
      out.push([p.lng, p.lat]);
    }
  }
  return out;
}

/** The new snow class colours of the forecast frame on the map, at the given points. */
async function forecastColours(points: [number, number][]): Promise<number[][]> {
  const file = forecastFile();
  const k = currentFrame();
  const info = k === null ? null : frameInfo(k);
  if (!file || !info) return [];
  const res = await fetch(`${DATA}${info.file}?v=${encodeURIComponent(file.generatedAt)}`);
  if (!res.ok) return [];
  const bitmap = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  const px = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
  return points.flatMap(([lon, lat]) => {
    const cell = cellAt(MODEL_GRID, lon, lat);
    if (!cell) return [];
    const i = (cell.row * bitmap.width + cell.col) * 4;
    return [[px[i], px[i + 1], px[i + 2], px[i + 3]]];
  });
}

/** The value the hero number of a view shows, for the layer it is about. */
async function heroValue(
  kind: HeroKind,
  map: maplibregl.Map,
  points: [number, number][],
  box: { x: number; y: number; w: number; h: number },
  selected: [number, number] | null,
): Promise<{ value: number | string | null; here: boolean }> {
  if (kind === 'forecast') {
    const top = topSnowClass(await forecastColours(points));
    return { value: top === null ? null : snowClassLabel(top), here: false };
  }
  if (kind === 'stations') {
    // Today's stations only; a past day's dots carry their own readings.
    if (selectedDay()) return { value: null, here: false };
    const onScreen = (latestStations()?.stations ?? []).filter((s) => {
      if (s.snowDepthCm === null) return false;
      const p = map.project([s.lon, s.lat]);
      return p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h;
    });
    return { value: onScreen.length ? Math.max(...onScreen.map((s) => s.snowDepthCm!)) : null, here: false };
  }
  const values = await shownSnowValues();
  if (!values) return { value: null, here: false };
  if (kind === 'depth') {
    if (selected) return { value: values.at(...selected)?.depthCm ?? null, here: true };
    const depths = points.flatMap(([lon, lat]) => {
      const v = values.at(lon, lat);
      return v ? [v.depthCm] : [];
    });
    return { value: median(depths), here: false };
  }
  return { value: coverShare(points.map(([lon, lat]) => pointSnowState(values.at(lon, lat)))), here: false };
}

/** What a view picture shows and when. */
function viewWhen(kind: HeroKind | null) {
  const file = shownSnow();
  const k = currentFrame();
  const info = k === null ? null : frameInfo(k);
  const cover = file?.cover.available ? ([file.cover.composite.at(-1)?.date ?? file.cover.date, file.cover.date] as [string, string]) : undefined;
  const stationsAt = latestStations()?.generatedAt;
  return viewSubline(kind, {
    forecastUntil: info?.time,
    cover,
    depthDay: selectedDay() ?? (file ? new Date(file.generatedAt).toLocaleDateString('en-CA', { timeZone: TZ }) : undefined),
    stationsAt: selectedDay() ? undefined : stationsAt,
  });
}

/** A view picture of the map as it is; `selected` is the place whose panel is open. */
export async function viewPicture(c: PictureChoices, map: maplibregl.Map, selected: [number, number] | null): Promise<PictureRequest> {
  const layers = layersOn();
  const kind = heroKind(layers);
  // The part of the screen the picture shows: the whole map, or the outline set with "Adjust view".
  const el = map.getContainer();
  // The picture keeps the ground width of the screen (or of the outline) and has its own shape.
  const w = c.viewWidth ?? el.clientWidth;
  const h = (w * FORMATS[c.format].h) / FORMATS[c.format].w;
  const box = { x: (el.clientWidth - w) / 2, y: (el.clientHeight - h) / 2, w, h };
  const points = samplePoints(map, box);
  const hero = kind && c.numbers ? await heroValue(kind, map, points, box, selected) : { value: null, here: false };
  const number = kind ? heroNumber(kind, hero.value, hero.here) : null;
  const middle = map.unproject([el.clientWidth / 2, el.clientHeight / 2]);
  const near = map.unproject([box.x, box.y + box.h]);
  const title = viewTitle(summitsData.summits, [middle.lng, middle.lat], middle.distanceTo(near), map.getZoom());
  const snowLayer = layers.some((k) => ['snow', 'cover'].includes(k));
  const cover = shownSnow()?.cover;
  // A legend only for a layer with something on the map: snow from space needs a satellite day.
  const legend = kind === 'cover' && !cover?.available ? null : kind;
  const content: PictureContent = {
    kind: 'view',
    title: c.title ?? title,
    subline: viewWhen(kind),
    numbers: number ? [number] : [],
    profile: false,
    passLine: null,
    legend: !!legend,
    credits: pictureCredits({ layers, sensor: snowLayer && cover?.available ? cover.sensor : null }),
    qr: c.qr,
  };
  return {
    title,
    fileName: pictureFileName(c.title ?? title, selectedDay() ?? today()),
    spec: {
      format: c.format,
      content,
      track: null,
      keepCamera: true,
      viewWidth: c.viewWidth,
      legend,
      pins: selected ? [{ lngLat: selected, label: null }] : [],
    },
  };
}
