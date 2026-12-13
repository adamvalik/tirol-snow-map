// history: Snow over the decades, a Comparison. A reel (9:16 MP4) with a square a winter since 1950
// at one height, a row a decade: the 10 winters with the fewest days with snow on the ground turn
// orange one by one, and the headline counts how many of them came after 2000. From ERA5-Land, a
// reanalysis (a weather model run over the past with the observations of the time), through
// Open-Meteo's archive.
//   --view V         squares (default), or bars: how many more or fewer days a winter than the
//                    1961–1990 average, a bar a decade, then the last 10 winters at three heights
//   --height M       the height of the squares or bars, the nearest of the three cells (2000, 1600, 1000), default 1600
//   --threshold CM   snow on the ground from this depth, default 5
// ERA5-Land's cells are about 9 km across, so a cell's snow is that of its average height: the
// three cells in CELLS are picked by their average height (Open-Meteo's `elevation=nan`), not by a
// village. Its depths in the Alps are known to run high, so the reel shows only how a
// cell's winters compare with each other, never a number of days. The archive is read once and kept in
// the post's folder as era5.json (about 6,000 of Open-Meteo's daily 10,000 calls); render again
// with the same --out to reuse it.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { QUICK, SITE, TERRAIN, arg, brand, capture, frame, mapPage } from '../core.mjs';

export const usage = 'history [--view squares|bars] [--height 2000|1600|1000] [--threshold CM]';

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
const ORANGE = '#f0913a';
const PALE = '#dcebf7';
// The squares view: so many of the poorest winters are marked, and counted after this year.
const POOREST = 10;
const AFTER = 2000;

export async function run({ outDir }) {
  const VIEW = arg('view', 'squares');
  if (!['squares', 'bars'].includes(VIEW)) throw new Error(`--view ${VIEW}: squares or bars`);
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
  // The height of the squares or bars (--height): the cell nearest it; the bars' end compares all three.
  const want = Number(arg('height', 1600));
  const main = rows.reduce((a, b) => (Math.abs(b.height - want) < Math.abs(a.height - want) ? b : a));
  // A bar a decade: the mean change of its winters; the last decade is the winters so far.
  const decades = [];
  for (const x of main.winters) {
    const d = Math.floor(x.w / 10) * 10;
    if (!decades.length || decades.at(-1).d !== d) decades.push({ d, diffs: [] });
    decades.at(-1).diffs.push(x.diff);
  }
  for (const dec of decades) {
    dec.mean = dec.diffs.reduce((s, v) => s + v, 0) / dec.diffs.length;
    const lastW = dec.d + dec.diffs.length - 1;
    dec.label = dec.diffs.length === 10 ? `${dec.d}s` : `${dec.d}–${String(lastW).slice(2)}`;
  }
  // The winters with the fewest snow days, in time order, and how many started after 2000.
  const poorest = [...main.winters].sort((a, b) => a.days - b.days || a.w - b.w).slice(0, POOREST).sort((a, b) => a.w - b.w);
  const recentPoor = poorest.filter((x) => x.w > AFTER).length;
  const signed = (v) => (Math.round(v) === 0 ? '±0' : `${v > 0 ? '+' : '−'}${Math.abs(Math.round(v))}`);
  const fewer = (v) => `${Math.abs(Math.round(v))} ${v < 0 ? 'fewer' : 'more'} days`;

  const island = await capture({ hash: `#map=8/46.6/11.45/0/30&layers=snow,${TERRAIN},island`, size: [1080, 1920], camera: [7.75, 46.62, 11.45, 0, 38], labels: 'none' });
  const tmp = path.join(outDir, '.reel');
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  await writeFile(path.join(tmp, 'map.jpg'), Buffer.from(island.split(',')[1], 'base64'));

  // The chart: bars up (more snow days, blue) and down (fewer, brown) from the 1961–1990 line,
  // each with its number; `grow` is how far each bar has grown (0–1).
  const CH = 520;
  const maxUp = Math.max(4, ...decades.map((x) => x.mean));
  const maxDown = Math.max(4, ...decades.map((x) => -x.mean));
  const px = (CH - 170) / (maxUp + maxDown);
  const zero = 60 + maxUp * px;
  const chart = (grow) => `<div style="position:relative;height:${CH}px">
      <div class="abs" style="left:0;right:0;top:${zero}px;border-top:3px solid rgba(255,255,255,.85)"></div>
      <div class="abs dim" style="right:0;top:${zero - 34}px;font-size:22px">${NORMAL[0]}–${NORMAL[1]}</div>
      <div class="abs" style="left:0;right:0;top:0;bottom:0;display:flex;gap:18px;padding-right:0">${decades.map((x, k) => {
        const g = grow[k];
        const h = Math.abs(x.mean) * px * g;
        const up = x.mean >= 0;
        return `<div style="flex:1;position:relative">
          <div class="abs" style="left:0;right:0;${up ? `top:${zero - h}px` : `top:${zero}px`};height:${h}px;background:${up ? BLUE : BROWN};border-radius:${up ? '8px 8px 0 0' : '0 0 8px 8px'}"></div>
          <div class="abs" style="left:-10px;right:-10px;text-align:center;font-weight:700;font-size:34px;color:#fff;opacity:${g >= 1 ? 1 : 0};top:${up ? zero - h - 46 : zero + h + 6}px">${signed(x.mean)}</div>
          <div class="abs dim" style="left:-10px;right:-10px;text-align:center;font-size:24px;top:${CH - 30}px">${x.label}</div></div>`;
      }).join('')}</div></div>`;
  const histCredit = `ERA5-Land reanalysis (Copernicus Climate Change Service, ECMWF) through Open-Meteo, a weather model's reconstruction of the past on 9 km cells, by their average height. Days with ${Math.round(TH * 100)} cm of snow or more, November to April. © OpenStreetMap contributors, © Mapterhorn`;
  const top = (title, sub) => `
    <div class="abs sky" style="height:520px"></div>
    <div class="abs" style="left:80px;right:80px;top:250px">
      <div class="title" style="font-size:84px">${title}</div>
      <div class="sub" style="font-size:36px;margin-top:16px">${sub}</div>
    </div>`;
  const panel = (inner, height = 1200) => `<div class="abs" style="left:0;right:0;bottom:0;height:${height}px;background:linear-gradient(rgba(12,22,34,0),rgba(12,22,34,.92) 14%,rgba(12,22,34,.96))"></div>
    <div class="abs" style="left:80px;right:80px;bottom:330px;color:#fff">${inner}
      <div class="dim" style="font-size:17px;margin-top:30px">${histCredit}</div></div>`;
  const chartBody = (grow) => panel(`<div style="font-size:40px;font-weight:600;line-height:1.2">Days with snow on the ground a winter</div>
      <div class="dim" style="font-size:30px;margin:8px 0 34px">${main.label.toLowerCase().replace('about', 'At about')}, against ${NORMAL[0]}–${NORMAL[1]}</div>${chart(grow)}`);
  const big = (r) => `<div style="display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid rgba(255,255,255,.25);padding:16px 0 6px">
      <span style="font-size:36px;font-weight:500">${r.label}</span><b style="font-size:64px">${fewer(r.recent)}</b></div>`;
  const endBody = panel(`<div style="font-size:40px;font-weight:600;line-height:1.2">The last 10 winters, against ${NORMAL[0]}–${NORMAL[1]}</div>
      <div class="dim" style="font-size:30px;margin:8px 0 26px">Days with snow on the ground a winter</div>
      ${rows.map(big).join('')}
      <div style="margin-top:44px">${brand(1.1)}</div>`);

  // The squares: `shown` winters filled in so far, `lit` of the poorest in orange with the year they
  // started; the address comes with `end`, in space kept for it from the start.
  const squares = (shown, lit, end) => {
    const orange = new Set(poorest.slice(0, lit).map((x) => x.w));
    const square = (w) => {
      const k = years.indexOf(w);
      if (k < 0) return '<div style="flex:1"></div>';
      const bg = orange.has(w) ? ORANGE : k < shown ? PALE : 'rgba(255,255,255,.1)';
      return `<div style="flex:1;border-radius:10px;background:${bg};color:#16202a;font-size:27px;font-weight:700;line-height:62px;text-align:center">${orange.has(w) ? w : ''}</div>`;
    };
    return panel(`${decades.map(({ d }) => `<div style="display:flex;gap:10px;height:62px;margin-bottom:10px">
        <div class="dim" style="width:100px;font-size:30px;line-height:62px">${d}s</div>${Array.from({ length: 10 }, (_, k) => square(d + k)).join('')}</div>`).join('')}
      <div style="font-size:27px;line-height:1.3;margin-top:20px">One square a winter. <b style="color:${ORANGE}">Orange</b>: the ${POOREST} with the fewest days with snow on the ground, with the year the winter started</div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:28px;opacity:${end ? 1 : 0}">${brand(1.1)}<b style="font-size:40px">How is this winter going?</b></div>`, 1330);
  };

  const FPS = QUICK ? 5 : 30;
  const ease = (x) => 1 - (1 - x) ** 3;
  const barsReel = () => {
    // The bars one after the other, a hold, then the three heights.
    const [HOLD0, PER, HOLD1, ENDS] = [1.0, 0.75, 1.8, 3.4];
    const RUN = PER * decades.length;
    const head = top('Snow days since 1950', 'South Tyrol, decade by decade');
    return {
      total: HOLD0 + RUN + HOLD1 + ENDS,
      sheet: [HOLD0 + RUN * 0.4, HOLD0 + RUN + 0.5],
      at: (t) => {
        if (t >= HOLD0 + RUN + HOLD1) return ['end', () => head + endBody];
        const grow = decades.map((_, k) => { const x = (t - HOLD0 - k * PER) / (PER * 0.7); return x <= 0 ? 0 : x >= 1 ? 1 : Number(ease(x).toFixed(2)); });
        return [grow.join(','), () => head + chartBody(grow)];
      },
    };
  };
  const squaresReel = () => {
    // The winters fill in, the poorest turn orange one by one, a hold, then the address.
    const [HOLD0, FILL, HOLD1, PER, HOLD2, ENDS] = [0.6, 2.4, 0.5, 0.45, 0.8, 3.2];
    const LIGHT = HOLD0 + FILL + HOLD1;
    const END = LIGHT + PER * POOREST + HOLD2;
    const head = top(`${recentPoor} of the ${POOREST} winters with the fewest snow days came after ${AFTER}`,
      `South Tyrol, ${main.label.toLowerCase().replace('about', 'at about')}, since ${FIRST}`);
    const upTo = (x, n) => Math.max(0, Math.min(n, Math.floor(x)));
    return {
      total: END + ENDS,
      sheet: [HOLD0 + FILL * 0.6, LIGHT + PER * POOREST * 0.6],
      at: (t) => {
        const look = [upTo(((t - HOLD0) / FILL) * years.length + 1e-6, years.length), upTo((t - LIGHT) / PER + 1 + 1e-6, POOREST), t >= END];
        return [look.join(','), () => head + squares(...look)];
      },
    };
  };
  const show = VIEW === 'bars' ? barsReel() : squaresReel();
  const total = Number(show.total.toFixed(1));
  const count = Math.round(total * FPS);
  const made = new Map();
  for (let i = 0; i < count; i++) {
    const [look, html] = show.at(i / FPS);
    if (!made.has(look)) {
      const file = path.join(tmp, `look-${made.size}.png`);
      await frame(file, [1080, 1920], html(), { transparent: true });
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
  const pick = [...show.sheet, total - 0.3].map((s) => Math.round(s * 30));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', reel, '-vf', `select='${pick.map((x) => `eq(n\\,${x})`).join('+')}',scale=300:-1,tile=${pick.length}x1`, '-frames:v', '1', '-vsync', 'vfr', path.join(outDir, 'reel-sheet.jpg')]);
  await rm(tmp, { recursive: true, force: true });

  if (VIEW === 'squares') console.log(`${recentPoor} of the ${POOREST} poorest winters started after ${AFTER}, ${main.label.toLowerCase()}: ${poorest.map((x) => `${x.w} (${x.days})`).join(', ')}`);
  await writeFile(path.join(outDir, 'data.json'), `${JSON.stringify({
    site: SITE, source: 'ERA5-Land via archive-api.open-meteo.com, daily snow_depth_max, elevation=nan (cell average height)',
    thresholdCm: Math.round(TH * 100), normal: NORMAL, winters: 'November to April',
    cells: rows.map((r) => ({ label: r.label, heightM: r.height, lat: r.lat, lon: r.lon, normalDays: Math.round(r.base), last10VsNormalDays: Math.round(r.recent), lastWinter: r.last,
      winters: r.winters.map((x) => ({ winter: x.w, days: x.days, diff: Math.round(x.diff) })) })),
    view: VIEW,
    squares: { cell: main.label, after: AFTER, startedAfter: recentPoor, poorest: poorest.map((x) => ({ winter: x.w, days: x.days })) },
    chart: { cell: main.label, decades: decades.map((x) => ({ decade: x.label, winters: x.diffs.length, meanDiffDays: Math.round(x.mean) })) },
    seconds: total,
  }, null, 1)}\n`);
}
