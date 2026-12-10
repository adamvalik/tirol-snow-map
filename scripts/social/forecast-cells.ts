// The forecast new snow per 250 m cell, computed the way the pipeline does it (Open-Meteo grid,
// the terrain deciding snow or rain), for headlines that need the amounts behind the map's
// colours. The site's forecast.json only keeps the most anywhere per frame.
//
// Loaded from scripts/social/posts/storm.mjs through tsx, so it can use the pipeline's own code.

import { loadDemGrid } from '../../pipeline/src/dem.ts';
import { accumulateFrames, forecastGridUrl, forecastPoints, parseForecastGrid } from '../../pipeline/src/forecast/snowfall.ts';
import { cellCenter, type GridSpec } from '../../shared/grid.ts';

export interface ForecastCells {
  grid: GridSpec;
  elevation: Float32Array;
  frames: { time: string; snowCm: Float32Array }[];
  center: (cell: number) => { lon: number; lat: number };
}

/**
 * Frames from `start` (the site's forecast start, so the frames fall on the same times as the
 * map's), every `stepHours`, up to `maxHours`. Hours already past are asked for with past_hours.
 */
export async function forecastCells(opts: { start: string; stepHours: number; maxHours: number }): Promise<ForecastCells> {
  const dem = await loadDemGrid();
  const points = forecastPoints();
  const pastHours = Math.max(0, Math.ceil((Date.now() - Date.parse(opts.start)) / 3_600_000) + 1);
  const url = `${forecastGridUrl(points, opts.maxHours + 6)}&past_hours=${pastHours}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Open-Meteo: HTTP ${res.status}`);
  const raw = parseForecastGrid(await res.json(), points.length);
  // accumulateFrames starts at the whole hour after `now`; the site's start is one already.
  const now = new Date(Date.parse(opts.start) - 1000).toISOString();
  const { frames } = accumulateFrames(dem.grid, dem.values, raw, { now, stepHours: opts.stepHours, maxHours: opts.maxHours });
  const w = dem.grid.width;
  return { grid: dem.grid, elevation: dem.values, frames, center: (c) => cellCenter(dem.grid, c % w, Math.floor(c / w)) };
}
