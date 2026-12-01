// Concept mock-ups for the share picture (docs/design/share-snapshot.md). Not part of the app.
//
// 1. Opens the built app in Chromium and captures the map at each export size the way the app
//    would: the visible map is resized to the export size / 2 and drawn at pixel ratio 2, then
//    read in the `render` event (no preserveDrawingBuffer). This is also the spike for that method.
// 2. Composes the frame styles over the captures with HTML and the app's font (Barlow) and saves
//    JPEGs plus a contact sheet into docs/design/share-snapshot/.
//
//   npm run build && node scripts/share-mockups.mjs [--out docs/design/share-snapshot]
//
// The QR code uses `uqr` (the encoder the concept proposes, ~4 KB gzipped) when it can be
// imported; set UQR=/path/to/uqr/dist/index.mjs if it is not installed. Without it a placeholder
// box is drawn. Env: CHROMIUM_PATH, HTTPS_PROXY as for scripts/smoke.mjs, SHARE_LIMIT_MS (below).
//
// The pictures use whatever data is in dist/ (fixtures: October 2026, little snow). Numbers that
// the fixtures cannot give (snow along the track) are illustrative and marked as such in the doc.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { preview } from 'vite';

const outIdx = process.argv.indexOf('--out');
const outDir = path.resolve(outIdx >= 0 ? process.argv[outIdx + 1] : 'docs/design/share-snapshot');
await mkdir(outDir, { recursive: true });

// The design's time limit for each wait (60 s). Software WebGL behind a proxy can need more for a
// long track's tiles: SHARE_LIMIT_MS=180000.
const LIMIT_MS = Number(process.env.SHARE_LIMIT_MS) || 60_000;
// A track picture tries other cameras when the terrain hides more than this share of the track (#134).
const HIDDEN_MAX = 0.02;
const uqr = await import(process.env.UQR ?? 'uqr').catch(() => null);
const SITE = 'https://cimamap.com/';
const ADDRESS = 'cimamap.com';
const APP_NAME = 'Cima Map';

// --- Scenes: one capture each, several frames can use it --------------------------------------

const BASE = 'labels,hillshade,relief,basemap';
// A long north–south track, drawn up the Sarntal from Sarnthein to Pens (places from the basemap).
const DRAWN_NAME = 'Sarnthein to Pens';
const DRAWN_WAYPOINTS = [[11.3566, 46.643], [11.372, 46.667], [11.396, 46.697], [11.405, 46.726], [11.425, 46.757], [11.4151, 46.7807]];
const scenes = [
  {
    name: 'track',
    hash: `#map=12/46.53/11.6/0/58&layers=${BASE}`,
    size: [1080, 1440],
    gpx: 'fixtures/gpx/track-ele.gpx',
    // Room for the title above and the numbers card below.
    fit: { pitch: 58, padding: { top: 300, bottom: 660, left: 140, right: 140 } },
    summitsOnly: true,
  },
  // The same track for the Minimal frame: only a bar below, so the camera can come closer.
  {
    name: 'track-min',
    hash: `#map=12/46.53/11.6/0/58&layers=${BASE}`,
    size: [1080, 1440],
    gpx: 'fixtures/gpx/track-ele.gpx',
    fit: { pitch: 58, padding: { top: 140, bottom: 340, left: 140, right: 140 } },
  },
  // The same track as a story: the free box also keeps out of Instagram's covered zones.
  {
    name: 'track-story',
    hash: `#map=12/46.53/11.6/0/58&layers=${BASE}`,
    size: [1080, 1920],
    gpx: 'fixtures/gpx/track-ele.gpx',
    fit: { pitch: 58, padding: { top: 560, bottom: 960, left: 140, right: 140 } },
    summitsOnly: true,
  },
  // A long north–south track at pitch 60, the case the old relative zoom limit cut short (#91).
  // Drawn from Sarnthein to Pens; heights from the terrain.
  {
    name: 'track-long',
    hash: `#map=11/46.71/11.39/0/0&layers=${BASE}`,
    size: [1080, 1440],
    drawn: { name: DRAWN_NAME, waypoints: DRAWN_WAYPOINTS, time: '2026-11-21T07:30:00Z' },
    fit: { pitch: 60, padding: { top: 300, bottom: 680, left: 140, right: 140 } },
    summitsOnly: true,
  },
  { name: 'dolomites-story', hash: `#map=10.85/46.515/11.86/-25/72&layers=forecast,${BASE}&f=20`, size: [1080, 1920], summitsOnly: true },
  { name: 'dolomites-4x5', hash: `#map=10.95/46.515/11.86/-25/68&layers=forecast,${BASE}&f=20`, size: [1080, 1350], summitsOnly: true },
  { name: 'island', hash: '#map=8.15/46.63/11.46/0/40&layers=forecast,hillshade,relief,island&f=20', size: [1080, 1080], minZoom: 6.5 },
  { name: 'ortler-wide', hash: `#map=11.25/46.47/10.64/35/70&layers=forecast,${BASE}&f=20`, size: [1920, 1080] },
];

/**
 * Runs in the page: loads a track drawn through `waypoints` ([lon, lat]) every ~50 m, with heights
 * from the map's own terrain (the fixtures have no long track). Loading it flies to it, as in the app.
 */
async function loadDrawnTrack({ name, waypoints, time }) {
  const map = window.__snowmap.map;
  const lons = waypoints.map((p) => p[0]);
  const lats = waypoints.map((p) => p[1]);
  map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 40, pitch: 0, bearing: 0, duration: 0 });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('drawn track: no idle after 60 s')), 60_000);
    map.once('idle', () => (clearTimeout(timer), resolve()));
    map.triggerRepaint();
  });
  const exaggeration = map.getTerrain()?.exaggeration ?? 1;
  const r = Math.PI / 180;
  const pts = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const [a, b] = [waypoints[i], waypoints[i + 1]];
    const m = Math.hypot((b[0] - a[0]) * 111_320 * Math.cos(a[1] * r), (b[1] - a[1]) * 110_540);
    const n = Math.max(1, Math.round(m / 50));
    for (let k = 0; k < n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  pts.push(waypoints[waypoints.length - 1]);
  const t0 = Date.parse(time);
  const trkpts = pts.map(([lon, lat], i) => {
    const ele = (map.queryTerrainElevation([lon, lat]) ?? 0) / exaggeration;
    return `<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"><ele>${ele.toFixed(1)}</ele><time>${new Date(t0 + i * 40_000).toISOString()}</time></trkpt>`;
  });
  const gpx = `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="share-mockups" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${name}</name><type>hiking</type><trkseg>${trkpts.join('')}</trkseg></trk></gpx>`;
  await window.__snowmap.gpx.load(gpx, 'drawn.gpx');
}

// --- Capture ---------------------------------------------------------------------------------

const server = await preview({ preview: { port: 4176, strictPort: true }, logLevel: 'silent' });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: [
    ...(process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`, '--proxy-bypass-list=localhost;127.0.0.1'] : []),
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
  ],
});
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true })).newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));

const shots = {};
async function capture(s) {
  // A full load each time: a hash-only change would not reload the app.
  await page.goto('about:blank');
  await page.goto(`http://localhost:4176/${s.hash}`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.mapReadyMs, null, { timeout: 300_000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__snowmap.gpx.remove());
  if (s.gpx) await page.evaluate((t) => window.__snowmap.gpx.load(t, 'tour.gpx'), await readFile(s.gpx, 'utf8'));
  if (s.drawn) await page.evaluate(loadDrawnTrack, s.drawn);
  const t0 = Date.now();
  const shot = await page.evaluate(
    async ({ size: [w, h], fit, minZoom, summitsOnly, limitMs, HIDDEN_MAX }) => {
      const RATIO = 2;
      const map = window.__snowmap.map;
      const el = map.getContainer();
      // Every wait has a time limit: a capture that never sees `idle` must fail, not hang.
      const LIMIT_MS = limitMs;
      const timed = (what, start) =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error(`share capture: no ${what} after ${LIMIT_MS / 1000} s (loaded ${map.loaded()}, tiles ${map.areTilesLoaded()}, moving ${map.isMoving()}, zoom ${map.getZoom().toFixed(2)})`)), LIMIT_MS);
          start(() => {
            clearTimeout(timer);
            resolve();
          });
        });
      // The repaint makes sure `idle` comes even when nothing changed since the last frame.
      const idle = () => timed('idle', (done) => {
        map.once('idle', done);
        map.triggerRepaint();
      });
      // Let the camera settle first: loading a GPX file flies to it (flyToGpx, 2.5 s), and a fit
      // that starts during the flight is carried off by it. Then stop anything still queued.
      await timed('end of the camera move', (done) => {
        if (!map.isMoving()) return done();
        const check = () => {
          if (map.isMoving()) return;
          map.off('moveend', check);
          map.off('idle', check);
          done();
        };
        map.on('moveend', check);
        map.on('idle', check);
      });
      map.stop();
      const before = { style: el.getAttribute('style') ?? '', ratio: map.getPixelRatio(), width: el.clientWidth };
      const cam = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
      // The visible map at the export size, behind whatever covers it (the sheet, in the app).
      Object.assign(el.style, { position: 'fixed', left: '0', top: '0', width: `${w / RATIO}px`, height: `${h / RATIO}px` });
      map.setPixelRatio(RATIO);
      // A smaller export than the screen needs a lower zoom for the same ground; the app's
      // minZoom (7.5) would clamp it, so the export lowers it for the capture only.
      const minZoomBefore = map.getMinZoom();
      if (minZoom) map.setMinZoom(minZoom);
      // The track's own label repeats the title, and the frame names the track.
      if (map.getLayer('gpx-label')) map.setLayoutProperty('gpx-label', 'visibility', 'none');
      // Picture labels: the curated summits only, no towns, roads, water, valley or range names.
      const hidden = [];
      if (summitsOnly) {
        for (const l of map.getStyle().layers) {
          if (l.type === 'symbol' && (l.source === 'protomaps' || l.source === 'valleys') && map.getLayoutProperty(l.id, 'visibility') !== 'none') {
            map.setLayoutProperty(l.id, 'visibility', 'none');
            hidden.push(l.id);
          }
        }
      }
      map.resize();
      // Same ground width as on screen, so what was in view stays in view.
      map.jumpTo({ zoom: cam.zoom + Math.log2(w / RATIO / before.width) });
      const t = window.__snowmap.gpx.track();
      let fitLog = null;
      if (fit && t) {
        const all = t.track.lines.flat();
        const lon = all.map((p) => p[0]);
        const lat = all.map((p) => p[1]);
        const [a, z] = [all[0], all[all.length - 1]];
        const r = Math.PI / 180;
        const bearing = (Math.atan2(Math.sin((z[0] - a[0]) * r) * Math.cos(z[1] * r), Math.cos(a[1] * r) * Math.sin(z[1] * r) - Math.sin(a[1] * r) * Math.cos(z[1] * r) * Math.cos((z[0] - a[0]) * r)) / r + 360) % 360;
        const p = fit.padding;
        // The frame's free box, in CSS pixels of the resized map.
        const box = { l: p.left / RATIO, r: (w - p.right) / RATIO, t: p.top / RATIO, b: (h - p.bottom) / RATIO };
        // Zoom limit, absolute and set by the track's extent (the diagonal of its bounding box):
        // the free box always spans at least 2.5 km of ground, or a quarter of the extent for a long
        // track. A short track keeps its surroundings; a long one is never held back, because a
        // track seen along its length at pitch 58–60 needs only about half its extent across the box.
        const [w0, s0, e0, n0] = [Math.min(...lon), Math.min(...lat), Math.max(...lon), Math.max(...lat)];
        const extentM = 2 * 6_371_000 * Math.asin(Math.sqrt(Math.sin(((n0 - s0) * r) / 2) ** 2 + Math.cos(s0 * r) * Math.cos(n0 * r) * Math.sin(((e0 - w0) * r) / 2) ** 2));
        const groundM = Math.max(2500, extentM / 4);
        // MapLibre's 512 px world: 40,075,017 m / 512 = 78,271.5 m per CSS pixel at zoom 0.
        const maxZoom = Math.min(14.5, Math.log2((78_271.5 * Math.cos(((s0 + n0) / 2) * r) * (box.r - box.l)) / groundM));
        const sample = all.filter((_, i) => i % 10 === 0);
        /** Where the sampled track lands on screen: its box, and how much of the free box's width it fills once scaled to fit. */
        const placed = () => {
          const pts = sample.map((q) => map.project([q[0], q[1]]));
          const xs = pts.map((q) => q.x);
          const ys = pts.map((q) => q.y);
          const bb = { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
          const scale = Math.min((box.r - box.l) / (bb.r - bb.l), (box.b - box.t) / (bb.b - bb.t));
          return { bb, scale, width: ((bb.r - bb.l) * scale) / (box.r - box.l) };
        };
        /**
         * Share of the sampled points that the terrain hides (#134): a straight ray from the camera to
         * the point (on the terrain, where the line is drawn) passes under the ground somewhere.
         * The margin keeps a ray grazing a smooth slope from counting.
         */
        const hiddenShare = () => {
          // Camera position and height above sea level, in metres like queryTerrainElevation. The map
          // is flat Mercator, so over a few kilometres a straight line in lon, lat and metres is the ray.
          // MapLibre 6 has no public getter for these; its camera keeps the transform.
          const tr = map._camera.transform;
          const cam = tr.getCameraLngLat();
          const camAlt = tr.getCameraAltitude();
          let n = 0;
          let hidden = 0;
          for (const q of sample) {
            const ground = map.queryTerrainElevation([q[0], q[1]]);
            if (ground === null) continue;
            const end = ground + 5;
            n++;
            for (let k = 1; k < 64; k++) {
              const f = k / 64;
              const below = map.queryTerrainElevation([cam.lng + (q[0] - cam.lng) * f, cam.lat + (q[1] - cam.lat) * f]);
              if (below !== null && below > camAlt + (end - camAlt) * f + 20) {
                hidden++;
                break;
              }
            }
          }
          return n ? hidden / n : 0;
        };
        /** The sea-level first guess for a camera. */
        const firstGuess = (b, pitch) =>
          map.fitBounds([[w0, s0], [e0, n0]], {
            padding: { top: box.t, bottom: h / RATIO - box.b, left: box.l, right: w / RATIO - box.r },
            bearing: b, pitch, maxZoom, duration: 0,
          });
        /** First guess, then the terrain-aware correction until the track fills the free box. */
        const fitTrack = async (b, pitch) => {
          firstGuess(b, pitch);
          fitLog.fitBounds = +map.getZoom().toFixed(2);
          fitLog.rounds = 0;
          await idle();
          // fitBounds frames the track at sea level; the line lies on the terrain. Measure where it
          // lands and correct position and zoom until it fills the frame's free box.
          for (let k = 0; k < 10; k++) {
            const { bb, scale } = placed();
            const dx = (bb.l + bb.r - box.l - box.r) / 2;
            const dy = (bb.t + bb.b - box.t - box.b) / 2;
            const centred = Math.abs(dx) < 3 && Math.abs(dy) < 3;
            if (centred && Math.abs(Math.log2(scale)) < 0.03) break;
            if (centred && scale > 1 && map.getZoom() >= maxZoom - 0.01) break;
            map.panBy([dx, dy], { duration: 0 });
            map.setZoom(Math.min(maxZoom, map.getZoom() + Math.log2(scale) * 0.9));
            fitLog.rounds = k + 1;
            await idle();
          }
        };
        fitLog = { extentKm: +(extentM / 1000).toFixed(1), maxZoom: +maxZoom.toFixed(2), bearing: Math.round(bearing), pitch: fit.pitch };
        await fitTrack(bearing, fit.pitch);
        fitLog.hiddenFirst = +hiddenShare().toFixed(3);
        // A ridge hides part of the track (#134): try other cameras, nearest to the design's first,
        // group by group, and keep the one in the first group that shows the whole track where the
        // track fills most of the width. Each is judged at the fitted zoom, turned around the ground
        // point in the middle of the free box, after one `idle`: close to where its own fit would end,
        // and far cheaper. Only the one kept gets the full fit. When none works, the camera that
        // hides least is kept; "Adjust view" is the way out.
        if (fitLog.hiddenFirst > HIDDEN_MAX) {
          const middle = map.unproject([(box.l + box.r) / 2, (box.t + box.b) / 2]);
          const zoom = map.getZoom();
          const padding = { top: box.t, bottom: h / RATIO - box.b, left: box.l, right: w / RATIO - box.r };
          const groups = [
            [[45, fit.pitch], [-45, fit.pitch]],
            [[0, 50], [45, 50], [-45, 50]],
            [[90, fit.pitch], [-90, fit.pitch]],
            [[0, 45], [45, 45], [-45, 45], [90, 50], [-90, 50]],
          ];
          const tried = [];
          let pick = null;
          for (const group of groups) {
            for (const [turn, pitch] of group) {
              map.jumpTo({ center: middle, zoom, bearing: (bearing + turn + 360) % 360, pitch, padding });
              await idle();
              const c = { turn, pitch, hidden: +hiddenShare().toFixed(3), width: +placed().width.toFixed(2) };
              tried.push(c);
              if (c.hidden <= HIDDEN_MAX && (!pick || c.width > pick.width)) pick = c;
            }
            if (pick) break;
          }
          map.jumpTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 } });
          fitLog.tried = tried;
          pick ??= tried.reduce((x, y) => (y.hidden < x.hidden ? y : x), { turn: 0, pitch: fit.pitch, hidden: fitLog.hiddenFirst });
          fitLog.bearing = Math.round((bearing + pick.turn + 360) % 360);
          fitLog.pitch = pick.pitch;
          await fitTrack(fitLog.bearing, pick.pitch);
        }
        fitLog.hidden = +hiddenShare().toFixed(3);
        fitLog.final = +map.getZoom().toFixed(2);
        fitLog.atLimit = map.getZoom() >= maxZoom - 0.01;
      } else {
        await idle();
      }
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      await timed('render', (done) => {
        map.once('render', () => {
          c.getContext('2d').drawImage(map.getCanvas(), 0, 0, w, h);
          done();
        });
        map.triggerRepaint();
      });
      const project = (lngLat) => {
        const q = map.project(lngLat);
        return [q.x * RATIO, q.y * RATIO];
      };
      const out = {
        jpeg: c.toDataURL('image/jpeg', 0.92),
        canvas: [map.getCanvas().width, map.getCanvas().height],
        fit: fitLog,
        track: t ? { title: t.title, stats: t.stats, profile: t.profile.points.map((q) => [q.distM, q.ele]), highestAt: project(t.stats.highest.slice(0, 2)) } : null,
      };
      el.setAttribute('style', before.style);
      map.setMinZoom(minZoomBefore);
      if (map.getLayer('gpx-label')) map.setLayoutProperty('gpx-label', 'visibility', 'visible');
      for (const id of hidden) map.setLayoutProperty(id, 'visibility', 'visible');
      map.setPixelRatio(before.ratio);
      map.resize();
      map.jumpTo(cam);
      return out;
    },
    { size: s.size, fit: s.fit, minZoom: s.minZoom, summitsOnly: s.summitsOnly, limitMs: LIMIT_MS, HIDDEN_MAX },
  );
  return { shot, t0 };
}

for (const s of scenes) {
  // A capture that runs out of time is tried once more, as "Try again" in the sheet would.
  const { shot, t0 } = await capture(s).catch((e) => {
    console.log(`retrying ${s.name}: ${e.message.split('\n')[0]}`);
    return capture(s);
  });
  shots[s.name] = { ...shot, ms: Date.now() - t0, hash: s.hash };
  console.log(`captured ${s.name}: canvas ${shot.canvas.join('×')} in ${Date.now() - t0} ms${shot.fit ? ` ${JSON.stringify(shot.fit)}` : ''}`);
}

// --- Frames ----------------------------------------------------------------------------------

const font = async (wt) => (await readFile(`node_modules/@fontsource/barlow/files/barlow-latin-${wt}-normal.woff2`)).toString('base64');
const fontCss = (await Promise.all([400, 500, 600, 700].map(async (wt) => `@font-face{font-family:Barlow;font-weight:${wt};src:url(data:font/woff2;base64,${await font(wt)}) format('woff2')}`))).join('');
const iconSvg = (await readFile('web/public/icons/icon.svg', 'utf8')).replace(/<!--.*?-->/s, '');
const iconUri = `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString('base64')}`;

/** QR as an SVG, from the trimmed picture link (only what differs from the defaults, plus `s`). */
function qrSvg(link, px, dark = '#16202a') {
  if (!uqr) return `<div class="qr-ph" style="width:${px}px;height:${px}px">QR</div>`;
  const q = uqr.encode(link, { ecc: 'M', border: 0 });
  let d = '';
  q.data.forEach((row, y) => row.forEach((on, x) => on && (d += `M${x} ${y}h1v1h-1z`)));
  return `<svg class="qr" width="${px}" height="${px}" viewBox="0 0 ${q.size} ${q.size}" shape-rendering="crispEdges"><path fill="${dark}" d="${d}"/></svg>`;
}

const SNOW_RAMP = ['#c6dbef', '#9ecae1', '#6baed6', '#3182bd', '#08519c', '#3f007d'];
const legend = (label, ticks, dark) => `<div class="legend ${dark ? 'on-dark' : ''}"><span class="lg-label">${label}</span>
  <span class="lg-bar">${SNOW_RAMP.map((c) => `<i style="background:${c}"></i>`).join('')}</span>
  <span class="lg-ticks">${ticks.map((t) => `<b>${t}</b>`).join('')}</span></div>`;

/** Views from earlier passes are drawn at this opacity, as the map's cover layer does (coverRgba). */
const EARLIER_PASS = 0.55;

/**
 * Elevation profile with the snow along it: snow white, bare ground earth, not seen hatched. Parts
 * seen on an earlier pass than the newest (`ages[i] > 0`) are fainter.
 */
function profileSvg(points, states, ages, w, h) {
  const xs = points.map((p) => p[0]);
  const es = points.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [e0, e1] = [Math.min(...es) - 40, Math.max(...es) + 20];
  const X = (d) => ((d - x0) / (x1 - x0)) * w;
  const Y = (e) => h - ((e - e0) / (e1 - e0)) * h;
  const fill = { snow: '#ffffff', bare: '#a08c72', unseen: 'url(#hatch)' };
  let bands = '';
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const opacity = (states[i] === 'snow' ? 0.92 : 0.75) * (ages[i] > 0 ? EARLIER_PASS : 1);
    bands += `<path d="M${X(a[0])} ${h}L${X(a[0])} ${Y(a[1])}L${X(b[0])} ${Y(b[1])}L${X(b[0])} ${h}Z" fill="${fill[states[i]]}" fill-opacity="${opacity}"/>`;
  }
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('');
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="overflow:visible"><defs><pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="rgba(255,255,255,.12)"/><line x1="0" y1="0" x2="0" y2="8" stroke="rgba(255,255,255,.45)" stroke-width="3"/></pattern></defs>
    <g shape-rendering="crispEdges">${bands}</g><path d="${line}" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>`;
}

// --- Dating the snow along a track (the design's "Dating the snow along the track") -------------

const utcDay = (iso, back = 0) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - back);
  return d;
};
const dayMonth = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** "16 Oct", "13–21 Nov", "28 Oct – 3 Nov". */
function dayRange(from, to) {
  if (+from === +to) return dayMonth(to);
  return from.getUTCMonth() === to.getUTCMonth() ? `${from.getUTCDate()}–${dayMonth(to)}` : `${dayMonth(from)} – ${dayMonth(to)}`;
}
const pct = (x) => `${Math.round(x * 100)}%`;

/**
 * The subline's snow part and the pass line, from each point's state and view age (days before the
 * newest pass `date`; null where not seen). `tourDay` is the GPX file's first day, or null.
 */
function snowDating({ states, ages, date, tourDay }) {
  const inGrid = states.filter((x) => x !== null).length;
  const seen = ages.filter((x) => x !== null);
  if (!inGrid || !seen.length) return { snow: null, line: null };
  const range = dayRange(utcDay(date, Math.max(...seen)), utcDay(date, Math.min(...seen)));
  const earlier = seen.filter((x) => x > 0);
  if (earlier.length / inGrid <= 0.1) return { snow: `snow seen from space ${range}`, line: null };
  const [lo, hi] = [Math.min(...earlier), Math.max(...earlier)];
  const daysBefore = lo === hi ? `${lo} day${lo === 1 ? '' : 's'} before` : `${lo}–${hi} days before`;
  const newest = date === tourDay ? 'the tour day' : dayMonth(utcDay(date));
  const onNewest = (seen.length - earlier.length) / inGrid;
  const line = onNewest
    ? `${pct(onNewest)} of the track seen on ${newest}, ${pct(earlier.length / inGrid)} ${daysBefore}`
    : `Not seen on ${newest}, the newest pass. ${pct(earlier.length / inGrid)} seen ${daysBefore}`;
  return { snow: `snow seen from space ${range}`, line };
}

const CSS = `${fontCss}
*{box-sizing:border-box;margin:0}
body{width:var(--w);height:var(--h);font-family:Barlow,sans-serif;color:#16202a;overflow:hidden;position:relative;-webkit-font-smoothing:antialiased}
.map{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.abs{position:absolute}
.sky{left:0;right:0;top:0;background:linear-gradient(rgba(255,255,255,.9),rgba(255,255,255,.55) 55%,rgba(255,255,255,0))}
.scrim{left:0;right:0;bottom:0;background:linear-gradient(rgba(12,22,34,0),rgba(12,22,34,.62) 32%,rgba(12,22,34,.86))}
.title{font-weight:700;letter-spacing:-.01em;line-height:1}
.sub{font-weight:500;color:#3a4550}
.white{color:#fff}.dim{color:rgba(255,255,255,.78)}
.stats{display:flex}
.stat{display:flex;flex-direction:column}
.stat b{font-weight:700;line-height:1;color:#fff}
.stat span{font-weight:500;color:rgba(255,255,255,.75);text-transform:uppercase;letter-spacing:.06em}
.stat + .stat{border-left:2px solid rgba(255,255,255,.22)}
.foot{display:flex;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;font-weight:600}
.brand img{display:block}
.credits{font-weight:400}
.legend{display:grid;grid-template-columns:auto;font-weight:500}
.lg-bar{display:flex}.lg-bar i{flex:1}
.lg-ticks{display:flex;justify-content:space-between}
.lg-ticks b{font-weight:500}
.legend.on-dark{color:rgba(255,255,255,.85)}
.qrbox{background:#fff;display:flex;align-items:center;justify-content:center}
.qr-ph{border:3px dashed #5a6672;display:flex;align-items:center;justify-content:center;font-weight:700;color:#5a6672}
.bar{left:0;right:0;bottom:0;background:#fff;display:flex;align-items:center;justify-content:space-between}
.pin{display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%)}
.pin span{background:#16202a;color:#fff;font-weight:700;border-radius:999px;white-space:nowrap}
.pin i{width:0;height:0;border-left:9px solid transparent;border-right:9px solid transparent;border-top:12px solid #16202a}
.guide{left:0;right:0;background:repeating-linear-gradient(45deg,rgba(225,29,72,.22) 0 14px,rgba(225,29,72,.08) 14px 28px);border:3px dashed #e11d48;color:#9f1239;font:700 28px Barlow;display:flex;align-items:center;justify-content:center}
.badge{display:flex;align-items:center;background:rgba(255,255,255,.92);border-radius:999px;font-weight:600}
`;

const page2 = await (await browser.newContext({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 1 })).newPage();
const made = [];
async function render(name, [w, h], body, note) {
  await page2.setViewportSize({ width: w, height: h });
  await page2.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body style="--w:${w}px;--h:${h}px">${body}</body></html>`, { waitUntil: 'load' });
  await page2.evaluate(() => document.fonts.ready);
  const file = path.join(outDir, `${name}.jpg`);
  await page2.screenshot({ path: file, type: 'jpeg', quality: 86 });
  made.push({ name, w, h, note });
  console.log(`framed ${name}`);
}

const img = (s) => `<img class="map" src="${shots[s].jpeg}">`;
const link = (hash) => `${SITE}${hash.replace(/&?layers=[^&]*/, (m) => m.replace(/,?(labels|hillshade|relief|basemap)/g, '').replace('=,', '='))}&s`;
const credit = (extra = '') => `© OpenStreetMap contributors, © Mapterhorn${extra}. Not for avalanche decisions`;
const FORECAST_CREDIT = ', forecast Open-Meteo';

const brand = (u, dark) => `<div class="brand ${dark ? 'white' : ''}" style="gap:${14 * u}px;font-size:${28 * u}px"><img src="${iconUri}" style="width:${46 * u}px;height:${46 * u}px;border-radius:${11 * u}px"><span>${APP_NAME}<br><span style="font-weight:500;font-size:${22 * u}px;opacity:.78">${ADDRESS}</span></span></div>`;

/**
 * Illustrative snow along a track (the fixtures have no satellite day): `snowFrom` m and up is snow,
 * and `runs` give stretches of the track (as shares of its length) their view age, null for cloud
 * on every pass. Clouds come in patches, so the ages come in stretches.
 */
function illustrate(profile, { snowFrom, runs }) {
  const end = profile[profile.length - 1][0];
  const ages = profile.map(([d]) => runs.find(([to]) => d / end <= to)[1]);
  const states = profile.map(([, e], i) => (ages[i] === null ? 'unseen' : e >= snowFrom ? 'snow' : 'bare'));
  return { states, ages };
}

const trackNumbers = (tr, states) => {
  const share = states.filter((x) => x === 'snow').length / states.length;
  return [
    [(tr.stats.distanceM / 1000).toFixed(1), 'km'],
    [Math.round(tr.stats.ascentM).toLocaleString('en'), 'm up'],
    [Math.round(tr.stats.highest[2]).toLocaleString('en'), 'm top'],
    [pct(share), 'on snow'],
  ];
};

/** Profile legend: the three states, the fainter earlier passes when there are any, and the pass line. */
const profileKey = (ages, line, size) => `<div class="dim" style="font-size:${size}px;margin-top:12px;display:flex;flex-wrap:wrap;gap:4px 26px"><span>▬ snow</span><span style="color:#cbb79c">▬ bare</span><span>▨ not seen (cloud)</span>${ages.some((x) => x > 0) ? `<span style="color:rgba(255,255,255,.5)">▬ paler: earlier pass</span>` : ''}</div>
  ${line ? `<div style="font-size:${size + 1}px;font-weight:500;color:rgba(255,255,255,.92);margin-top:8px">${line}.</div>` : ''}`;

/** Track, Poster, at 3:4 or as a story. `L`: the format's sizes (the design's frame section). */
async function trackPoster(name, shot, { kind, tourDay, newestPass, snow, guides }, note) {
  const tr = shots[shot].track;
  const { states, ages } = illustrate(tr.profile, snow);
  const dating = snowDating({ states, ages, date: newestPass, tourDay });
  const story = kind === 'story';
  const [w, h] = story ? [1080, 1920] : [1080, 1440];
  const L = story
    ? { sky: 640, top: 290, title: 96, sub: 36, scrim: 1000, bottom: 370, num: 72, label: 23, profile: 130, key: 21, credit: 17 }
    : { sky: 330, top: 64, title: 78, sub: 32, scrim: 720, bottom: 56, num: 66, label: 22, profile: 120, key: 21, credit: 17 };
  const tour = utcDay(tourDay).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(',', '');
  const [px, py] = tr.highestAt;
  await render(name, [w, h], `${img(shot)}
    <div class="abs sky" style="height:${L.sky}px"></div>
    <div class="abs" style="left:72px;top:${L.top}px;right:72px">
      <div class="title" style="font-size:${L.title}px">${tr.title}</div>
      <div class="sub" style="font-size:${L.sub}px;margin-top:14px">Hike, ${tour}${dating.snow ? `, ${dating.snow}` : ''}</div>
    </div>
    <div class="abs pin" style="left:${px}px;top:${py - 8}px"><span style="font-size:26px;padding:8px 16px">${Math.round(tr.stats.highest[2]).toLocaleString('en')} m</span><i></i></div>
    <div class="abs scrim" style="height:${L.scrim}px${story ? ';background:linear-gradient(rgba(12,22,34,0),rgba(12,22,34,.7) 30%,rgba(12,22,34,.84) 62%,rgba(12,22,34,.4))' : ''}"></div>
    <div class="abs" style="left:72px;right:72px;bottom:${L.bottom}px">
      <div class="stats" style="margin-bottom:30px">
        ${trackNumbers(tr, states).map(([v, l], i) => `<div class="stat" style="flex:1;padding-left:${i ? 30 : 0}px"><b style="font-size:${L.num}px">${v}</b><span style="font-size:${L.label}px;margin-top:8px">${l}</span></div>`).join('')}
      </div>
      ${profileSvg(tr.profile, states, ages, w - 144, L.profile)}
      ${profileKey(ages, dating.line, L.key)}
      <div class="foot" style="margin-top:28px">${brand(story ? 1.1 : 1, true)}</div>
      <div class="dim credits" style="font-size:${L.credit}px;margin-top:18px">${credit(', snow Copernicus Sentinel-2')}</div>
    </div>
    ${guides ? '<div class="abs guide" style="top:0;height:250px">Story UI: top 250 px</div><div class="abs guide" style="bottom:0;height:340px">Reply bar, link sticker: bottom 340 px</div>' : ''}`, note);
}

// The fixture tour (Seiser Alm, 18 Oct): snow above 2150 m, most of it seen on the newest pass
// (16 Oct), a short stretch on 13 Oct, a cloudy patch never seen. Under a tenth from the earlier
// pass, so no pass line.
const SEISER = { tourDay: '2026-10-18', newestPass: '2026-10-16', snow: { snowFrom: 2150, runs: [[0.22, 0], [0.31, null], [0.38, 3], [1, 0]] } };
// The long track: the passes of issue #92's real track (21 Nov: 29%, 18 Nov: 49%, 16 Nov: 12%,
// 13 Nov: 6%, never: 4%), tour on the day of the newest pass.
const LONG = { tourDay: '2026-11-21', newestPass: '2026-11-21', snow: { snowFrom: 1800, runs: [[0.25, 3], [0.54, 0], [0.66, 5], [0.9, 3], [0.94, null], [1, 8]] } };

// 1. Track, poster, 3:4 (Strava, Instagram feed), no QR (off by default but on Wide).
await trackPoster('track-poster-3x4', 'track', { kind: '3x4', ...SEISER }, 'Track, Poster, 3:4. Snow along the track and its passes are illustrative (fixtures have no satellite day).');
// 1b. The long north–south track at pitch 60, with the pass line.
await trackPoster('track-long-poster-3x4', 'track-long', { kind: '3x4', ...LONG }, 'Long north–south track (drawn), Poster, 3:4, the pass line. Snow and passes illustrative.');
// 1c. The track as a story, and the same with Instagram's covered zones marked.
for (const guides of [false, true]) {
  await trackPoster(guides ? 'track-poster-story-safe-zones' : 'track-poster-story', 'track-story', { kind: 'story', ...SEISER, guides }, guides ? 'Track story with Instagram\'s covered zones marked.' : 'Track, Poster, 9:16 story.');
}

// 2. Track, minimal, 3:4: a white bar instead of the bands (the rejected option, for comparison).
{
  const [w, h] = [1080, 1440];
  const tr = shots['track-min'].track;
  const { states, ages } = illustrate(tr.profile, SEISER.snow);
  const dating = snowDating({ states, ages, date: SEISER.newestPass, tourDay: SEISER.tourDay });
  const n = trackNumbers(tr, states);
  await render('track-minimal-3x4', [w, h], `${img('track-min')}
    <div class="abs bar" style="height:230px;padding:0 60px;gap:30px">
      <div style="flex:1;min-width:0">
        <div class="title" style="font-size:46px">${tr.title}</div>
        <div class="sub" style="font-size:26px;margin-top:8px">Hike, 18 Oct 2026: ${n[0][0]} km, ${n[1][0]} m up, ${n[2][0]} m top, ${n[3][0]} on snow, ${dating.snow}</div>
        <div style="font-size:21px;color:#5a6672;margin-top:14px;display:flex;align-items:center;gap:10px"><img src="${iconUri}" style="width:30px;height:30px;border-radius:7px">${ADDRESS}</div>
        <div style="font-size:15px;color:#5a6672;margin-top:8px">${credit(', Copernicus Sentinel-2')}</div>
      </div>
    </div>`, 'Track, Minimal, 3:4.');
}

// 3. Story 9:16, poster, with and without the Instagram safe zones drawn.
for (const guides of [false, true]) {
  const [w, h] = [1080, 1920];
  await render(guides ? 'view-poster-story-safe-zones' : 'view-poster-story', [w, h], `${img('dolomites-story')}
    <div class="abs sky" style="height:640px"></div>
    <div class="abs" style="left:72px;right:72px;top:290px">
      <div class="title" style="font-size:96px">Sella &amp; Marmolada</div>
      <div class="sub" style="font-size:36px;margin-top:18px">Forecast: new snow by Fri 23 Oct, 06:00</div>
    </div>
    <div class="abs scrim" style="height:900px;background:linear-gradient(rgba(12,22,34,0),rgba(12,22,34,.7) 30%,rgba(12,22,34,.8) 62%,rgba(12,22,34,.35))"></div>
    <div class="abs" style="left:72px;right:72px;bottom:370px">
      <div class="stats"><div class="stat"><b style="font-size:118px">96 cm</b><span style="font-size:24px;margin-top:10px">new snow, highest in view</span></div></div>
      <div style="margin:34px 0 34px">${legend('New snow, cm', ['1', '5', '20', '50', '100', '200'], true).replace('class="legend on-dark"', 'class="legend on-dark" style="gap:10px;font-size:22px"').replace('class="lg-bar"', 'class="lg-bar" style="height:16px;border-radius:8px;overflow:hidden"')}</div>
      <div class="foot">${brand(1.1, true)}</div>
      <div class="dim credits" style="font-size:18px;margin-top:18px">${credit(FORECAST_CREDIT)}</div>
    </div>
    ${guides ? '<div class="abs guide" style="top:0;height:250px">Story UI: top 250 px</div><div class="abs guide" style="bottom:0;height:340px">Reply bar, link sticker: bottom 340 px</div>' : ''}`,
  guides ? 'Story with Instagram\'s covered zones marked.' : 'View, Poster, 9:16 story. No QR: the link goes in a link sticker.');
}

// 4. View 4:5 with the 3:4 grid crop shown, poster.
const GRID_CUT = Math.round((1080 - 1350 * 0.75) / 2);
{
  const [w, h] = [1080, 1350];
  await render('view-poster-4x5-grid-crop', [w, h], `${img('dolomites-4x5')}
    <div class="abs sky" style="height:330px"></div>
    <div class="abs" style="left:72px;right:72px;top:96px">
      <div class="title" style="font-size:78px">Sella &amp; Marmolada</div>
      <div class="sub" style="font-size:31px;margin-top:14px">Forecast: new snow by Fri 23 Oct, 06:00</div>
    </div>
    <div class="abs scrim" style="height:470px"></div>
    <div class="abs" style="left:72px;right:72px;bottom:86px">
      <div class="stats"><div class="stat"><b style="font-size:92px">96 cm</b><span style="font-size:22px;margin-top:8px">new snow, highest in view</span></div></div>
      <div class="foot" style="margin-top:30px">${brand(1, true)}</div>
      <div class="dim credits" style="font-size:16px;margin-top:14px">${credit(FORECAST_CREDIT)}</div>
    </div>
    <div class="abs guide" style="top:0;bottom:0;left:0;right:auto;width:${GRID_CUT}px"></div>
    <div class="abs guide" style="top:0;bottom:0;right:0;left:auto;width:${GRID_CUT}px"></div>`,
  `4:5 with the strips the 3:4 profile grid cuts off (${GRID_CUT} px left and right).`);
}

// 5. Island, poster, 1:1.
{
  const [w, h] = [1080, 1080];
  await render('island-poster-1x1', [w, h], `${img('island')}
    <div class="abs sky" style="height:300px"></div>
    <div class="abs" style="left:64px;right:64px;top:56px">
      <div class="title" style="font-size:72px">South Tyrol</div>
      <div class="sub" style="font-size:30px;margin-top:12px">Forecast: new snow by Fri 23 Oct, 06:00</div>
    </div>
    <div class="abs scrim" style="height:300px"></div>
    <div class="abs" style="left:64px;right:64px;bottom:44px">
      <div class="foot">${brand(0.95, true)}<div style="width:330px">${legend('New snow, cm', ['1', '5', '20', '50', '100', '200'], true).replace('class="legend on-dark"', 'class="legend on-dark" style="gap:8px;font-size:19px"').replace('class="lg-bar"', 'class="lg-bar" style="height:12px;border-radius:6px;overflow:hidden"')}</div></div>
      <div class="dim credits" style="font-size:16px;margin-top:16px">${credit(FORECAST_CREDIT)}</div>
    </div>`, 'Island look, Poster, 1:1. The island cut reads as an object on a plain floor.');
}

// 6. Wide 16:9, minimal with a QR (desktop, slides, chats on a laptop: here a QR can be scanned).
{
  const [w, h] = [1920, 1080];
  await render('view-minimal-wide', [w, h], `${img('ortler-wide')}
    <div class="abs" style="left:56px;bottom:56px;background:rgba(255,255,255,.94);border-radius:20px;padding:30px 34px;display:flex;gap:34px;align-items:center;box-shadow:0 4px 24px rgba(15,23,42,.18)">
      <div>
        <div class="title" style="font-size:52px">Ortler / Ortles</div>
        <div class="sub" style="font-size:26px;margin-top:8px">Forecast: up to 96 cm new snow by Fri 23 Oct, 06:00</div>
        <div style="margin-top:20px;width:420px">${legend('New snow, cm', ['1', '5', '20', '50', '100', '200'], false).replace('class="legend "', 'class="legend" style="gap:6px;font-size:18px;color:#3a4550"').replace('class="lg-bar"', 'class="lg-bar" style="height:12px;border-radius:6px;overflow:hidden"')}</div>
        <div style="font-size:21px;color:#5a6672;margin-top:18px;display:flex;align-items:center;gap:10px"><img src="${iconUri}" style="width:30px;height:30px;border-radius:7px">${ADDRESS}</div>
      </div>
      ${qrSvg(link(scenes.find((x) => x.name === 'ortler-wide').hash), 190)}
    </div>
    <div class="abs dim credits" style="right:40px;bottom:22px;font-size:17px;text-shadow:0 1px 3px rgba(0,0,0,.6)">${credit(FORECAST_CREDIT)}</div>`,
  'View, Minimal card, 16:9, with QR.');
}

// Contact sheet of everything above.
{
  const files = await Promise.all(made.map(async (m) => (await readFile(path.join(outDir, `${m.name}.jpg`))).toString('base64')));
  const H = 560;
  const cells = made.map((m, i) => `<figure style="margin:0;width:${(m.w / m.h) * H}px"><img src="data:image/jpeg;base64,${files[i]}" style="height:${H}px;width:100%;display:block;border-radius:10px;box-shadow:0 2px 10px rgba(0,0,0,.15)"><figcaption style="font:500 18px Barlow;color:#3a4550;margin-top:10px">${m.name}</figcaption></figure>`).join('');
  const sheetW = 2400;
  await page2.setViewportSize({ width: sheetW, height: 1400 });
  await page2.setContent(`<!doctype html><html><head><style>${fontCss}body{margin:0;padding:40px;background:#f3f5f7;width:${sheetW}px;box-sizing:border-box}</style></head><body><div style="display:flex;flex-wrap:wrap;gap:36px">${cells}</div></body></html>`);
  await page2.evaluate(() => document.fonts.ready);
  await page2.screenshot({ path: path.join(outDir, 'overview.jpg'), type: 'jpeg', quality: 80, fullPage: true });
}

await writeFile(path.join(outDir, 'captures.json'), `${JSON.stringify(Object.fromEntries(Object.entries(shots).map(([k, v]) => [k, { hash: v.hash, canvas: v.canvas, ms: v.ms, ...(v.fit ? { fit: v.fit } : {}) }])), null, 1)}\n`);
await browser.close();
await server.close();
