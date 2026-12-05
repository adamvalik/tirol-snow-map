// track: The Tour series: a flight along one of our own GPX tracks on the snow of the day it
// was done, the line drawn as the camera goes, with the height and distance on the way
// and the tour's numbers at the end. A reel (9:16 MP4).
//   --gpx FILE         the track (required; read here, never copied into the post)
//   --title TEXT       default: the track's name, "Pennes-Campolasta" as "Pennes to Campolasta"
//   --kind TEXT        default: from the file's <type> (Hike, Ski tour, Trail run, Tour)
//   --date YYYY-MM-DD  default: the day of the first timestamp; the snow is that day's
//   --trim M           metres cut from the start and the end, default 400 (a home, a car)
//   --seconds S        length of the reel, default 14
//   --depth            add the estimated snow depth: a third number with a bar that rises
//                      and falls with the depth at the dot, and a snow cap on the profile
//                      as deep as the snow along the way (into social/posts/<date>-track-depth)
//   --sun              the app's sun and shade for the time you were at each point, with the
//                      clock at the dot, as in the overnight reel (into <date>-track-sun). Needs
//                      a file with times. Slow: every frame waits for the shade; --quick first

import { execFileSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { QUICK, SITE, TERRAIN, TZ, arg, brand, credit, dayOnly, fly, frame, mapPage } from '../core.mjs';
import { clock, parts as local, watchShade } from '../sun.mjs';
import { RAD, along, at as atAlong, bearing, climb, depthsInPage, kindOf, readGpx, resample, smooth } from '../gpx.mjs';

export const usage = 'track --gpx FILE [--title TEXT] [--kind TEXT] [--date YYYY-MM-DD] [--trim M] [--seconds S] [--depth] [--sun]';
export const needs = ['gpx'];
const DEPTH = process.argv.includes('--depth');
const SUN = process.argv.includes('--sun');
// The depth and the sun reels go into their own folders.
export const variant = () => `${DEPTH ? '-depth' : ''}${SUN ? '-sun' : ''}`;

export async function run({ outDir }) {
  // The track. Only its line and its heights are used, with --sun its times too; no heart rate,
  // and nothing of the file is written into the post folder.
  const { raw, hasEle, hasTime, name: fileName, type: fileType } = await readGpx(arg('gpx'));
  if (SUN && !hasTime) throw new Error('--sun needs a GPX file with times');

  // The tour's numbers, of the whole recording.
  const cumRaw = along(raw);
  const totalM = cumRaw.at(-1);
  const stats = {
    distanceM: Math.round(totalM),
    ascentM: hasEle ? Math.round(climb(resample(raw, 10).map((p) => p[2]))) : null,
    highestM: hasEle ? Math.round(Math.max(...raw.map((p) => p[2]))) : null,
  };

  // The line that is shown: the start and the end cut (docs/social.md, Tours), a point every 10 m.
  const trimM = Math.min(Number(arg('trim', 400)), totalM / 6);
  const kept = raw.filter((_, i) => cumRaw[i] >= trimM && cumRaw[i] <= totalM - trimM).map((p) => [p[0], p[1], hasEle ? p[2] : 0, SUN ? p[3] : 0]);
  const STEP = 10;
  const P = resample(kept, STEP);
  const cumP = along(P);
  const times = P.map((p) => p[3]);
  const L = cumP.at(-1);
  // Box averages over ±k points: the camera follows a calm line, the height reads without GPS jitter.
  const [camLon, camLat, eleS] = [smooth(P, 15, 0), smooth(P, 15, 1), smooth(P, 3, 2)];
  const at = (arr, s) => atAlong(arr, s, L);
  const camAt = (s) => [at(camLon, s), at(camLat, s)];
  // The flight: along the line, then a hold at the end with a slow turn while the numbers show.
  // Zoom and tilt stay fixed, as in the weekend reel, so the terrain does not pop.
  const FPS = QUICK ? 3 : 30;
  const SECONDS = Number(arg('seconds', SUN ? 18 : 14));
  const HOLD = 3;
  const count = Math.round(FPS * SECONDS);
  const followN = Math.round(FPS * (SECONDS - HOLD));
  // Already moving at the first frame, gliding to a stop at the end.
  const speed = (t) => Math.min(1, 0.55 + (0.45 * t) / 0.15) * (t < 0.8 ? 1 : 0.5 + 0.5 * Math.cos((Math.PI * (t - 0.8)) / 0.2));
  const prog = [0];
  for (let i = 1; i < followN; i++) prog.push(prog[i - 1] + speed(i / (followN - 1)));
  const sAt = Array.from({ length: count }, (_, i) => (i < followN ? (L * prog[i]) / prog[followN - 1] : L));
  // About a third of the tour across the frame, between 2 and 7 km.
  const viewM = Math.max(2000, Math.min(7000, L * 0.3));
  const lat0 = camLat.reduce((a, b) => a + b, 0) / camLat.length;
  const ZOOM = Math.log2((156543.03 * Math.cos(lat0 * RAD)) / (viewM / 1080));
  const PITCH = 60;
  // Looking along the way the track goes over a long stretch, so switchbacks do not swing it.
  const D = Math.max(300, Math.min(1500, L * 0.08));
  const clampS = (s) => Math.max(0, Math.min(L, s));
  let headings = sAt.map((s) => bearing(camAt(clampS(s - D)), camAt(clampS(s + D))));
  for (let i = 1; i < count; i++) headings[i] -= 360 * Math.round((headings[i] - headings[i - 1]) / 360);
  const sigma = 0.8 * FPS;
  headings = headings.map((_, i) => {
    let [sum, wsum] = [0, 0];
    for (let m = Math.max(0, i - 3 * sigma); m <= Math.min(count - 1, i + 3 * sigma); m++) {
      const w = Math.exp(-(((m - i) / sigma) ** 2) / 2);
      [sum, wsum] = [sum + w * headings[Math.round(m)], wsum + w];
    }
    return sum / wsum;
  });
  const cameras = sAt.map((s, i) => {
    const h = i < followN ? 0 : (i - followN + 1) / (count - followN);
    const turn = 22 * (h - Math.sin(2 * Math.PI * h) / (2 * Math.PI));
    // The dot about in the middle, between the title and the numbers; in the hold the camera eases
    // back towards the viewer, so the dot rises above the taller panel with the numbers.
    const back = viewM * 0.22 * (h - Math.sin(2 * Math.PI * h) / (2 * Math.PI));
    const b = (headings[i] + turn) * RAD;
    const [lon0, lat0c] = camAt(s);
    const lat = lat0c - (back * Math.cos(b)) / 111_320;
    const lon = lon0 - (back * Math.sin(b)) / (111_320 * Math.cos(lat0c * RAD));
    return [ZOOM, lat, lon, headings[i] + turn, PITCH];
  });

  const firstTime = raw.find((p) => Number.isFinite(p[3]))?.[3];
  const date = arg('date', firstTime ? new Date(firstTime).toLocaleDateString('en-CA', { timeZone: TZ }) : null);
  const dateText = date ? `${dayOnly(`${date}T12:00:00Z`)} ${date.slice(0, 4)}` : null;
  const kind = arg('kind', kindOf(fileType));
  // With --sun, a line over the clock: sunrise and sunset over a flat horizon at the middle of the
  // way, and once the sun is down, that it is.
  const { getPosition, getTimes } = await import('suncalc');
  const mid = P[Math.floor(P.length / 2)];
  const sunTimes = getTimes(new Date(at(times, L / 2)), mid[1], mid[0]);
  const sunNote = (t) => {
    // In degrees, as this suncalc gives it.
    const alt = getPosition(new Date(t), mid[1], mid[0]).altitude;
    if (t > +sunTimes.sunset) return alt > -6 ? `Sunset was ${clock(sunTimes.sunset)}, dusk` : 'After dark';
    if (t < +sunTimes.sunrise) return `Sunrise ${clock(sunTimes.sunrise)}`;
    return `Sunset ${clock(sunTimes.sunset)}`;
  };
  const parts = (fileName ?? '').split(/\s*(?:→|->|–|-)\s*/).filter(Boolean);
  const title = arg('title', parts.length === 2 ? `${parts[0]} to ${parts[1]}` : fileName || 'A tour in South Tyrol');

  // The snow of that day (the day slider) as the satellite saw it, white on the land cover: forest,
  // meadows and rock read as a real place, and white needs no legend.
  // With --sun the clock is the time at the dot, from the file: the camera moves evenly along the
  // way, so a long break makes the clock jump ahead.
  const tAt = sAt.map((s) => at(times, s));
  const layers = arg('layers', `snow,${SUN ? 'sun,' : ''}basemap,${TERRAIN},labels`);
  const hash = `#map=12/${lat0.toFixed(4)}/${camLon[0].toFixed(4)}/0/${PITCH}&layers=${layers}${date ? `&day=${date}` : ''}${SUN ? `&sun=${new Date(tAt[0]).toISOString().slice(0, 16)}Z` : ''}`;
  if (SUN) await watchShade(mapPage);
  // A plain GPX of the shown line only, for the app's own snow-along-the-track check.
  const gpxText = `<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>${P.map((p) => `<trkpt lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}">${hasEle ? `<ele>${p[2].toFixed(1)}</ele>` : ''}</trkpt>`).join('')}</trkseg></trk></gpx>`;
  let snow = null;
  const t0 = Date.now();
  let sunLabel = '';
  const shots = await fly({
    hash, size: [1080, 1920], cameras, labels: 'local', textScale: 1.5,
    setup: async () => {
      snow = await mapPage.evaluate(async ({ line, gpxText }) => {
        const { map, gpx } = window.__snowmap;
        let along = null;
        try {
          await gpx.load(gpxText, 'track.gpx');
          for (let k = 0; k < 60 && !(along = gpx.snow()); k++) await new Promise((r) => setTimeout(r, 500));
        } catch (e) {
          console.log('snow along the track:', e.message);
        }
        // The app's own drawing of the track is replaced by one that grows with the flight.
        for (const id of ['gpx-casing', 'gpx-line', 'gpx-ends', 'gpx-hit', 'gpx-label']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none');
        const color = '#7048e8';
        map.addSource('reel-track', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        const below = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
        const round = { 'line-cap': 'round', 'line-join': 'round' };
        const role = (r) => ['==', ['get', 'role'], r];
        // The way on, dashed: in the track's colour, which shows on snow and on grass alike.
        map.addLayer({ id: 'reel-ahead', type: 'line', source: 'reel-track', filter: role('ahead'), layout: round, paint: { 'line-color': color, 'line-width': 3, 'line-opacity': 0.6, 'line-dasharray': [1.2, 1.6] } }, below);
        map.addLayer({ id: 'reel-casing', type: 'line', source: 'reel-track', filter: role('done'), layout: round, paint: { 'line-color': '#ffffff', 'line-width': 8 } }, below);
        map.addLayer({ id: 'reel-line', type: 'line', source: 'reel-track', filter: role('done'), layout: round, paint: { 'line-color': color, 'line-width': 4.5 } }, below);
        map.addLayer({ id: 'reel-head', type: 'circle', source: 'reel-track', filter: role('head'), paint: { 'circle-radius': 8, 'circle-color': color, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3, 'circle-pitch-alignment': 'viewport' } });
        window.__trackAt = (f) => {
          const x = f * (line.length - 1);
          const i = Math.min(line.length - 2, Math.floor(x));
          const head = [0, 1].map((j) => line[i][j] + (line[i + 1][j] - line[i][j]) * (x - i));
          const feature = (r, geometry) => ({ type: 'Feature', properties: { role: r }, geometry });
          map.getSource('reel-track').setData({ type: 'FeatureCollection', features: [
            feature('ahead', { type: 'LineString', coordinates: line }),
            feature('done', { type: 'LineString', coordinates: [...line.slice(0, i + 1), head] }),
            feature('head', { type: 'Point', coordinates: head }),
          ] });
        };
        // The app draws the shade under the snow cells, which would hide it on the snow: here it goes
        // right above them, as in the overnight reel.
        const ids = map.getStyle().layers.map((l) => l.id);
        const top = Math.max(...['snow-white', 'snow-cover', 'snow-depth', 'snow-confidence'].map((id) => ids.indexOf(id)));
        if (top >= 0 && ids[top + 1]) for (const id of ['sun-shadows', 'sun-shadows-detail']) if (map.getLayer(id)) map.moveLayer(id, ids[top + 1]);
        return along && { date: along.date, sensor: along.sensor, day: along.day, route: along.route, points: along.points };
      }, { line: P.map((p) => [p[0], p[1]]), gpxText });
      // The depth estimate at the same profile points.
      if (DEPTH && snow) snow.depths = await mapPage.evaluate(depthsInPage, snow.day).catch((e) => console.log('depth along the track:', e.message) ?? null);
      console.log('snow along the track:', JSON.stringify({ ...snow, points: snow?.points.length, depths: snow?.depths && Math.max(...snow.depths.filter((d) => d !== null)) }));
      if (DEPTH && !snow?.depths) throw new Error('No snow depth estimate for this day');
    },
    before: async (i) => {
      if (!SUN) return mapPage.evaluate((f) => window.__trackAt(f), sAt[i] / L);
      // The line, the camera, then the date and the minute on the app's own sun controls, as a
      // person would set them, and the shot once the shade for it is drawn.
      const p = local(tAt[i]);
      const r = await mapPage.evaluate(
        async ({ f, cam: [zoom, la, lo, bearing, pitch], day, minute, first }) => {
          window.__trackAt(f);
          // The panel with the clock is taller: the dot 200 px higher, by the padding (CSS pixels).
          if (first) window.__snowmap.map.setPadding({ top: 0, bottom: 200, left: 0, right: 0 });
          window.__snowmap.map.jumpTo({ center: [lo, la], zoom: zoom - 1, bearing, pitch });
          return window.__setSun(day, minute, first);
        },
        { f: sAt[i] / L, cam: cameras[i], day: `${p.year}-${p.month}-${p.day}`, minute: +p.hour * 60 + +p.minute + +p.second / 60, first: i === 0 },
      );
      sunLabel = r.label;
      if (r.waiting > 0) console.log(`frame ${i}: the shade was not drawn in ${r.ms} ms`);
      if (i % 25 === 0) console.log(`frame ${i}/${count} (${sunLabel}), ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    },
  });
  console.log(`flight of ${count} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);

  // The overlay: the title, the height and the distance on the way with a profile, then the numbers.
  const num = (v) => Math.round(v).toLocaleString('en');
  const km = (m) => `${(m / 1000).toFixed(1)} km`;
  const route = snow?.route;
  const snowLine = !route ? null
    : route.snow >= 0.05 && route.lowestSnowM ? `Snow on ${Math.round(route.snow * 100)} % of the way, from ${num(Math.round(route.lowestSnowM / 10) * 10)} m`
      : route.unseen < 0.5 ? 'No snow seen along the way' : null;
  const snowWhen = snow ? `seen from space ${dayOnly(`${snow.date}T12:00:00Z`)}` : null;
  const [minE, maxE] = [Math.min(...eleS), Math.max(...eleS)];
  const PW = 820;
  const PH = 150;
  const px = (s) => (s / L) * PW;
  // With --depth the profile keeps room above it for the snow cap.
  const CAP = 30;
  const TOP = DEPTH ? CAP + 6 : 8;
  const py = (e) => TOP + ((maxE - e) / (maxE - minE || 1)) * (PH - TOP - 8);
  // The depth estimate at the profile points (250 m cells), a little smoothed so the bar moves
  // rather than jumps from cell to cell; the scale reaches a round number above the deepest.
  const rawD = snow?.depths ?? [];
  const dSm = rawD.map((_, i) => {
    let [sum, n] = [0, 0];
    for (let m = Math.max(0, i - 4); m <= Math.min(rawD.length - 1, i + 4); m++) if (rawD[m] !== null) [sum, n] = [sum + rawD[m], n + 1];
    return n ? sum / n : 0;
  });
  const maxD = Math.max(0, ...rawD.filter((d) => d !== null));
  const scaleMax = [20, 30, 40, 50, 60, 80, 100, 150, 200, 300].find((v) => v >= maxD * 1.15) ?? Math.ceil(maxD / 100) * 100;
  const depthAt = (s) => (dSm.length ? at(dSm, s) : 0);
  const prof = Array.from({ length: 201 }, (_, k) => [px((L * k) / 200), py(at(eleS, (L * k) / 200))]);
  const area = `M0,${PH} ${prof.map(([x, y]) => `L${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} L${PW},${PH} Z`;
  // What the satellite saw along the way, as runs of one state; the app's points are evenly spaced.
  // With --depth the ground is one tone and the snow sits on it as a cap as deep as the estimate.
  const FILL = DEPTH
    ? { snow: 'rgba(255,255,255,.2)', bare: 'rgba(255,255,255,.2)', unseen: 'url(#hatch)', null: 'rgba(255,255,255,.2)' }
    : { snow: '#f4f7fa', bare: '#a8916f', unseen: 'url(#hatch)', null: 'rgba(255,255,255,.2)' };
  const capPts = dSm.map((d, k) => {
    const x = (k / (dSm.length - 1)) * PW;
    const y = py(at(eleS, (x / PW) * L));
    return [x, y, y - (Math.min(d, scaleMax) / scaleMax) * CAP];
  });
  const capPath = capPts.length ? `M${capPts.map(([x, , t]) => `${x.toFixed(1)},${t.toFixed(1)}`).join(' L')} L${[...capPts].reverse().map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')} Z` : '';
  const swatch = (bg) => `<i style="display:inline-block;width:26px;height:14px;border-radius:3px;background:${bg};margin-right:9px"></i>`;
  const runs = [];
  const states = snow?.points ?? [];
  states.forEach((st, k) => {
    const [x0, x1] = [Math.max(0, k - 0.5), Math.min(states.length - 1, k + 0.5)].map((v) => (v / (states.length - 1)) * PW);
    if (runs.at(-1)?.st === String(st)) runs.at(-1).x1 = x1;
    else runs.push({ st: String(st), x0, x1 });
  });
  const unseenShare = states.length ? states.filter((x) => x === 'unseen').length / states.length : 0;
  const profile = (s) => `<svg width="${PW}" height="${PH}" viewBox="0 0 ${PW} ${PH}" style="display:block;margin-top:26px;overflow:visible">
      <defs><clipPath id="area"><path d="${area}"/></clipPath>
        <pattern id="hatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="rgba(120,132,144,.55)"/><rect width="4" height="12" fill="rgba(255,255,255,.55)"/></pattern></defs>
      <g clip-path="url(#area)">
        ${DEPTH ? `<rect x="0" y="0" width="${PW}" height="${PH}" fill="${FILL.null}"/>${runs.filter((r) => r.st === 'unseen').map((r) => `<rect x="${r.x0.toFixed(1)}" y="0" width="${(r.x1 - r.x0).toFixed(1)}" height="${PH}" fill="${FILL.unseen}"/>`).join('')}`
          : runs.length ? runs.map((r) => `<rect x="${r.x0.toFixed(1)}" y="0" width="${(r.x1 - r.x0 + 0.6).toFixed(1)}" height="${PH}" fill="${FILL[r.st] ?? FILL.null}"/>`).join('') : `<rect x="0" y="0" width="${px(s).toFixed(1)}" height="${PH}" fill="#7048e8"/>`}
        <rect x="${px(s).toFixed(1)}" y="0" width="${(PW - px(s)).toFixed(1)}" height="${PH}" fill="rgba(12,22,34,.6)"/>
      </g>
      ${capPath ? `<defs><clipPath id="done"><rect x="0" y="0" width="${px(s).toFixed(1)}" height="${PH}"/></clipPath><clipPath id="ahead"><rect x="${px(s).toFixed(1)}" y="0" width="${(PW - px(s)).toFixed(1)}" height="${PH}"/></clipPath></defs>
        <path d="${capPath}" fill="#eef4fb" clip-path="url(#done)"/><path d="${capPath}" fill="#eef4fb" opacity=".35" clip-path="url(#ahead)"/>` : ''}
      <path d="${prof.map(([x, y], k) => `${k ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" fill="none" stroke="rgba(255,255,255,.9)" stroke-width="3"/>
      <circle cx="${px(s).toFixed(1)}" cy="${py(at(eleS, s)).toFixed(1)}" r="11" fill="#7048e8" stroke="#fff" stroke-width="4"/></svg>
      ${runs.length ? `<div class="dim" style="display:flex;gap:30px;font-size:23px;margin-top:14px;align-items:center">
        ${DEPTH ? `<span>${swatch('#eef4fb')}snow depth, up to ${maxD} cm (estimate)</span>`
          : `<span>${swatch(FILL.snow)}snow${route?.lowestSnowM ? `, from ${num(Math.round(route.lowestSnowM / 10) * 10)} m` : ''}</span><span>${swatch(FILL.bare)}bare</span>`}
        ${unseenShare >= 0.02 ? `<span><svg width="26" height="14" style="vertical-align:-1px;margin-right:9px"><defs><pattern id="h2" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="rgba(120,132,144,.55)"/><rect width="3" height="8" fill="rgba(255,255,255,.55)"/></pattern></defs><rect width="26" height="14" rx="3" fill="url(#h2)"/></svg>not seen (cloud)</span>` : ''}
      </div>` : ''}`;
  const row = (label, value) => `<div style="display:flex;justify-content:space-between;align-items:baseline;padding:12px 0;border-top:2px solid rgba(255,255,255,.16)">
      <span style="font-size:34px;font-weight:600;color:#fff">${label}</span><b style="font-size:52px;color:#fff;font-weight:700">${value}</b></div>`;
  // With --depth a third number, the snow at the dot, with a thin bar under it that fills to the
  // depth on the scale of the deepest along the way. The units are set smaller so three fit, and
  // the columns have fixed widths, so the snow does not shift when the distance gains a digit.
  const unit = (u) => `<span style="font-size:.5em;font-weight:600;margin-left:.14em">${u}</span>`;
  const stat = (label, value, width, extra = '') => `<div style="${DEPTH ? `width:${width}px;flex:none` : ''}"><div class="cap" style="font-size:26px;margin-bottom:10px">${label}</div><div class="big" style="font-size:${DEPTH ? 96 : 104}px;white-space:nowrap">${value}</div>${extra}</div>`;
  const live = (s, i) => {
    if (SUN) {
      const rows = [hasEle && ['Height', `${num(at(eleS, s))} m`], ['Distance', km(trimM + s)]].filter(Boolean);
      return `<div class="cap" style="font-size:26px;margin-bottom:4px">${sunNote(tAt[i])}</div>
      <div style="display:flex;align-items:flex-end;justify-content:space-between;font-variant-numeric:tabular-nums">
        <div class="big" style="font-size:150px">${clock(tAt[i])}</div>
        <div style="display:grid;gap:16px;width:340px;padding-bottom:18px">${rows.map(([k, v]) => `<div style="display:flex;justify-content:space-between;align-items:baseline"><span class="cap" style="font-size:22px">${k}</span><b class="big" style="font-size:56px;white-space:nowrap">${v}</b></div>`).join('')}</div>
      </div>
      ${hasEle ? profile(s) : ''}`;
    }
    const d = Math.round(depthAt(s));
    const bar = `<div style="height:8px;border-radius:4px;margin-top:14px;background:rgba(255,255,255,.22);overflow:hidden"><div style="height:100%;width:${((Math.min(d, scaleMax) / scaleMax) * 100).toFixed(1)}%;background:#eef4fb;border-radius:4px"></div></div>`;
    return `<div style="display:flex;gap:${DEPTH ? 44 : 70}px;font-variant-numeric:tabular-nums">
      ${hasEle ? stat('Height', DEPTH ? `${num(at(eleS, s))}${unit('m')}` : `${num(at(eleS, s))} m`, 290) : ''}
      ${stat('Distance', DEPTH ? `${((trimM + s) / 1000).toFixed(1)}${unit('km')}` : km(trimM + s), 260)}
      ${DEPTH ? stat('Snow', `${d}${unit('cm')}`, 180, bar) : ''}</div>
      ${hasEle ? profile(s) : ''}`;
  };
  const end = `<div class="cap" style="font-size:26px;margin-bottom:10px">The ${kind.toLowerCase()}</div>
      ${row('Distance', km(stats.distanceM))}${stats.ascentM !== null ? row('Climb', `${num(stats.ascentM)} m`) : ''}${stats.highestM !== null ? row('Highest point', `${num(stats.highestM)} m`) : ''}${DEPTH && maxD >= 1 ? row('Deepest snow, estimated', `~${maxD} cm`) : ''}
      ${snowLine ? `<div class="dim" style="font-size:28px;margin-top:16px">${snowLine}, ${snowWhen}</div>` : ''}
      <div style="margin-top:${DEPTH ? 28 : 36}px">${brand(1.25)}</div><div class="dim" style="font-size:30px;margin-top:20px">Put your own GPX on the snow</div>`;
  const trCredit = credit(`${DEPTH || layers.includes('depth') ? ', snow from stations and Copernicus Sentinel-2' : ', snow Copernicus Sentinel-2'}${SUN ? '. Shade for a clear sky, without trees' : ''}`);

  const tmp = path.join(outDir, '.reel');
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp);
  const FADE = Math.max(1, Math.round(FPS * 0.35));
  for (let i = 0; i < count; i++) {
    const name = String(i).padStart(4, '0');
    await writeFile(path.join(tmp, `map-${name}.jpg`), Buffer.from(shots[i].split(',')[1], 'base64'));
    const atEnd = i >= followN;
    const alpha = atEnd ? Math.min(1, (i - followN + 1) / FADE) : 1;
    await frame(path.join(tmp, `ov-${name}.png`), [1080, 1920], `
      <div class="abs sky" style="height:540px"></div>
      <div class="abs" style="left:80px;right:80px;top:250px">
        <div class="title" style="font-size:80px">${title}</div>
        <div class="sub" style="font-size:34px;margin-top:16px">${kind}${dateText ? `, ${dateText}` : ''}, South Tyrol</div>
      </div>
      <div class="abs scrim" style="height:${atEnd ? 1040 : SUN ? 1080 : 820}px;background:linear-gradient(rgba(12,22,34,0),rgba(12,22,34,.85) 26%,rgba(12,22,34,.94))"></div>
      <div class="abs" style="left:80px;right:180px;bottom:430px;opacity:${alpha}">${atEnd ? end : live(sAt[i], i)}</div>
      <div class="abs dim" style="left:80px;right:180px;bottom:350px;font-size:17px">${trCredit}</div>`, { transparent: true });
  }
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-framerate', String(FPS), '-i', path.join(tmp, 'map-%04d.jpg'),
    '-framerate', String(FPS), '-i', path.join(tmp, 'ov-%04d.png'),
    '-filter_complex', `[0:v]fps=30[m];[1:v]fps=30[o];[m][o]overlay=0:0:shortest=1,format=yuv420p[v]`,
    '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-movflags', '+faststart', '-r', '30',
    path.join(outDir, 'reel-9x16.mp4'),
  ]);
  console.log(`made ${path.relative(process.cwd(), path.join(outDir, 'reel-9x16.mp4'))} (${SECONDS} s)`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-sseof', '-0.5', '-i', path.join(outDir, 'reel-9x16.mp4'), '-frames:v', '1', '-q:v', '3', path.join(outDir, 'reel-end.jpg')]);
  // Contact sheet: early, middle, late in the flight and the end.
  const n30 = 30 * SECONDS;
  const pick = [Math.round(n30 * 0.08), Math.round(n30 * 0.35), Math.round(n30 * 0.65), n30 - 10];
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(outDir, 'reel-9x16.mp4'), '-vf', `select='${pick.map((n) => `eq(n\\,${n})`).join('+')}',scale=360:-1,tile=4x1`, '-frames:v', '1', '-vsync', 'vfr', path.join(outDir, 'reel-sheet.jpg')]);
  await rm(tmp, { recursive: true, force: true });
  // The numbers in the post, for the caption; no positions or times.
  await writeFile(path.join(outDir, 'data.json'), `${JSON.stringify({ site: SITE, title, kind, date, ...stats, trimM: Math.round(trimM), shownM: Math.round(L), seconds: SECONDS, ...(DEPTH ? { maxDepthCm: maxD } : {}), ...(SUN ? { start: clock(raw[0][3]), end: clock(raw.at(-1)[3]), sunrise: clock(sunTimes.sunrise), sunset: clock(sunTimes.sunset) } : {}), snow: snow && { ...snow, points: undefined, depths: undefined } }, null, 1)}\n`);
}
