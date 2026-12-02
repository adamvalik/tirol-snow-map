// The drawn parts of a share picture that need more than text: the elevation profile with the
// snow along it, its key, and the legend of a view's snow layer. Pure, so frame.ts only paints.

import { SNOW_CLASSES } from '../../../shared/snowColors.ts';
import type { PointSnow } from '../snow.ts';
import type { Box } from './layout.ts';
import type { HeroKind } from './texts.ts';

/** Views from earlier passes are drawn at this opacity, as the map's cover layer does (`coverRgba`). */
export const EARLIER_PASS = 0.55;

/** A stretch of the profile in one state, as a polygon from the ground line up to the profile. */
export interface ProfileRun {
  state: Exclude<PointSnow, null>;
  /** Seen on a pass before the newest: drawn fainter. */
  earlier: boolean;
  polygon: [number, number][];
}

export interface ProfileShape {
  /** The profile line, left to right. */
  line: [number, number][];
  runs: ProfileRun[];
}

/**
 * The profile in `box`: the line, and under it a run per stretch of points in the same state
 * (snow, bare, unseen) seen on the same kind of pass. `states` and `ages` belong to the points, in
 * their order (`gpxSnow()` gives them for the profile's points). Null without two heights.
 */
export function profileShape(
  points: readonly { distM: number; ele: number | null }[],
  states: readonly PointSnow[],
  ages: readonly (number | null)[],
  box: Box,
): ProfileShape | null {
  const idx = points.map((p, i) => (p.ele === null ? -1 : i)).filter((i) => i >= 0);
  if (idx.length < 2) return null;
  const eles = idx.map((i) => points[i].ele!);
  // A little room under the lowest point and over the highest, as in the mock-ups.
  const lo = Math.min(...eles) - 40;
  const hi = Math.max(...eles) + 20;
  const d0 = points[idx[0]].distM;
  const d1 = points[idx[idx.length - 1]].distM;
  const x = (d: number) => box.x + ((d - d0) / (d1 - d0 || 1)) * box.w;
  const y = (e: number) => box.y + box.h - ((e - lo) / (hi - lo)) * box.h;
  const at = (i: number): [number, number] => [x(points[i].distM), y(points[i].ele!)];
  const line = idx.map(at);
  const bottom = box.y + box.h;

  // Each segment takes the state of its first point; runs join segments alike.
  const runs: ProfileRun[] = [];
  let open: { state: Exclude<PointSnow, null>; earlier: boolean; from: number } | null = null;
  const close = (to: number) => {
    if (!open) return;
    const pts = idx.slice(open.from, to + 1).map(at);
    runs.push({ state: open.state, earlier: open.earlier, polygon: [[pts[0][0], bottom], ...pts, [pts[pts.length - 1][0], bottom]] });
    open = null;
  };
  for (let k = 0; k < idx.length - 1; k++) {
    const state = states[idx[k]] ?? null;
    const earlier = (ages[idx[k]] ?? 0) > 0;
    if (open && (state !== open.state || earlier !== open.earlier)) close(k);
    if (!open && state) open = { state, earlier, from: k };
  }
  close(idx.length - 1);
  return { line, runs };
}

/** What a swatch in a key shows. */
export type Swatch = 'snow' | 'bare' | 'unseen' | 'earlier';

/** The profile's key: the states it shows, and "paler" when part was seen on an earlier pass. */
export function profileKey(states: readonly PointSnow[], ages: readonly (number | null)[]): { swatch: Swatch; label: string }[] {
  const keys: { swatch: Swatch; label: string }[] = [];
  if (states.includes('snow')) keys.push({ swatch: 'snow', label: 'snow' });
  if (states.includes('bare')) keys.push({ swatch: 'bare', label: 'bare' });
  if (states.includes('unseen')) keys.push({ swatch: 'unseen', label: 'not seen (cloud)' });
  if (ages.some((a) => a !== null && a > 0)) keys.push({ swatch: 'earlier', label: 'paler: earlier pass' });
  return keys;
}

/** A view's legend: a colour bar with ticks, or a key of swatches for the snow seen from space. */
export type PictureLegend =
  | { kind: 'ramp'; title: string; colors: string[]; ticks: string[] }
  | { kind: 'keys'; title: string; keys: { swatch: Swatch; label: string }[] };

/** The legend of the layer a view picture is about, in the map's colours. */
export function heroLegend(kind: HeroKind): PictureLegend {
  if (kind === 'cover') {
    return {
      kind: 'keys',
      title: 'Snow seen from space',
      keys: [
        { swatch: 'snow', label: 'snow' },
        { swatch: 'earlier', label: 'seen on an earlier pass' },
        { swatch: 'unseen', label: 'cloud on every pass' },
      ],
    };
  }
  // New snow, the depth estimate and the stations share the snow classes; no snow is left out, as
  // the pictures leave it transparent.
  const snow = SNOW_CLASSES.slice(1);
  const title = { forecast: 'New snow, cm', depth: 'Estimated snow depth, cm', stations: 'Snow depth at stations, cm' }[kind];
  return { kind: 'ramp', title, colors: snow.map((c) => c.color), ticks: snow.map((c) => String(c.min < 1 ? 1 : c.min)) };
}
