// place: The Place series, and the orbit around a summit: the camera turns around one or more
// stops of a place (a mountain group, a summit, a valley) on the snow the satellite saw last,
// with each stop's names in German, Italian and English, its highest summit and the snow at the
// nearest station. A reel (9:16 MP4).
//   --place NAME   dolomites (default), sella, geisler; see PLACES
//   --turn DEG     degrees the camera turns around each stop, default the place's own; 360 is a
//                  full orbit (best with one stop)
//   --seconds S    seconds per stop, default 5; the last one holds 2.6 s longer on the address
//   --layers LIST  the app's layers, default snow,hillshade,relief,labels,basemap
// docs/social.md, "The place reel", has how to add a place. Render --quick first.

import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { QUICK, SITE, TERRAIN, arg, brand, credit, data, dayOnly, dayTime, fly, frame, mapPage } from '../core.mjs';

export const usage = 'place [--place dolomites|sella|geisler] [--turn DEG] [--seconds S]';
export const variant = () => `-${arg('place', 'dolomites')}`;

// A stop: its names, its highest summit, where the camera turns and how. `at` is the point the
// camera turns around [lat, lon]; `cam` is zoom, bearing at the start and pitch (zoom as in the
// other posts, one more than on screen). The bearing is where the camera looks, so a turn from
// 150 to 220 goes round the stop's north side looking south. Keep zoom and pitch fixed, so the
// terrain keeps its detail level (docs/social.md, How a flight works).
const STOPS = {
  sella: {
    name: 'Sella',
    names: 'Sellagruppe – Gruppo del Sella – Sella group',
    peak: ['Piz Boè', 3152],
    at: [46.511, 11.821], cam: [13.4, 140, 64], turn: 70,
  },
  geisler: {
    name: 'Geisler',
    names: 'Geislergruppe – Odle – Odle group',
    peak: ['Sass Rigais', 3025],
    // From the Villnöss side, onto the north faces.
    at: [46.608, 11.752], cam: [13.6, 150, 64], turn: 60,
  },
};

// A place: a title over the reel and its stops, in order.
const PLACES = {
  dolomites: { title: 'The Dolomites', sub: 'Sella and Geisler, with the snow now', stops: ['sella', 'geisler'] },
  sella: { title: 'The Sella', sub: 'Dolomites, with the snow now', stops: ['sella'] },
  geisler: { title: 'The Geisler', sub: 'Dolomites, with the snow now', stops: ['geisler'] },
};

// The nearest station with a fresh snow depth, within 8 km.
function nearestStation(st, [lat, lon]) {
  const r = Math.PI / 180;
  const km = (s) => 6371 * Math.hypot((s.lon - lon) * r * Math.cos(lat * r), (s.lat - lat) * r);
  const fresh = Date.parse(st.generatedAt) - 24 * 3600e3;
  const best = st.stations
    .filter((s) => s.snowDepthCm !== null && s.observedAt && Date.parse(s.observedAt) >= fresh)
    .map((s) => ({ s, km: km(s) }))
    .filter((x) => x.km <= 8)
    .sort((a, b) => a.km - b.km)[0];
  if (!best) return null;
  const { s } = best;
  // "Meteomont Sellajoch - Meteomont Passo Sella" -> "Sellajoch / Passo Sella".
  const name = s.name.split(' - ').map((p) => p.replace(/^Meteomont /, '')).join(' / ');
  return { name, elevation: s.elevation, cm: Math.round(s.snowDepthCm), change72hCm: s.snowChange72hCm ?? null, observedAt: s.observedAt, km: Number(best.km.toFixed(1)) };
}

export async function run({ outDir }) {
  const key = arg('place', 'dolomites');
  const place = PLACES[key];
  if (!place) throw new Error(`--place is one of ${Object.keys(PLACES).join(', ')}`);

  const st = await data('stations.json');
  const snow = await data('snow.json');
  if (st.stale) throw new Error('The stations on the site are stale');
  const coverDay = snow.cover?.available ? snow.cover.date : null;
  if (!coverDay) throw new Error('No snow from space on the site');
  const stops = place.stops.map((k) => ({ key: k, ...STOPS[k], station: nearestStation(st, STOPS[k].at) }));

  const FPS = QUICK ? 3 : 30;
  const PER = Number(arg('seconds', 5));
  const HOLD = 2.6;
  // An even turn, eased only at the very start and end of each stop.
  const ease = (t) => t - (Math.sin(2 * Math.PI * t) / (2 * Math.PI)) * 0.2;
  const turnArg = arg('turn');

  const t0 = Date.now();
  const segs = [];
  for (const [k, s] of stops.entries()) {
    const last = k === stops.length - 1;
    const n = Math.round(FPS * (PER + (last ? HOLD : 0)));
    const [zoom, b0, pitch] = s.cam;
    const turn = Number(turnArg ?? s.turn);
    const cameras = Array.from({ length: n }, (_, i) => [zoom, s.at[0], s.at[1], b0 + turn * ease(i / (n - 1)), pitch]);
    const flight = () => fly({
      hash: `#map=12/${s.at[0]}/${s.at[1]}/0/60&layers=${arg('layers', `snow,${TERRAIN},labels,basemap`)}`,
      size: [1080, 1920], cameras, labels: 'summits', textScale: 1.5,
      // The stop sits in the open band between the title and the text at the bottom, not in the
      // middle of the frame: padding at the bottom moves the turn's centre up (CSS pixels, the
      // canvas is 540 x 960). jumpTo keeps it.
      setup: () => mapPage.evaluate(() => window.__snowmap.map.setPadding({ top: 0, right: 0, bottom: 220, left: 0 })),
    });
    // A page that does not load (a slow tile server) is tried once more.
    const shots = await flight().catch((e) => {
      if (e.name !== 'TimeoutError') throw e;
      console.log(`${s.key}: ${e.message.split('\n')[0]}, once more`);
      return flight();
    });
    segs.push({ s, shots, last, moveN: Math.round(FPS * PER) });
    console.log(`${s.key}: ${n} frames, ${((Date.now() - t0) / 1000).toFixed(0)} s so far`);
  }

  const placeCredit = credit(`, snow Copernicus Sentinel-2 (${dayOnly(`${coverDay}T12:00:00Z`)}), stations avalanche.report and Province of Bolzano`);
  const stationLine = (x) => (x
    ? `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:24px;margin-top:30px;padding-top:18px;border-top:2px solid rgba(255,255,255,.2)">
        <span class="dim" style="font-size:28px;line-height:1.3">Snow at the nearest station<br><span style="color:#fff">${x.name}, ${x.elevation.toLocaleString('en')} m</span></span>
        <b style="font-size:60px;color:#fff;white-space:nowrap">${x.cm} cm</b></div>`
    : '');
  const body = (s) => `<div class="cap" style="font-size:26px;margin-bottom:12px">${s.names}</div>
    <div class="big" style="font-size:150px">${s.name}</div>
    <div class="dim" style="font-size:36px;margin-top:14px">${s.peak[0]}, ${s.peak[1].toLocaleString('en')} m</div>${stationLine(s.station)}`;
  const END = `<div class="title white" style="font-size:64px;margin-bottom:16px">Your mountain,<br>with the snow now</div>
    <div class="dim" style="font-size:32px;margin-bottom:34px">Snow from space, 330 stations, the forecast.</div>${brand(1.25)}`;

  const tmp = path.join(outDir, '.reel');
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  const FADE = Math.max(1, Math.round(FPS * 0.3));
  const made = new Map();
  let i = 0;
  for (const g of segs) {
    for (const [j, shot] of g.shots.entries()) {
      const name = String(i).padStart(4, '0');
      await writeFile(path.join(tmp, `map-${name}.jpg`), Buffer.from(shot.split(',')[1], 'base64'));
      const end = g.last && j >= g.moveN;
      const alpha = end ? Math.min(1, (j - g.moveN + 1) / FADE) : i === 0 ? 1 : Math.min(1, (j + 1) / FADE);
      // Overlays repeat once faded in; render each look once and copy it.
      const look = `${g.s.key}-${end}-${alpha.toFixed(2)}`;
      const file = path.join(tmp, `ov-${name}.png`);
      if (made.has(look)) await writeFile(file, made.get(look));
      else {
        await frame(file, [1080, 1920], `
          <div class="abs sky" style="height:600px"></div>
          <div class="abs" style="left:80px;right:80px;top:250px">
            <div class="title" style="font-size:80px">${place.title}</div>
            <div class="sub" style="font-size:34px;margin-top:16px">${place.sub}</div>
          </div>
          <div class="abs scrim" style="height:${end ? 900 : 960}px;background:linear-gradient(rgba(12,22,34,0),rgba(12,22,34,.78) 28%,rgba(12,22,34,.92))"></div>
          <div class="abs" style="left:80px;right:180px;bottom:430px;opacity:${alpha}">${end ? END : body(g.s)}</div>
          <div class="abs dim" style="left:80px;right:180px;bottom:350px;font-size:17px">${placeCredit}</div>`, { transparent: true });
        made.set(look, await readFile(file));
      }
      i++;
    }
  }
  const reel = path.join(outDir, 'reel-9x16.mp4');
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-framerate', String(FPS), '-i', path.join(tmp, 'map-%04d.jpg'),
    '-framerate', String(FPS), '-i', path.join(tmp, 'ov-%04d.png'),
    '-filter_complex', `[0:v]fps=30[m];[1:v]fps=30[o];[m][o]overlay=0:0:shortest=1,format=yuv420p[v]`,
    '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-movflags', '+faststart', '-r', '30',
    reel,
  ]);
  const seconds = i / FPS;
  console.log(`made ${path.relative(process.cwd(), reel)} (${seconds.toFixed(1)} s)`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-sseof', '-0.5', '-i', reel, '-frames:v', '1', '-q:v', '3', path.join(outDir, 'reel-end.jpg')]);
  // The start, the middle and the end of each stop's turn, and the end frame.
  const pick = segs.flatMap((_, k) => [0.1, 0.5, 0.9].map((f) => Math.round(30 * PER * (k + f))));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', reel, '-vf', `select='${[...pick, Math.round(30 * seconds) - 10].map((n) => `eq(n\\,${n})`).join('+')}',scale=240:-1,tile=${pick.length + 1}x1`, '-frames:v', '1', '-vsync', 'vfr', path.join(outDir, 'reel-sheet.jpg')]);
  await rm(tmp, { recursive: true, force: true });
  await writeFile(path.join(outDir, 'data.json'), `${JSON.stringify({
    site: SITE, place: key, stationsGeneratedAt: st.generatedAt, stationsAsOf: dayTime(st.generatedAt), coverDay,
    stops: stops.map((s) => ({ key: s.key, name: s.name, names: s.names, peak: s.peak, station: s.station })),
    seconds: Number(seconds.toFixed(1)),
  }, null, 1)}\n`);
}
