// The camera maths of a track picture (docs/design/share-snapshot.md, "How the capture works",
// step 4): the zoom limit, the terrain-aware correction, the ridge check and the cameras tried
// when a ridge hides the track. Pure, so it is tested without a map; capture.ts runs it on the map.

import { distanceM } from '../../../shared/geo.ts';
import { trackBounds } from '../gpx.ts';

/** Pitch of a track picture: seen from the side, looking along the track. */
export const TRACK_PITCH = 58;
/** The closest a track picture comes, as `flyToGpx` does. */
export const MAX_TRACK_ZOOM = 14.5;
/** The free box always spans at least this much ground, so a short walk keeps its surroundings. */
const MIN_GROUND_M = 2500;
/** MapLibre's 512 px world: 40,075,017 m / 512 per CSS pixel at zoom 0. */
const M_PER_PX_Z0 = 78_271.5;
/** Another camera is tried when the terrain hides more than this share of the track. */
export const HIDDEN_MAX = 0.02;

/** A box on the map's screen in CSS pixels: left, right, top, bottom edges. */
export interface ScreenBox {
  l: number;
  r: number;
  t: number;
  b: number;
}

/** The ground a track covers: the diagonal of its bounding box, in metres. */
export function trackExtentM(lines: readonly (readonly number[])[][]): number {
  const [w, s, e, n] = trackBounds(lines);
  return distanceM([w, s], [e, n]);
}

/**
 * The closest zoom for a track picture, set by the track's extent: the free box spans at least
 * 2.5 km of ground, or a quarter of the extent for a long track, and never closer than 14.5.
 * A track seen along its length at pitch 58–60 needs only about half its extent across the box,
 * so a long track is never held back. `boxWidth` is in CSS pixels of the resized map.
 */
export function trackZoomLimit(lines: readonly (readonly number[])[][], boxWidth: number): number {
  const [, s, , n] = trackBounds(lines);
  const ground = Math.max(MIN_GROUND_M, trackExtentM(lines) / 4);
  const lat = (((s + n) / 2) * Math.PI) / 180;
  return Math.min(MAX_TRACK_ZOOM, Math.log2((M_PER_PX_Z0 * Math.cos(lat) * boxWidth) / ground));
}

/** Where the track lands on screen, and how much it must grow (scale > 1) to fit the free box. */
export interface Placement {
  bb: ScreenBox;
  scale: number;
  /** Share of the free box's width the track fills once scaled to fit. */
  width: number;
}

export function placement(points: readonly { x: number; y: number }[], box: ScreenBox): Placement {
  const xs = points.map((q) => q.x);
  const ys = points.map((q) => q.y);
  const bb = { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
  // A track along one screen axis has no extent across the other; the other axis decides.
  const sx = (box.r - box.l) / Math.max(bb.r - bb.l, 1e-6);
  const sy = (box.b - box.t) / Math.max(bb.b - bb.t, 1e-6);
  const scale = Math.min(sx, sy);
  return { bb, scale, width: Math.min(1, ((bb.r - bb.l) * scale) / (box.r - box.l)) };
}

/**
 * One round of the terrain-aware fit: pan by (dx, dy) and go to `zoom`. Null when the track is
 * centred in the free box and fills it (within 3 px and 2%), or is centred at the zoom limit.
 * The zoom change is damped by 0.9, so the rounds close in instead of overshooting.
 */
export function fitStep(p: Placement, box: ScreenBox, zoom: number, maxZoom: number): { dx: number; dy: number; zoom: number } | null {
  const dx = (p.bb.l + p.bb.r - box.l - box.r) / 2;
  const dy = (p.bb.t + p.bb.b - box.t - box.b) / 2;
  const centred = Math.abs(dx) < 3 && Math.abs(dy) < 3;
  if (centred && Math.abs(Math.log2(p.scale)) < 0.03) return null;
  if (centred && p.scale > 1 && zoom >= maxZoom - 0.01) return null;
  return { dx, dy, zoom: Math.min(maxZoom, zoom + Math.log2(p.scale) * 0.9) };
}

/**
 * How far a placement is from filling the free box: the size off by a factor (none past the zoom
 * limit, where the track may stay smaller) plus the centre off by a share of the box.
 */
export function fitError(p: Placement, box: ScreenBox, zoom: number, maxZoom: number): number {
  const dx = (p.bb.l + p.bb.r - box.l - box.r) / 2 / (box.r - box.l);
  const dy = (p.bb.t + p.bb.b - box.t - box.b) / 2 / (box.b - box.t);
  const size = p.scale > 1 && zoom >= maxZoom - 0.01 ? 0 : Math.abs(Math.log2(p.scale));
  return size + Math.abs(dx) + Math.abs(dy);
}

/**
 * Share of the points the terrain hides from the camera: a straight ray from the camera to the
 * point (5 m above the ground, where the line is drawn) passes more than 20 m under the ground at
 * one of 64 samples. Over a few kilometres a straight line in lon, lat and metres is the ray.
 * `elevation` is the terrain's height in metres above sea level, or null where it is not loaded.
 */
export function hiddenShare(
  points: readonly (readonly number[])[],
  camera: { lng: number; lat: number; alt: number },
  elevation: (lng: number, lat: number) => number | null,
): number {
  let n = 0;
  let hidden = 0;
  for (const [lng, lat] of points) {
    const ground = elevation(lng, lat);
    if (ground === null) continue;
    const end = ground + 5;
    n++;
    for (let k = 1; k < 64; k++) {
      const f = k / 64;
      const below = elevation(camera.lng + (lng - camera.lng) * f, camera.lat + (lat - camera.lat) * f);
      if (below !== null && below > camera.alt + (end - camera.alt) * f + 20) {
        hidden++;
        break;
      }
    }
  }
  return n ? hidden / n : 0;
}

/** A camera to try: turned from the track's direction by `turn` degrees, at `pitch`. */
export interface CameraTry {
  turn: number;
  pitch: number;
}

/**
 * The cameras tried when a ridge hides the track, in groups nearest to the first camera first: the
 * direction ±45°; pitch 50 straight on and ±45°; ±90°; pitch 45 straight on and ±45°, and ±90°
 * at pitch 50.
 */
export function cameraGroups(pitch: number): CameraTry[][] {
  return [
    [{ turn: 45, pitch }, { turn: -45, pitch }],
    [{ turn: 0, pitch: 50 }, { turn: 45, pitch: 50 }, { turn: -45, pitch: 50 }],
    [{ turn: 90, pitch }, { turn: -90, pitch }],
    [{ turn: 0, pitch: 45 }, { turn: 45, pitch: 45 }, { turn: -45, pitch: 45 }, { turn: 90, pitch: 50 }, { turn: -90, pitch: 50 }],
  ];
}

export interface CameraResult extends CameraTry {
  hidden: number;
  width: number;
}

/** In a group, the camera that hides little enough and where the track fills most of the width; null when none does. */
export function bestInGroup(results: readonly CameraResult[]): CameraResult | null {
  return results.filter((c) => c.hidden <= HIDDEN_MAX).reduce<CameraResult | null>((a, c) => (!a || c.width > a.width ? c : a), null);
}

/** When no camera passes: the one that hides least, the first camera on a tie. */
export function leastHidden(first: CameraResult, tried: readonly CameraResult[]): CameraResult {
  return tried.reduce((a, c) => (c.hidden < a.hidden ? c : a), first);
}
