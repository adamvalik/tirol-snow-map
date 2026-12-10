// fromspace: The third part of a storm, and the From space kind: the snow the satellite saw on
// one day and on a later one, the later wiped in over the earlier from the right. A reel (9:16
// MP4) and a cover (4:5) with the two side by side. From history.json and each day's snow.
//   --before YYYY-MM-DD   a day of the timeline; default the one with the least snow before --after
//   --after YYYY-MM-DD    a day of the timeline; default the newest
//   --view NAME           island (default), ridge (the main ridge from Schnals to the Ötztal
//                         Alps), dolomites; see VIEWS
//   --title TEXT          the headline, default "Before and after, from space"
// The days are switched with the app's own timeline, as in the timeline reel. A day shows the
// snow of its satellite day (coverDate), which is what the reel says. Render --quick first.

import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ISLAND_45, QUICK, SITE, TERRAIN, arg, brand, credit, data, fly, frame, img, mapPage } from '../core.mjs';
import { loadCells } from '../cells.mjs';

export const usage = 'fromspace [--before YYYY-MM-DD] [--after YYYY-MM-DD] [--view island|ridge|dolomites] [--title TEXT]';
export const variant = () => (arg('view', 'island') === 'island' ? '' : `-${arg('view')}`);

// A view: the layers, the labels and a camera each for the reel (1080 × 1920) and the cover
// (1080 × 1350), zoom as in the other posts.
const VIEWS = {
  // The island closer than in the other posts, so the change fills the frame.
  island: { name: 'South Tyrol', layers: `snow,${TERRAIN},island`, labels: 'none', reel: [8.2, 46.64, 11.42, 0, 48], cover: ISLAND_45 },
  ridge: { name: 'The main ridge, Schnals to the Ötztal Alps', layers: `snow,${TERRAIN},labels,basemap`, labels: 'orient', reel: [10.5, 46.74, 10.9, 10, 58], cover: [10.4, 46.74, 10.9, 10, 58] },
  dolomites: { name: 'The Dolomites', layers: `snow,${TERRAIN},labels,basemap`, labels: 'orient', reel: [10.6, 46.53, 11.8, 160, 58], cover: [10.5, 46.53, 11.8, 160, 58] },
};

const short = (ymd) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
const km2 = (v) => `${Math.round(v / 10) * 10 >= 1000 ? (Math.round(v / 10) * 10).toLocaleString('en-GB') : Math.round(v)} km²`;

export async function run({ outDir }) {
  const view = VIEWS[arg('view', 'island')];
  if (!view) throw new Error(`--view: one of ${Object.keys(VIEWS).join(', ')}`);
  const hist = await data('history.json');
  const days = hist.days.filter((d) => !d.backfilled && d.coverDate).sort((a, b) => a.date.localeCompare(b.date));
  const find = (date) => { const d = days.find((x) => x.date === date); if (!d) throw new Error(`No day ${date} with snow from space in the timeline`); return d; };
  const after = arg('after') ? find(arg('after')) : days.at(-1);

  // How much of the map the satellite saw white: the cover of each cell (0–100 %) times its area.
  const area = new Map();
  const white = async (d) => {
    if (!area.has(d.date)) {
      const c = await loadCells(d.snow);
      let sum = 0;
      for (let i = 0; i < c.n; i++) if (c.cover[i] <= 100) sum += (c.cover[i] / 100) * c.cellKm2;
      area.set(d.date, sum);
    }
    return area.get(d.date);
  };
  let before;
  if (arg('before')) before = find(arg('before'));
  else {
    // One day per satellite day (the last that showed it), before the after's satellite day.
    const per = new Map();
    for (const d of days) if (d.coverDate < after.coverDate) per.set(d.coverDate, d);
    if (!per.size) throw new Error('No earlier satellite day in the timeline');
    for (const d of per.values()) await white(d);
    before = [...per.values()].reduce((a, b) => (area.get(b.date) < area.get(a.date) ? b : a));
  }
  if (before.coverDate >= after.coverDate) throw new Error(`--before (${before.coverDate}) must be seen before --after (${after.coverDate})`);
  const [aBefore, aAfter] = [await white(before), await white(after)];
  console.log(`before ${before.date} (seen ${before.coverDate}) ${Math.round(aBefore)} km², after ${after.date} (seen ${after.coverDate}) ${Math.round(aAfter)} km²`);

  // Taps the day in the app's timeline and waits until its snow is on the map.
  const showDay = (date) => mapPage.evaluate(async (date) => {
    const b = document.querySelector(`#days .day:not(.fc)[data-date="${date}"]`);
    if (!b) throw new Error(`No day ${date} in the timeline`);
    b.click();
    const t0 = Date.now();
    while (document.getElementById('day-note').textContent === 'Loading…' && Date.now() - t0 < 30_000) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 600));
  }, date);
  const shotOf = async (d, size, camera) => (await fly({
    hash: `#map=8/46.6/11.45/0/30&layers=${view.layers}&day=${d.date}`, size, cameras: [camera], labels: view.labels, textScale: size[1] === 1920 ? 1.5 : 1.2,
    setup: () => showDay(d.date),
  }))[0];
  const tmp = path.join(outDir, '.reel');
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  const save = (uri, file) => writeFile(file, Buffer.from(uri.split(',')[1], 'base64'));
  const [b916, a916] = [await shotOf(before, [1080, 1920], view.reel), await shotOf(after, [1080, 1920], view.reel)];
  await save(b916, path.join(tmp, 'before.jpg'));
  await save(a916, path.join(tmp, 'after.jpg'));

  const title = arg('title', 'Before and after, from space');
  const sub = `${view.name}, ${short(before.coverDate)} and ${short(after.coverDate)}`;
  const spCredit = credit(', snow Copernicus Sentinel-2, snow detection by Cima Map');
  const change = aAfter - aBefore;
  const chip = (text, side, on) => `<div class="abs" style="${side}:60px;top:600px;opacity:${on ? 1 : 0}"><span class="chip" style="font-size:34px;padding:10px 24px;gap:10px">${text}</span></div>`;
  const numbers = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:30px">
      <div><div class="cap" style="font-size:24px">Seen white, ${short(before.coverDate)}</div><b style="font-size:64px;color:#fff">${km2(aBefore)}</b></div>
      <div><div class="cap" style="font-size:24px">Seen white, ${short(after.coverDate)}</div><b style="font-size:64px;color:#fff">${km2(aAfter)}</b></div></div>
    <div class="dim" style="font-size:30px;margin-top:20px">${change >= 0 ? `${km2(change)} more` : `${km2(-change)} less`} in ${Math.round((Date.parse(after.coverDate) - Date.parse(before.coverDate)) / 864e5)} days, across the whole map</div>`;
  const END = `<div class="title white" style="font-size:64px;margin-bottom:16px">Every clear day,<br>from space</div>
    <div class="dim" style="font-size:32px;margin-bottom:34px">Slide back through the days on the map.</div>${brand(1.25)}`;

  // Timing: the before alone, the wipe, the after alone, the end.
  const FPS = QUICK ? 5 : 30;
  const [HOLD0, WIPE, HOLD1, ENDS] = [1.6, 3.2, 1.8, 2.6];
  const total = Number((HOLD0 + WIPE + HOLD1 + ENDS).toFixed(1));
  const count = Math.round(total * FPS);
  // The wipe's share at time t, eased.
  const p = (t) => { const x = Math.min(1, Math.max(0, (t - HOLD0) / WIPE)); return x * x * (3 - 2 * x); };
  const made = new Map();
  for (let i = 0; i < count; i++) {
    const t = i / FPS;
    const w = p(t);
    const end = t >= HOLD0 + WIPE + HOLD1;
    const alpha = end ? Math.min(1, (t - (HOLD0 + WIPE + HOLD1)) / 0.4) : 0;
    // The chips show while their side covers most of the frame, the end fades in.
    const look = `${w < 0.85}-${w > 0.15}-${alpha.toFixed(2)}`;
    if (!made.has(look)) {
      const file = path.join(tmp, `look-${made.size}.png`);
      await frame(file, [1080, 1920], `
        <div class="abs sky" style="height:560px"></div>
        <div class="abs" style="left:80px;right:80px;top:250px">
          <div class="title" style="font-size:70px">${title}</div>
          <div class="sub" style="font-size:34px;margin-top:16px">${sub}</div>
        </div>
        ${chip(`Before, ${short(before.coverDate)}`, 'left', w < 0.85 && !end)}
        ${chip(`After, ${short(after.coverDate)}`, 'right', w > 0.15 && !end)}
        <div class="abs scrim" style="height:820px;background:linear-gradient(rgba(12,22,34,0),rgba(12,22,34,.8) 30%,rgba(12,22,34,.94))"></div>
        <div class="abs" style="left:80px;right:80px;bottom:430px">${alpha > 0 ? `<div style="opacity:${alpha}">${END}</div>` : numbers}</div>
        <div class="abs dim" style="left:80px;right:180px;bottom:350px;font-size:17px">${spCredit}</div>`, { transparent: true });
      made.set(look, file);
    }
    await copyFile(made.get(look), path.join(tmp, `ov-${String(i).padStart(4, '0')}.png`));
  }
  // The after comes in from the right behind a white edge.
  const P = `clip((T-${HOLD0})/${WIPE}\\,0\\,1)`;
  const E = `(${P}*${P}*(3-2*${P}))`;
  const edge = `clip((t-${HOLD0})/${WIPE},0,1)`;
  const reel = path.join(outDir, 'reel-9x16.mp4');
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-loop', '1', '-framerate', '30', '-t', String(total), '-i', path.join(tmp, 'before.jpg'),
    '-loop', '1', '-framerate', '30', '-t', String(total), '-i', path.join(tmp, 'after.jpg'),
    '-framerate', String(FPS), '-i', path.join(tmp, 'ov-%04d.png'),
    '-f', 'lavfi', '-t', String(total), '-i', 'color=c=white:s=6x1920:r=30',
    '-filter_complex', [
      `[0:v]format=gbrp[b];[1:v]format=gbrp[a]`,
      `[b][a]blend=all_expr='if(gt(X\\,W*(1-${E}))\\,B\\,A)'[m]`,
      `[m][3:v]overlay=x='W*(1-(${edge})*(${edge})*(3-2*(${edge})))-3':y=0:enable='between(t,${HOLD0},${HOLD0 + WIPE})'[w]`,
      `[2:v]fps=30[o];[w][o]overlay=0:0:shortest=1,format=yuv420p[v]`,
    ].join(';'),
    '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-movflags', '+faststart', '-r', '30',
    reel,
  ]);
  console.log(`made ${path.relative(process.cwd(), reel)} (${total.toFixed(1)} s)`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-sseof', '-0.5', '-i', reel, '-frames:v', '1', '-q:v', '3', path.join(outDir, 'reel-end.jpg')]);
  const pick = [0.8, HOLD0 + WIPE * 0.5, HOLD0 + WIPE + 0.9, total - 0.3].map((s) => Math.round(s * 30));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', reel, '-vf', `select='${pick.map((x) => `eq(n\\,${x})`).join('+')}',scale=300:-1,tile=${pick.length}x1`, '-frames:v', '1', '-vsync', 'vfr', path.join(outDir, 'reel-sheet.jpg')]);
  await rm(tmp, { recursive: true, force: true });

  // The cover: the two side by side, the before on the left.
  const [b45, a45] = [await shotOf(before, [1080, 1350], view.cover), await shotOf(after, [1080, 1350], view.cover)];
  await frame(path.join(outDir, 'cover-4x5.jpg'), [1080, 1350], `${img(b45)}
    <img class="map" src="${a45}" style="clip-path:inset(0 0 0 50%)">
    <div class="abs" style="left:537px;top:330px;bottom:260px;width:6px;background:#fff"></div>
    <div class="abs sky" style="height:330px"></div>
    <div class="abs" style="left:80px;right:80px;top:70px">
      <div class="title" style="font-size:72px">${title}</div>
      <div class="sub" style="font-size:31px;margin-top:16px">${sub}</div>
    </div>
    <div class="abs" style="left:80px;top:360px"><span class="chip" style="font-size:28px;padding:8px 20px">${short(before.coverDate)}</span></div>
    <div class="abs" style="right:80px;top:360px"><span class="chip" style="font-size:28px;padding:8px 20px">${short(after.coverDate)}</span></div>
    <div class="abs scrim" style="height:260px"></div>
    <div class="abs" style="left:80px;right:80px;bottom:52px">${brand()}<div class="dim" style="font-size:16px;margin-top:18px">${spCredit}</div></div>`);

  await writeFile(path.join(outDir, 'data.json'), `${JSON.stringify({
    site: SITE, view: arg('view', 'island'), historyGeneratedAt: hist.generatedAt,
    rule: 'seen white: the snow cover of each 250 m cell of the whole map (0–100 %) times its area, from each day\'s last clear view',
    before: { day: before.date, seenOn: before.coverDate, whiteKm2: Math.round(aBefore), snowLineM: before.snowLineM },
    after: { day: after.date, seenOn: after.coverDate, whiteKm2: Math.round(aAfter), snowLineM: after.snowLineM },
    seconds: total,
  }, null, 1)}\n`);
}
