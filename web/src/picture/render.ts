// Makes a share picture: lays out the frame for the format and its texts, captures the map into the
// frame's free box, and paints the frame over it. The sheet calls it after every change.

import type * as maplibregl from 'maplibre-gl';
import type { PointSnow } from '../snow.ts';
import { capturePicture, type CaptureResult } from './capture.ts';
import { canvasMeasure, framedCanvas, loadFrameAssets, type Pin, qrModules } from './frame.ts';
import { type Box, drawnBoxes, FORMATS, type PictureContent, type PictureFormat, type PictureLayout, pictureLayout } from './layout.ts';
import { heroLegend, profileKey, profileShape } from './parts.ts';
import type { HeroKind } from './texts.ts';

export interface PictureSpec {
  format: PictureFormat;
  content: PictureContent;
  /** The track to fit, null for a view picture. */
  track: number[][][] | null;
  /** Draw the track as these lines, without its end dots ("hide start and end"). */
  drawTrack?: number[][][] | null;
  /** Keep the camera the person set with "Adjust view". */
  keepCamera?: boolean;
  /** The width of the picture's outline on the screen ("Adjust view"); the map's width when left out. */
  viewWidth?: number;
  /** The profile's points with the snow along them (`gpxSnow()` for the profile's points). */
  profile?: { points: readonly { distM: number; ele: number | null }[]; states: readonly PointSnow[]; ages: readonly (number | null)[] } | null;
  /** The layer whose legend a view picture shows. */
  legend?: HeroKind | null;
  /** Places to pin: the highest point with its height, the selected point with a null label. */
  pins?: { lngLat: [number, number]; label: string | null }[];
  /** The picture link, or how to make it from the picture's camera; for the QR code and the clipboard. */
  link?: string | ((camera: CaptureResult['camera']) => string) | null;
  signal?: AbortSignal;
  limitMs?: number;
}

export interface Picture {
  canvas: HTMLCanvasElement;
  layout: PictureLayout;
  capture: CaptureResult;
  /** The link to the picture's view, null without one. */
  link: string | null;
  /** What the capture depended on: another picture with the same key can reuse it. */
  key: string;
}

/**
 * What a capture depends on besides the map: the format, the free box, where the frame draws (no
 * summit labels there), the track, the camera choice and the pins. A new title or the QR code on or
 * off keeps it when the boxes stay the same.
 */
function captureKey(spec: PictureSpec, layout: PictureLayout, drawn: Box[]): string {
  const lines = (l: number[][][] | null | undefined) => (l ? [l.length, l.flat().length, l[0]?.[0], l.at(-1)?.at(-1)] : null);
  return JSON.stringify([spec.format, layout.free, drawn, lines(spec.track), lines(spec.drawTrack), !!spec.keepCamera, spec.viewWidth ?? null, spec.pins?.map((p) => p.lngLat) ?? []]);
}

/**
 * Lays out, captures and paints a picture. `previous` is the last picture of the same map, camera
 * and data: when it was captured for the same free box, its capture is reused, so typing a title
 * only repaints the frame.
 */
export async function renderPicture(map: maplibregl.Map, spec: PictureSpec, previous?: Picture | null): Promise<Picture> {
  const { icon } = await loadFrameAssets();
  const measure = canvasMeasure();
  const layout = pictureLayout(spec.format, spec.content, measure);
  const drawn = drawnBoxes(layout, measure);
  const { w, h } = FORMATS[spec.format];
  const pins = spec.pins ?? [];
  const key = captureKey(spec, layout, drawn);
  const capture =
    previous?.key === key
      ? previous.capture
      : await capturePicture(map, {
          w,
          h,
          free: layout.free,
          drawn,
          track: spec.track,
          drawTrack: spec.drawTrack,
          keepCamera: spec.keepCamera,
          viewWidth: spec.viewWidth,
          points: pins.map((p) => p.lngLat),
          signal: spec.signal,
          limitMs: spec.limitMs,
        });
  const link = typeof spec.link === 'function' ? spec.link(capture.camera) : (spec.link ?? null);
  const qr = spec.content.qr && link ? await qrModules(link) : null;
  const placed: Pin[] = pins.flatMap((p, i) => {
    const at = capture.points[i];
    return at ? [{ ...at, label: p.label }] : [];
  });
  const profile = spec.profile && layout.profile ? profileShape(spec.profile.points, spec.profile.states, spec.profile.ages, layout.profile) : null;
  const canvas = framedCanvas(layout, {
    map: capture.canvas,
    icon,
    profile,
    profileKey: spec.profile ? profileKey(spec.profile.states, spec.profile.ages) : [],
    legend: spec.legend ? heroLegend(spec.legend) : null,
    pins: placed,
    qr,
  });
  return { canvas, layout, capture, link, key };
}
