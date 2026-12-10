// history: Snow over the decades, a Comparison: for each winter since 1950, more or fewer days
// with snow on the ground than the 1961–1990 average, at three heights, as stripes that fill in
// year by year. A reel (9:16 MP4). From ERA5-Land, a reanalysis (a weather model run over the
// past with the observations of the time), through Open-Meteo's archive.
//   --threshold CM   snow on the ground from this depth, default 5
// ERA5-Land's cells are about 9 km across, so a cell's snow is that of its average height: the
// three cells in CELLS are picked by their average height (Open-Meteo's `elevation=nan`), not by a
// village. Its depths in the Alps are known to run high, so the reel shows only the change against
// the cell's own 1961–1990 average, never a number of days. The archive is read once and kept in
// the post's folder as era5.json (about 6,000 of Open-Meteo's daily 10,000 calls); render again
// with the same --out to reuse it.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ISLAND_STORY, QUICK, SITE, TERRAIN, arg, brand, capture, frame, mapPage } from '../core.mjs';

export const usage = 'history [--threshold CM]';

// One ERA5-Land cell a height: [label, lat, lon], the cell's average height checked against the
// archive's answer below.
const CELLS = [
  ['About 2,000 m', 46.5, 11.8, 2069],
  ['About 1,600 m', 46.5, 11.6, 1602],
  ['About 1,000 m', 46.6, 11.2, 1052],
];
const FIRST = 1950;
const NORMAL = [1961, 1990];
// A winter is November to April; the winter of 1950 is Nov 1950 to Apr 1951.
const inWinter = (m) => m >= 11 || m <= 4;
const BLUE = '#3b86d6';
const BROWN = '#a8865c';

export async function run({ outDir }) {
  const TH = Number(arg('threshold', 5)) / 100;
  const cache = path.join(outDir, 'era5.json');
  let era;
  if (existsSync(cache)) era = JSON.parse(await readFile(cache, 'utf8'));
  else {
    // The last full winter: the one that ended in April of this year or the last.
    const now = new Date();
    const lastEnd = now.getUTCMonth() >= 4 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
    const url = new URL('https://archive-api.open-meteo.com/v1/archive');
    url.search = new URLSearchParams({
      latitude: CELLS.map((c) => c[1]).join(','), longitude: CELLS.map((c) => c[2]).join(','),
      start_date: `${FIRST}-11-01`, end_date: `${lastEnd}-04-30`, daily: 'snow_depth_max', models: 'era5_land',
      elevation: CELLS.map(() => 'nan').join(','), timezone: 'Europe/Rome',
    });
    console.log('reading the ERA5-Land archive (a minute)');
    // Through the browser, so it takes the same proxy as the map.
    const res = await mapPage.goto(url.href, { timeout: 180_000 });
    if (!res.ok()) throw new Error(`Open-Meteo archive: HTTP ${res.status()} ${await res.text()}`);
    era = await res.json();
    await writeFile(cache, JSON.stringify(era));
  }
  const rows = CELLS.map(([label, , , height], k) => {
    const p = era[k];
    if (Math.abs(p.elevation - height) > 100) throw new Error(`${label}: the cell's height is ${p.elevation} m, not about ${height} m`);
    const winters = new Map();
    p.daily.time.forEach((t, i) => {
      const [y, m] = [Number(t.slice(0, 4)), Number(t.slice(5, 7))];
      const v = p.daily.snow_depth_max[i];
      if (!inWinter(m) || v === null) return;
      const w = m >= 11 ? y : y - 1;
      const acc = winters.get(w) ?? { days: 0, n: 0 };
      acc.n++;
      if (v >= TH) acc.days++;
      winters.set(w, acc);
    });
    // Whole winters only (181 or 182 days).
    const full = [...winters.entries()].filter(([, a]) => a.n >= 180).sort((a, b) => a[0] - b[0]).map(([w, a]) => ({ w, days: a.days }));
    const normal = full.filter((x) => x.w >= NORMAL[0] && x.w <= NORMAL[1]);
    const base = normal.reduce((s, x) => s + x.days, 0) / normal.length;
    const mean = (from, to) => { const xs = full.filter((x) => x.w >= from && x.w <= to); return xs.reduce((s, x) => s + x.days, 0) / xs.length; };
    const last = full.at(-1).w;
    return { label, height: p.elevation, lat: p.latitude, lon: p.longitude, base, winters: full.map((x) => ({ ...x, diff: x.days - base })), recent: mean(last - 9, last) - base, last };
  });
  const years = rows[0].winters.map((x) => x.w);
  const span = `${years[0]}/${String(years[0] + 1).slice(2)} to ${years.at(-1)}/${String(years.at(-1) + 1).slice(2)}`;
  const winterName = (w) => `${w}/${String(w + 1).slice(2)}`;
  const scale = Math.max(...rows.flatMap((r) => r.winters.map((x) => Math.abs(x.diff))));

  const island = await capture({ hash: `#map=8/46.6/11.45/0/30&layers=${TERRAIN},island`, size: [1080, 1920], camera: ISLAND_STORY, labels: 'none' });
  const tmp = path.join(outDir, '.reel');
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  await writeFile(path.join(tmp, 'map.jpg'), Buffer.from(island.split(',')[1], 'base64'));

  // A stripe a winter: blue for more days with snow than the cell's 1961–1990 average, brown
  // for fewer, the stronger the further off; the ones not yet reached are empty.
  const stripe = (d, on) => {
    if (!on) return '<i style="flex:1"></i>';
    const a = Math.min(1, Math.abs(d) / scale);
    return `<i style="flex:1;background:${d >= 0 ? BLUE : BROWN};opacity:${(0.2 + 0.8 * a).toFixed(2)}"></i>`;
  };
  const days = (v) => `${Math.abs(Math.round(v))} day${Math.abs(Math.round(v)) === 1 ? '' : 's'}`;
  const body = (k, end) => `<div style="display:grid;gap:34px">${rows.map((r) => `<div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px">
        <span class="cap" style="font-size:26px">${r.label}</span>
        ${end ? `<b style="font-size:34px;color:#fff">${days(r.recent)} ${r.recent < 0 ? 'fewer' : 'more'} a winter</b>` : ''}
      </div>
      <div style="display:flex;height:110px;border-radius:6px;overflow:hidden;background:rgba(255,255,255,.08)">${r.winters.map((x, j) => stripe(x.diff, j <= k)).join('')}</div></div>`).join('')}
    <div style="display:flex;justify-content:space-between;font-size:24px" class="dim"><span>${years[0]}</span><span>${end ? `Last 10 winters against ${NORMAL[0]}–${NORMAL[1]}` : winterName(years[Math.min(k, years.length - 1)])}</span><span>${years.at(-1)}</span></div></div>`;
  const key = `<div style="display:flex;gap:28px;font-size:24px;margin-top:22px" class="dim">
      <span><i style="display:inline-block;width:20px;height:20px;background:${BLUE};border-radius:3px;vertical-align:-3px;margin-right:8px"></i>More days with snow</span>
      <span><i style="display:inline-block;width:20px;height:20px;background:${BROWN};border-radius:3px;vertical-align:-3px;margin-right:8px"></i>Fewer</span></div>`;
  const histCredit = `ERA5-Land reanalysis (Copernicus Climate Change Service, ECMWF) through Open-Meteo, 9 km cells by their average height; days with ${Math.round(TH * 100)} cm of snow or more, November to April, against ${NORMAL[0]}–${NORMAL[1]}. © OpenStreetMap contributors, © Mapterhorn`;

  const FPS = QUICK ? 5 : 30;
  const [HOLD0, RUN, HOLD1, ENDS] = [1.2, 7, 1.6, 3];
  const total = Number((HOLD0 + RUN + HOLD1 + ENDS).toFixed(1));
  const count = Math.round(total * FPS);
  const made = new Map();
  for (let i = 0; i < count; i++) {
    const t = i / FPS;
    const k = Math.floor(Math.min(1, Math.max(0, (t - HOLD0) / RUN)) * (years.length - 1));
    const end = t >= HOLD0 + RUN + HOLD1;
    const look = `${t < HOLD0 ? -1 : k}-${end}`;
    if (!made.has(look)) {
      const file = path.join(tmp, `look-${made.size}.png`);
      await frame(file, [1080, 1920], `
        <div class="abs sky" style="height:560px"></div>
        <div class="abs" style="left:80px;right:80px;top:250px">
          <div class="title" style="font-size:80px">Snow over the decades</div>
          <div class="sub" style="font-size:34px;margin-top:16px">South Tyrol, every winter from ${span}</div>
        </div>
        <div class="abs scrim" style="height:1450px;background:linear-gradient(rgba(12,22,34,0),rgba(12,22,34,.9) 16%,rgba(12,22,34,.96))"></div>
        <div class="abs" style="left:80px;right:80px;bottom:${end ? 560 : 430}px">
          <div class="dim" style="font-size:30px;margin-bottom:26px">Days with snow on the ground, against the ${NORMAL[0]}–${NORMAL[1]} average</div>
          ${body(t < HOLD0 ? -1 : k, end)}${end ? '' : key}</div>
        ${end ? `<div class="abs" style="left:80px;right:80px;bottom:400px">${brand(1.1)}</div>` : ''}
        <div class="abs dim" style="left:80px;right:180px;bottom:300px;font-size:17px">${histCredit}</div>`, { transparent: true });
      made.set(look, file);
    }
    await copyFile(made.get(look), path.join(tmp, `ov-${String(i).padStart(4, '0')}.png`));
  }
  const reel = path.join(outDir, 'reel-9x16.mp4');
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-loop', '1', '-framerate', '30', '-t', String(total), '-i', path.join(tmp, 'map.jpg'),
    '-framerate', String(FPS), '-i', path.join(tmp, 'ov-%04d.png'),
    // A slow push in on the island, so the background is not still.
    '-filter_complex', `[0:v]scale=2160:3840,zoompan=z='1+0.08*on/${Math.round(total * 30)}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1080x1920:fps=30[m];[1:v]fps=30[o];[m][o]overlay=0:0:shortest=1,format=yuv420p[v]`,
    '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-movflags', '+faststart', '-r', '30',
    reel,
  ]);
  console.log(`made ${path.relative(process.cwd(), reel)} (${total.toFixed(1)} s)`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-sseof', '-0.5', '-i', reel, '-frames:v', '1', '-q:v', '3', path.join(outDir, 'reel-end.jpg')]);
  const pick = [HOLD0 + RUN * 0.3, HOLD0 + RUN * 0.7, HOLD0 + RUN + 0.5, total - 0.3].map((s) => Math.round(s * 30));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', reel, '-vf', `select='${pick.map((x) => `eq(n\\,${x})`).join('+')}',scale=300:-1,tile=${pick.length}x1`, '-frames:v', '1', '-vsync', 'vfr', path.join(outDir, 'reel-sheet.jpg')]);
  await rm(tmp, { recursive: true, force: true });

  await writeFile(path.join(outDir, 'data.json'), `${JSON.stringify({
    site: SITE, source: 'ERA5-Land via archive-api.open-meteo.com, daily snow_depth_max, elevation=nan (cell average height)',
    thresholdCm: Math.round(TH * 100), normal: NORMAL, winters: 'November to April',
    cells: rows.map((r) => ({ label: r.label, heightM: r.height, lat: r.lat, lon: r.lon, normalDays: Math.round(r.base), last10VsNormalDays: Math.round(r.recent), lastWinter: r.last,
      winters: r.winters.map((x) => ({ winter: x.w, days: x.days, diff: Math.round(x.diff) })) })),
    seconds: total,
  }, null, 1)}\n`);
}
