// Captures the visible map for a share picture (docs/design/share-snapshot.md, "How the capture
// works"). The map itself is resized to the export size behind the sheet and drawn at pixel ratio
// 2: sharp at every size, every layer comes along, no second WebGL context. For a track picture the
// camera is fitted to the frame's free box and turned when a ridge hides the track. Summit labels
// that would lie under the frame's texts are left out. Every wait has a time limit, and the map is
// put back as it was whatever happens.

import type * as maplibregl from 'maplibre-gl';
import { pausePlayback } from '../app/timeline.ts';
import { BASEMAP_SOURCE, SUMMITS_LAYER, VALLEYS_SOURCE } from '../basemap.ts';
import { trackBounds, viewBearing } from '../gpx.ts';
import { drawPictureTrack } from '../layers/gpx.ts';
import { pauseSun } from '../layers/sun.ts';
import {
  bestInGroup,
  type CameraResult,
  cameraGroups,
  fitError,
  fitStep,
  HIDDEN_MAX,
  hiddenShare,
  leastHidden,
  placement,
  type ScreenBox,
  TRACK_PITCH,
  trackExtentM,
  trackZoomLimit,
} from './camera.ts';
import type { Box } from './layout.ts';

/** The design's limit for each wait: for the camera to settle, for each `idle`, for the frame. */
export const CAPTURE_LIMIT_MS = 60_000;
/** Pixels drawn per CSS pixel of the resized map: a 1080 px picture comes from a 540 px map. */
export const RATIO = 2;
/** The ridge check and the fit look at no more points than this along a long track. */
const MAX_SAMPLES = 300;
/** The fit stops after this many rounds, wherever the track is. */
const MAX_ROUNDS = 10;
/** A picture of the whole island needs a zoom under the app's own minimum. */
const CAPTURE_MIN_ZOOM = 5;
/** Leaving out a summit label can let another one take its place: look again this many times at most. */
const CLEAR_ROUNDS = 3;

/** The part of MapLibre's private camera the ridge check reads. */
interface WithCamera {
  _camera: { transform: { getCameraLngLat(): maplibregl.LngLat; getCameraAltitude(): number } };
}

/** The map did not finish loading in time; the sheet says so and offers to try again. */
export class CaptureTimeout extends Error {
  override name = 'CaptureTimeout';
}

export interface CaptureRequest {
  /** The picture's size in pixels. */
  w: number;
  h: number;
  /** The frame's free box in picture pixels: a track is fitted into it. */
  free: Box;
  /** Where the frame draws over the map, in picture pixels: no summit label there. */
  drawn?: readonly Box[];
  /** The track to fit, null for a view picture. */
  track: number[][][] | null;
  /** Draw the track as these lines, without its end dots ("hide start and end"). */
  drawTrack?: number[][][] | null;
  /** Keep the camera instead of fitting the track (the person set it with "Adjust view"). */
  keepCamera?: boolean;
  /**
   * The width in CSS pixels of the part of the screen the picture shows ("Adjust view" draws the
   * picture's outline, centred on the map); the whole map's width when left out.
   */
  viewWidth?: number;
  /** Places to find on the picture, [lon, lat]: the highest point, the selected point. */
  points?: readonly (readonly number[])[];
  signal?: AbortSignal;
  /** For slow machines (software WebGL in tests); the app uses CAPTURE_LIMIT_MS. */
  limitMs?: number;
}

/** What the fit did, for the tests and the console. */
export interface FitLog {
  extentKm: number;
  maxZoom: number;
  bearing: number;
  pitch: number;
  fitBounds: number;
  rounds: number;
  /** Each round of the last fit: the zoom, how much the track had to grow, and the pan. */
  steps?: { zoom: number; scale: number; dx: number; dy: number }[];
  hiddenFirst: number;
  tried?: CameraResult[];
  hidden: number;
  zoom: number;
  atLimit: boolean;
}

export interface CaptureResult {
  canvas: HTMLCanvasElement;
  /** `points` on the picture in pixels; null where one is outside it. */
  points: ({ x: number; y: number } | null)[];
  /**
   * The picture's camera, with the zoom that shows the same ground on the screen the capture
   * started from: for the picture link and for "Adjust view".
   */
  camera: { center: [number, number]; zoom: number; bearing: number; pitch: number };
  /** The same camera with the zoom of the picture itself: "Adjust view" starts from it. */
  pictureCamera: { center: [number, number]; zoom: number; bearing: number; pitch: number };
  fit: FitLog | null;
  ms: number;
}

/** One capture at a time: a new one waits for the one before to finish and restore the map. */
let queue: Promise<unknown> = Promise.resolve();

export function capturePicture(map: maplibregl.Map, req: CaptureRequest): Promise<CaptureResult> {
  const run = queue.then(() => capture(map, req));
  queue = run.catch(() => undefined);
  return run;
}

const round = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

async function capture(map: maplibregl.Map, req: CaptureRequest): Promise<CaptureResult> {
  const started = performance.now();
  const limitMs = req.limitMs ?? CAPTURE_LIMIT_MS;
  const { w, h } = req;

  /** Resolves when `start` calls back; throws CaptureTimeout after the limit, or AbortError. */
  const timed = (what: string, start: (done: () => void) => () => void) =>
    new Promise<void>((resolve, reject) => {
      if (req.signal?.aborted) return reject(new DOMException('Capture cancelled', 'AbortError'));
      let stop = () => {};
      const end = (error?: Error) => {
        window.clearTimeout(timer);
        req.signal?.removeEventListener('abort', abort);
        stop();
        if (error) reject(error);
        else resolve();
      };
      const abort = () => end(new DOMException('Capture cancelled', 'AbortError'));
      const timer = window.setTimeout(
        () =>
          end(
            new CaptureTimeout(
              `share capture: no ${what} after ${limitMs / 1000} s (loaded ${map.loaded()}, tiles ${map.areTilesLoaded()}, moving ${map.isMoving()}, zoom ${map.getZoom().toFixed(2)})`,
            ),
          ),
        limitMs,
      );
      req.signal?.addEventListener('abort', abort);
      stop = start(() => end());
    });

  // The repaint makes sure `idle` comes even when nothing changed since the last frame.
  const idle = () =>
    timed('idle', (done) => {
      map.once('idle', done);
      map.triggerRepaint();
      return () => map.off('idle', done);
    });

  // 1. Let the camera settle: loading a GPX file flies to it, and a fit that starts during the
  // flight is carried off by it. Then stop anything still queued.
  await timed('end of the camera move', (done) => {
    const check = () => {
      if (!map.isMoving()) done();
    };
    map.on('moveend', check);
    map.on('idle', check);
    check();
    return () => {
      map.off('moveend', check);
      map.off('idle', check);
    };
  });
  map.stop();
  // A picture shows one forecast frame and one sun time.
  pausePlayback();
  pauseSun();

  const el = map.getContainer();
  const before = {
    style: el.getAttribute('style'),
    ratio: map.getPixelRatio(),
    width: el.clientWidth,
    minZoom: map.getMinZoom(),
    padding: map.getPadding(),
    camera: { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() },
  };
  const hidden: string[] = [];
  /** The summits layer's own filter, kept while the capture leaves out labels under the frame. */
  let summitFilter: { before: maplibregl.FilterSpecification | null } | null = null;

  try {
    // 2. The visible map at the export size, behind the sheet.
    Object.assign(el.style, { position: 'fixed', left: '0', top: '0', width: `${w / RATIO}px`, height: `${h / RATIO}px` });
    map.setPixelRatio(RATIO);
    map.setMinZoom(Math.min(before.minZoom, CAPTURE_MIN_ZOOM));
    // 3. Picture labels: the curated summits only. The frame names the track, so its own label goes
    // too; no towns, roads, water, valley or range names.
    for (const l of map.getStyle().layers) {
      const source = 'source' in l ? l.source : undefined;
      const label = l.type === 'symbol' && (source === BASEMAP_SOURCE || source === VALLEYS_SOURCE || l.id === 'gpx-label');
      if (label && map.getLayoutProperty(l.id, 'visibility') !== 'none') {
        map.setLayoutProperty(l.id, 'visibility', 'none');
        hidden.push(l.id);
      }
    }
    if (req.drawTrack) drawPictureTrack(req.drawTrack);
    map.resize();
    // Same ground width as on screen, so what was in view stays in view.
    const screenWidth = req.viewWidth ?? before.width;
    map.jumpTo({ zoom: before.camera.zoom + Math.log2(w / RATIO / screenWidth) });

    // 4. A track picture: the track fills the frame's free box, in sight.
    const box: ScreenBox = { l: req.free.x / RATIO, r: (req.free.x + req.free.w) / RATIO, t: req.free.y / RATIO, b: (req.free.y + req.free.h) / RATIO };
    const fit = req.track && !req.keepCamera ? await fitTrack(map, req.track, box, w / RATIO, h / RATIO, idle) : null;
    if (!fit) await idle();

    // 5. No summit label under the frame's texts: MapLibre places them without knowing where the frame
    // draws, so leave out the ones that touch its boxes (#144). Another label can then take the
    // place of one left out, so look again after each change.
    if (req.drawn?.length && map.getLayer(SUMMITS_LAYER)) {
      const before = map.getFilter(SUMMITS_LAYER) ?? null;
      summitFilter = { before };
      const gone = new Set<string>();
      for (let k = 0; k < CLEAR_ROUNDS; k++) {
        const under = req.drawn.flatMap((b) =>
          map.queryRenderedFeatures(
            [
              [b.x / RATIO, b.y / RATIO],
              [(b.x + b.w) / RATIO, (b.y + b.h) / RATIO],
            ],
            { layers: [SUMMITS_LAYER] },
          ),
        );
        const names = under.map((f) => f.properties.name).filter((n): n is string => typeof n === 'string' && !gone.has(n));
        if (!names.length) break;
        for (const n of names) gone.add(n);
        const out: maplibregl.FilterSpecification = ['!', ['in', ['get', 'name'], ['literal', [...gone]]]];
        map.setFilter(SUMMITS_LAYER, before ? (['all', before, out] as maplibregl.FilterSpecification) : out);
        await idle();
      }
    }

    // 6. Read the frame in the render event, which works without preserveDrawingBuffer.
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    await timed('frame', (done) => {
      const draw = () => {
        canvas.getContext('2d')!.drawImage(map.getCanvas(), 0, 0, w, h);
        done();
      };
      map.once('render', draw);
      map.triggerRepaint();
      return () => map.off('render', draw);
    });
    const points = (req.points ?? []).map(([lon, lat]) => {
      const q = map.project([lon, lat]);
      const x = q.x * RATIO;
      const y = q.y * RATIO;
      return x >= 0 && x <= w && y >= 0 && y <= h ? { x, y } : null;
    });
    const c = map.getCenter();
    return {
      canvas,
      points,
      camera: { center: [c.lng, c.lat], zoom: map.getZoom() - Math.log2(w / RATIO / screenWidth), bearing: map.getBearing(), pitch: map.getPitch() },
      pictureCamera: { center: [c.lng, c.lat], zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() },
      fit,
      ms: Math.round(performance.now() - started),
    };
  } finally {
    // 7. Back as it was, also after a time-out or a cancel.
    if (before.style === null) el.removeAttribute('style');
    else el.setAttribute('style', before.style);
    for (const id of hidden) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible');
    if (summitFilter && map.getLayer(SUMMITS_LAYER)) map.setFilter(SUMMITS_LAYER, summitFilter.before ?? null);
    if (req.drawTrack) drawPictureTrack(null);
    map.setPixelRatio(before.ratio);
    map.resize();
    map.setMinZoom(before.minZoom);
    map.jumpTo({ ...before.camera, padding: before.padding });
  }
}

/**
 * Fits the track into the free box (`box`, CSS pixels of a `cw` × `ch` map), then checks that no
 * ridge hides it and turns the camera when one does.
 */
async function fitTrack(
  map: maplibregl.Map,
  lines: number[][][],
  box: ScreenBox,
  cw: number,
  ch: number,
  idle: () => Promise<void>,
): Promise<FitLog> {
  const all = lines.flat();
  const step = Math.max(10, Math.ceil(all.length / MAX_SAMPLES));
  const sample = all.filter((_, i) => i % step === 0).concat([all[all.length - 1]]);
  const [w0, s0, e0, n0] = trackBounds(lines);
  const maxZoom = trackZoomLimit(lines, box.r - box.l);
  const padding = { top: box.t, bottom: ch - box.b, left: box.l, right: cw - box.r };
  const placed = () => placement(sample.map(([lon, lat]) => map.project([lon, lat])), box);
  const hidden = () => {
    // The camera's position and height above sea level, in metres like queryTerrainElevation.
    // MapLibre 6 keeps them in the camera's transform, with no public getter; without it (a later
    // version) the check finds nothing hidden and the first camera stays.
    const tr = (map as unknown as Partial<WithCamera>)._camera?.transform;
    if (!tr?.getCameraLngLat || !tr.getCameraAltitude) return 0;
    const cam = tr.getCameraLngLat();
    return hiddenShare(sample, { lng: cam.lng, lat: cam.lat, alt: tr.getCameraAltitude() }, (lng, lat) => map.queryTerrainElevation([lng, lat]));
  };

  const log: FitLog = {
    extentKm: round(trackExtentM(lines) / 1000, 1),
    maxZoom: round(maxZoom),
    bearing: Math.round(viewBearing(lines)),
    pitch: TRACK_PITCH,
    fitBounds: 0,
    rounds: 0,
    hiddenFirst: 0,
    hidden: 0,
    zoom: 0,
    atLimit: false,
  };

  /** The sea-level first guess, then rounds of correction until the track fills the box. */
  const fit = async (bearing: number, pitch: number) => {
    map.fitBounds(
      [
        [w0, s0],
        [e0, n0],
      ],
      { padding, bearing, pitch, maxZoom, duration: 0 },
    );
    log.fitBounds = round(map.getZoom());
    log.rounds = 0;
    await idle();
    // fitBounds frames the track at sea level; the line lies on the terrain. Measure where it lands
    // and correct position and zoom until it fills the free box.
    // It zooms around the middle of the free box, not the map's centre, so a zoom does not move the
    // track off the middle again. Tilted, a pan also brings the camera nearer or farther, so it
    // changes the size too: when a round overshoots, the next steps are halved. When the rounds run
    // out (terrain still loading can keep it from settling), the camera of the best round is kept.
    log.steps = [];
    let best: { error: number; camera: maplibregl.JumpToOptions } | null = null;
    let gain = 1;
    let last: { dy: number; size: number } | null = null;
    for (let k = 0; ; k++) {
      const p = placed();
      const zoom = map.getZoom();
      const next = fitStep(p, box, zoom, maxZoom);
      log.steps.push({ zoom: round(zoom), scale: round(p.scale, 3), dx: next ? round(next.dx, 1) : 0, dy: next ? round(next.dy, 1) : 0 });
      if (!next) return;
      const error = fitError(p, box, zoom, maxZoom);
      if (!best || error < best.error) best = { error, camera: { center: map.getCenter(), zoom, bearing: map.getBearing(), pitch: map.getPitch() } };
      if (k === MAX_ROUNDS) break;
      const size = next.zoom - zoom;
      if (last && (Math.sign(next.dy) * Math.sign(last.dy) < 0 || Math.sign(size) * Math.sign(last.size) < 0)) gain /= 2;
      last = { dy: next.dy, size };
      map.panBy([next.dx * gain, next.dy * gain], { duration: 0 });
      map.zoomTo(zoom + size * gain, { around: map.unproject([(box.l + box.r) / 2, (box.t + box.b) / 2]), duration: 0 });
      log.rounds = k + 1;
      await idle();
    }
    map.jumpTo(best.camera);
    await idle();
  };

  await fit(log.bearing, log.pitch);
  log.hiddenFirst = round(hidden(), 3);

  // A ridge hides part of the track: try other cameras, nearest first. Each is judged at the fitted
  // zoom, turned around the ground point in the middle of the free box, after one `idle`: close to
  // where its own fit would end, and far cheaper than fitting each. Only the one kept gets the fit.
  if (log.hiddenFirst > HIDDEN_MAX) {
    const middle = map.unproject([(box.l + box.r) / 2, (box.t + box.b) / 2]);
    const zoom = map.getZoom();
    const first: CameraResult = { turn: 0, pitch: log.pitch, hidden: log.hiddenFirst, width: placed().width };
    const tried: CameraResult[] = [];
    let pick: CameraResult | null = null;
    for (const group of cameraGroups(log.pitch)) {
      const results: CameraResult[] = [];
      for (const c of group) {
        map.jumpTo({ center: middle, zoom, bearing: (log.bearing + c.turn + 360) % 360, pitch: c.pitch, padding });
        await idle();
        results.push({ ...c, hidden: round(hidden(), 3), width: round(placed().width) });
      }
      tried.push(...results);
      pick = bestInGroup(results);
      if (pick) break;
    }
    map.jumpTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 } });
    // When none passes, the one that hides least; "Adjust view" in the sheet is the way out.
    pick ??= leastHidden(first, tried);
    log.tried = tried;
    log.bearing = Math.round((log.bearing + pick.turn + 360) % 360);
    log.pitch = pick.pitch;
    await fit(log.bearing, log.pitch);
  }
  log.hidden = round(hidden(), 3);
  log.zoom = round(map.getZoom());
  log.atLimit = map.getZoom() >= maxZoom - 0.01;
  return log;
}
