// timeline: The Map trick of the timeline, and the comparison of the snow now and two weeks ago:
// a slow turn over South Tyrol on the depth estimate while the days run from the first day of the
// timeline to today, with the date, the typical snow at 2,000 m and a bar for each day. A reel
// (9:16 MP4). From history.json and each day's stations.
//   --height M      the height of the number, default 2000
//   --per S         seconds per day, default 0.6; the first day holds 0.6 s longer
// The days are switched with the app's own timeline, as a person would tap them. Render --quick
// first.

import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { QUICK, SITE, TERRAIN, arg, brand, credit, data, fly, frame, legend, mapPage } from '../core.mjs';

export const usage = 'timeline [--height M] [--per S]';

const short = (ymd) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
const dm = (ymd) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });

export async function run({ outDir }) {
  const H = Number(arg('height', 2000));
  const hist = await data('history.json');
  const days = [...hist.days].sort((a, b) => a.date.localeCompare(b.date));
  if (days.length < 7) throw new Error('Fewer than 7 days in the timeline');

  // The typical snow at H: the median of the stations within 250 m of it, in and around South
  // Tyrol (as in the weekend reel), from each day's own stations.
  const [w, s, e, n] = [10.3, 46.2, 12.6, 47.15];
  const median = (xs) => { const v = [...xs].sort((a, b) => a - b); return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2; };
  for (const d of days) {
    const st = await data(d.stations);
    const at = st.stations.filter((x) => x.lon >= w && x.lon <= e && x.lat >= s && x.lat <= n && x.snowDepthCm !== null && Math.abs(x.elevation - H) <= 250).map((x) => x.snowDepthCm);
    d.n = at.length;
    d.cm = at.length >= 4 ? Math.round(median(at)) : null;
  }
  if (days.some((d) => d.cm === null)) throw new Error(`Too few stations near ${H} m on some day`);
  const first = days[0];
  const last = days.at(-1);
  const top = days.reduce((a, b) => (b.cm > a.cm ? b : a));

  const FPS = QUICK ? 3 : 30;
  const PER = Number(arg('per', 0.6));
  const HOLD = 2.6;
  // Frames per day; the first day longer so the start is read, the last one with the end on it.
  const span = days.map((_, k) => Math.round(FPS * (PER + (k === 0 ? 0.6 : 0))));
  const moveN = span.reduce((a, b) => a + b, 0);
  const count = moveN + Math.round(FPS * HOLD);
  const dayOf = Array.from({ length: count }, (_, i) => { let k = 0, acc = span[0]; while (i >= acc && k < days.length - 1) acc += span[++k]; return k; });

  // The weekend reel's turn: from Ulten over Meran towards the Sarntal Alps, at a fixed zoom and
  // tilt, so the depth fills the frame and the edge of the data stays out of sight.
  const ease = (t) => t - (Math.sin(2 * Math.PI * t) / (2 * Math.PI)) * 0.35;
  const lerp = (a, b, t) => a + (b - a) * t;
  const [c0, c1] = [[9.7, 46.53, 10.98, 4, 60], [9.7, 46.6, 11.28, 34, 60]];
  const cameras = Array.from({ length: count }, (_, i) => c0.map((v, j) => lerp(v, c1[j], ease(i / (count - 1)))));

  // Taps the day in the app's timeline and waits until its snow is on the map.
  const showDay = (date) => mapPage.evaluate(async (date) => {
    const b = document.querySelector(`#days .day:not(.fc)[data-date="${date}"]`);
    if (!b) throw new Error(`No day ${date} in the timeline`);
    b.click();
    const t0 = Date.now();
    while (document.getElementById('day-note').textContent === 'Loading…' && Date.now() - t0 < 30_000) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 400));
  }, date);
  let shown = null;
  const t0 = Date.now();
  const shots = await fly({
    hash: `#map=8/46.6/11.45/0/30&layers=depth,${TERRAIN},labels&day=${first.date}`, size: [1080, 1920], cameras, labels: 'orient', textScale: 1.6,
    before: async (i) => { const d = days[dayOf[i]].date; if (d !== shown) { await showDay(d); shown = d; } },
  });
  console.log(`flight of ${count} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);

  const tlCredit = credit(', snow depth estimate of Cima Map from the stations of avalanche.report and the Province of Bolzano and Copernicus Sentinel-2');
  const max = Math.max(...days.map((d) => d.cm));
  // A bar a day: the days gone by full, the current one white, the rest a faint outline.
  const bars = (k) => `<div style="display:flex;align-items:flex-end;gap:8px;height:150px;margin-top:26px">${days.map((d, j) => `<div style="flex:1;height:${Math.max(4, Math.round((d.cm / max) * 150))}px;border-radius:5px 5px 2px 2px;${j < k ? 'background:rgba(111,177,234,.75)' : j === k ? 'background:#fff' : 'border:2px solid rgba(255,255,255,.22)'}"></div>`).join('')}</div>
    <div style="display:flex;justify-content:space-between;font-size:22px;margin-top:10px" class="dim"><span>${dm(first.date)}</span><span>${dm(last.date)}</span></div>`;
  const body = (k) => `<div class="cap" style="font-size:26px;margin-bottom:10px">Snow at ${H.toLocaleString('en')} m, typical</div>
    <div style="display:flex;justify-content:space-between;align-items:baseline">
      <div class="big" style="font-size:96px">${short(days[k].date)}</div>
      <b style="font-size:96px;color:#fff">${days[k].cm} cm</b></div>${bars(k)}`;
  const END = `<div class="title white" style="font-size:64px;margin-bottom:16px">Two weeks back,<br>three days ahead</div>
    <div class="dim" style="font-size:32px;margin-bottom:34px">Slide through the days on the map.</div>${brand(1.25)}`;

  const tmp = path.join(outDir, '.reel');
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  const FADE = Math.max(1, Math.round(FPS * 0.3));
  const made = new Map();
  for (let i = 0; i < count; i++) {
    const k = dayOf[i];
    const end = i >= moveN;
    const alpha = end ? Math.min(1, (i - moveN + 1) / FADE) : 1;
    const look = `${k}-${end}-${alpha.toFixed(2)}`;
    if (!made.has(look)) {
      const file = path.join(tmp, `look-${look}.png`);
      await frame(file, [1080, 1920], `
        <div class="abs sky" style="height:560px"></div>
        <div class="abs" style="left:80px;right:80px;top:250px">
          <div class="title" style="font-size:80px">Two weeks of snow</div>
          <div class="sub" style="font-size:34px;margin-top:16px">South Tyrol, ${dm(first.date)} to ${dm(last.date)}</div>
        </div>
        <style>.on-sky .legend{color:#3a4550}</style>
        <div class="abs on-sky" style="left:80px;top:420px;width:340px">${legend('Snow depth, cm', 0.9)}</div>
        <div class="abs scrim" style="height:1000px;background:linear-gradient(rgba(12,22,34,0),rgba(12,22,34,.82) 26%,rgba(12,22,34,.94))"></div>
        <div class="abs" style="left:80px;right:80px;bottom:430px">${end ? `<div style="opacity:${alpha}">${END}</div>` : body(k)}</div>
        <div class="abs dim" style="left:80px;right:180px;bottom:350px;font-size:17px">${tlCredit}</div>`, { transparent: true });
      made.set(look, file);
    }
    const name = String(i).padStart(4, '0');
    await writeFile(path.join(tmp, `map-${name}.jpg`), Buffer.from(shots[i].split(',')[1], 'base64'));
    await copyFile(made.get(look), path.join(tmp, `ov-${name}.png`));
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
  const seconds = count / FPS;
  console.log(`made ${path.relative(process.cwd(), reel)} (${seconds.toFixed(1)} s)`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-sseof', '-0.5', '-i', reel, '-frames:v', '1', '-q:v', '3', path.join(outDir, 'reel-end.jpg')]);
  // The first day, the deepest, the last, and the end.
  const at = (k) => Math.round((30 / FPS) * (span.slice(0, k).reduce((a, b) => a + b, 0) + span[k] / 2));
  const top_k = days.indexOf(top);
  // Without repeats: the deepest day can be the first, and a repeated frame leaves a black tile.
  const pick = [...new Set([at(0), at(top_k), at(Math.floor(days.length * 0.6)), at(days.length - 1), Math.round(30 * seconds) - 10])].sort((a, b) => a - b);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', reel, '-vf', `select='${pick.map((x) => `eq(n\\,${x})`).join('+')}',scale=300:-1,tile=${pick.length}x1`, '-frames:v', '1', '-vsync', 'vfr', path.join(outDir, 'reel-sheet.jpg')]);
  await rm(tmp, { recursive: true, force: true });
  await writeFile(path.join(outDir, 'data.json'), `${JSON.stringify({
    site: SITE, heightM: H, historyGeneratedAt: hist.generatedAt,
    days: days.map((d) => ({ date: d.date, cm: d.cm, stations: d.n, coverDate: d.coverDate })),
    deepest: { date: top.date, cm: top.cm }, seconds: Number(seconds.toFixed(1)),
  }, null, 1)}\n`);
}
