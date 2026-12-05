// A view picture's numbers and title from samples of the view: pure, so capture-free tests cover
// them. content.ts takes the samples from the map and the data.

import { distanceM } from '../../../shared/geo.ts';
import { SNOW_CLASSES } from '../../../shared/snowColors.ts';
import type { PointSnow } from '../snow.ts';

/** Share of the cells seen clear that lie under snow; null when none was seen. */
export function coverShare(states: readonly PointSnow[]): number | null {
  const snow = states.filter((s) => s === 'snow').length;
  const seen = snow + states.filter((s) => s === 'bare').length;
  return seen ? snow / seen : null;
}

/** The median of the values; null without any. */
export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const CLASS_RGB = SNOW_CLASSES.map((c) => hex(c.color));

/**
 * The deepest snow class among the colours of a new snow frame (RGBA, from the forecast picture);
 * null where none has snow. The frames hold the classes, not centimetres.
 */
export function topSnowClass(rgba: readonly (readonly number[])[]): number | null {
  let top: number | null = null;
  for (const [r, g, b, a] of rgba) {
    if (!a) continue;
    // The PNG is lossless, so a cell's colour is its class's colour; the nearest one guards against rounding.
    let best = 0;
    let bestD = Infinity;
    CLASS_RGB.forEach(([cr, cg, cb], i) => {
      const d = (cr - r) ** 2 + (cg - g) ** 2 + (cb - b) ** 2;
      if (d < bestD) [best, bestD] = [i, d];
    });
    if (best > 0 && (top === null || best > top)) top = best;
  }
  return top;
}

/** "50–100 cm", the label of a snow class. */
export const snowClassLabel = (i: number): string => SNOW_CLASSES[i].label;

/**
 * A view picture's title: the summit nearest the middle of the view among those within `radiusM`
 * of it, or "South Tyrol" for a view of the whole area or without a summit near enough.
 */
export function viewTitle(
  summits: readonly { name: string; lon: number; lat: number }[],
  middle: readonly number[],
  radiusM: number,
  zoom: number,
): string {
  if (zoom < 9.5) return 'South Tyrol';
  let best: { name: string; d: number } | null = null;
  for (const s of summits) {
    const d = distanceM(middle, [s.lon, s.lat]);
    if (d <= radiusM && (!best || d < best.d)) best = { name: s.name, d };
  }
  return best?.name ?? 'South Tyrol';
}
