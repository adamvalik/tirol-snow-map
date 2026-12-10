// The app's 250 m cells for the posts that count with them: the snow from space and the depth
// estimate of a day (the lossless data PNG the app reads for a tap, web/src/snow.ts) with the
// terrain's height, slope and aspect from pipeline/assets/dem-grid.bin. Read through the map
// page, so it takes the same proxy as the map.

import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { SITE, data, mapPage } from './core.mjs';

const R = 6378137;
const mercY = (lat) => R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const latFromMercY = (y) => (360 / Math.PI) * Math.atan(Math.exp(y / R)) - 90;

// pipeline/src/snow/render.ts dataRgba: R = age·16 + confidence·4 + depth>>8, G = depth&255, B = cover.
export const COVER_CLOUD = 254;
export const COVER_NODATA = 255;

/**
 * The cells of a day: `path` is snow.json or a day of the timeline (history/<date>/snow.json).
 * Returns the snow file, the grid and per cell the cover (0–100 % snow, or 254/255), the depth
 * estimate (cm), the days since the satellite saw it (15: never), the height (m), the slope (degrees) and the aspect
 * (the way the slope faces, degrees from north).
 */
export async function loadCells(path = 'snow.json') {
  const snow = await data(path);
  const g = snow.grid;
  // A backfilled day has only the cover picture, which cannot be read back exactly.
  if (!snow.files.data) throw new Error(`${path}: no data picture (a backfilled day)`);
  const file = snow.files.data;
  const res = await mapPage.goto(`${SITE}data/${file}?v=${encodeURIComponent(snow.generatedAt)}`);
  if (!res.ok()) throw new Error(`${file}: HTTP ${res.status()}`);
  const { data: px, info } = await sharp(await res.body()).raw().toBuffer({ resolveWithObject: true });
  if (info.width !== g.width || info.height !== g.height) throw new Error(`${file}: ${info.width}×${info.height}, not the grid`);
  const buf = await readFile('pipeline/assets/dem-grid.bin');
  const ele = new Int16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2);
  const n = g.width * g.height;
  const cover = new Uint8Array(n);
  const depth = new Int16Array(n);
  const age = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * info.channels;
    cover[i] = px[p + 2];
    depth[i] = ((px[p] & 3) << 8) + px[p + 1];
    age[i] = px[p] >> 4;
  }
  // Cell size in metres: the columns are even in longitude, the rows even in Web Mercator.
  const yN = mercY(g.north);
  const yS = mercY(g.south);
  const latOf = (row) => latFromMercY(yN - ((row + 0.5) / g.height) * (yN - yS));
  const lonOf = (col) => g.west + ((col + 0.5) / g.width) * (g.east - g.west);
  const midLat = (g.north + g.south) / 2;
  const cellM = ((g.east - g.west) / g.width) * (Math.PI / 180) * R * Math.cos((midLat * Math.PI) / 180);
  const slope = new Float32Array(n);
  const aspect = new Float32Array(n).fill(NaN);
  for (let row = 1; row < g.height - 1; row++) {
    for (let col = 1; col < g.width - 1; col++) {
      const i = row * g.width + col;
      const dzE = (ele[i + 1] - ele[i - 1]) / (2 * cellM);
      const dzN = (ele[i - g.width] - ele[i + g.width]) / (2 * cellM);
      slope[i] = (Math.atan(Math.hypot(dzE, dzN)) * 180) / Math.PI;
      // Downhill is against the gradient; its direction from north is the way the slope faces.
      aspect[i] = ((Math.atan2(-dzE, -dzN) * 180) / Math.PI + 360) % 360;
    }
  }
  const at = (lon, lat) => {
    if (lon < g.west || lon >= g.east || lat <= g.south || lat > g.north) return null;
    const col = Math.min(g.width - 1, Math.floor(((lon - g.west) / (g.east - g.west)) * g.width));
    const row = Math.min(g.height - 1, Math.floor(((yN - mercY(lat)) / (yN - yS)) * g.height));
    return row * g.width + col;
  };
  return { snow, grid: g, n, cover, depth, age, ele, slope, aspect, at, lonOf, latOf, cellKm2: (cellM / 1000) ** 2 };
}

/** Facing north (315° to 45°), south (135° to 225°), or neither. */
export const face = (deg) => (deg >= 315 || deg < 45 ? 'N' : deg >= 135 && deg < 225 ? 'S' : null);
