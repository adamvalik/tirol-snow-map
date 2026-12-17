// storm: The forecast snowfall building up over South Tyrol: a reel (9:16 MP4), a cover still
// (4:5) and a story (9:16). Times come from the site's forecast.json.
//
// The headline says where the snow falls and a typical amount there (scripts/social/typical.mjs),
// never the most anywhere: that goes in data.json for the caption, with its place and height. The
// amounts behind the map's colours are computed again from Open-Meteo the way the pipeline does
// (scripts/social/forecast-cells.ts), from the site's forecast start.
//
//   --above 2000      typical amount above this height (m)
//   --where "On the main ridge"   say the area in your own words instead of the region names
//   --no-towns        without the town names on the map

import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tsImport } from 'tsx/esm/api';
import { ISLAND_45, ISLAND_STORY, QUICK, SITE, TERRAIN, arg, brand, capture, credit, data, dayOnly, dayTime, frame, img, legend, mapPage } from '../core.mjs';
import { quantile, regionAt, roundCm, whereAndTypical } from '../typical.mjs';

export const usage = 'storm [--above 2000] [--where "On the main ridge"] [--no-towns]';

// The towns people know, so a viewer who does not know the terrain can tell where the snow falls.
// The map's own town labels pick by population and tile, which left Leifers and Belluno at this
// zoom, so the names are drawn as a layer of their own, bold enough to read over the snow.
// Bruneck sits near the right edge of the reel, so its name goes to the left of its dot, and
// Brixen's too, so the two do not run into each other.
const TOWNS = [
  ['Bozen', 11.354, 46.498], ['Meran', 11.161, 46.671], ['Brixen', 11.657, 46.716, 'right'],
  ['Bruneck', 11.936, 46.796, 'right'], ['Sterzing', 11.432, 46.893],
];

/** Adds the town names to the open map; `size` is the text size in CSS pixels. */
const addTowns = (size) => mapPage.evaluate(async ([towns, size]) => {
  const map = window.__snowmap.map;
  map.addSource('social-towns', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: towns.map(([name, lon, lat, anchor = 'left']) => ({ type: 'Feature', properties: { name, anchor }, geometry: { type: 'Point', coordinates: [lon, lat] } })) },
  });
  map.addLayer({ id: 'social-towns-dot', type: 'circle', source: 'social-towns', paint: { 'circle-radius': size / 5, 'circle-color': '#fff', 'circle-stroke-color': '#0c1622', 'circle-stroke-width': size / 12 } });
  map.addLayer({
    id: 'social-towns', type: 'symbol', source: 'social-towns',
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Medium'], 'text-size': size, 'text-anchor': ['get', 'anchor'], 'text-offset': ['match', ['get', 'anchor'], 'right', ['literal', [-0.5, 0]], ['literal', [0.5, 0]]], 'text-allow-overlap': true, 'text-pitch-alignment': 'viewport' },
    paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(12,22,34,.85)', 'text-halo-width': size / 8 },
  });
  await new Promise((r) => (map.loaded() ? r() : map.once('idle', r)));
}, [TOWNS, size]);

/** Where the snow falls in South Tyrol and how much is typical there, per frame of the reel. */
async function typicalSnow(fc, last, above) {
  const { forecastCells } = await tsImport('../forecast-cells.ts', import.meta.url);
  const cells = await forecastCells({ start: fc.start, stepHours: fc.stepHours, maxHours: (fc.frames.length) * fc.stepHours });
  const end = cells.frames.find((f) => f.time === fc.frames[last].time) ?? cells.frames.at(-1);
  const regions = JSON.parse(await readFile(new URL('../../../web/src/data/regions.json', import.meta.url), 'utf8')).regions
    .filter((r) => r.service === 'IT-32-BZ');
  // Every second cell (500 m) is plenty for a median and keeps the region lookups quick.
  const groups = new Map();
  const cellsOf = new Map();
  let most = { cm: 0, cell: -1, region: null };
  const { width, height } = cells.grid;
  for (let row = 0; row < height; row += 2) {
    for (let col = 0; col < width; col += 2) {
      const c = row * width + col;
      const cm = end.snowCm[c];
      if (cm < 1) continue;
      const { lon, lat } = cells.center(c);
      const r = regionAt(regions, lon, lat);
      if (!r) continue;
      if (cm > most.cm) most = { cm, cell: c, region: r };
      if (cells.elevation[c] < above) continue;
      if (!groups.has(r)) { groups.set(r, []); cellsOf.set(r, []); }
      groups.get(r).push(cm);
      cellsOf.get(r).push(c);
    }
  }
  const t = whereAndTypical(groups, { minCount: 20 });
  if (!t) throw new Error(`No snow above ${above} m in South Tyrol in the forecast`);
  const picked = t.regions.flatMap((r) => cellsOf.get(r));
  // The counter in the reel: the median over the same cells at each frame of the site's forecast.
  const byTime = new Map(cells.frames.map((f) => [f.time, f]));
  const medianAt = (time) => {
    const f = byTime.get(time);
    return f ? roundCm(quantile(picked.map((c) => f.snowCm[c]).sort((a, b) => a - b), 0.5)) : null;
  };
  const at = cells.center(most.cell);
  return {
    ...t, above, medianAt,
    most: { cm: Math.round(most.cm), region: most.region?.name, local: most.region?.local, elevation: Math.round(cells.elevation[most.cell]), lon: +at.lon.toFixed(3), lat: +at.lat.toFixed(3) },
  };
}

export async function run({ outDir }) {
  const fc = await data('forecast.json');
  if (!fc.available || !fc.frames?.length) throw new Error('No forecast on the site');
  const frames = fc.frames;
  // The post ends where the snow stops growing: a forecast that runs on for two dry days would
  // otherwise hold the same number for a third of the reel and date the total too late.
  const peak = frames.at(-1).maxCm;
  const last = frames.findIndex((f) => f.maxCm >= peak);
  const first = Math.max(0, frames.findIndex((f) => f.maxCm > 0) - 1);
  const until = dayTime(frames[last].time);
  const span = `${dayOnly(frames[0].time)} to ${until}`;
  const above = Number(arg('above', '2000'));
  const typ = await typicalSnow(fc, last, above);
  const where = arg('where', typ.where);
  const height = `above ${above.toLocaleString('en')} m`;
  const towns = !process.argv.includes('--no-towns');
  const headline = typ.text[0].toUpperCase() + typ.text.slice(1);
  console.log(`typical ${typ.text} ${height}, ${where} (${typ.n} cells); most anywhere ${typ.most.cm} cm, ${typ.most.region}, ${typ.most.elevation} m`);
  const fcCredit = credit(', forecast Open-Meteo (CC BY 4.0)');
  const hash = (k, layers = `forecast,${TERRAIN},island`) => `#map=8/46.6/11.45/0/30&layers=${layers}&f=${k}`;

  // Cover still, 4:5.
  if (!QUICK) {
  const cover = await capture({ hash: hash(last), size: [1080, 1350], camera: ISLAND_45, labels: 'none', setup: towns ? () => addTowns(13) : undefined });
  await frame(path.join(outDir, 'cover-4x5.jpg'), [1080, 1350], `${img(cover)}
    <div class="abs sky" style="height:360px"></div>
    <div class="abs" style="left:80px;right:80px;top:70px">
      <div class="title" style="font-size:80px">${headline}<br>of new snow</div>
      <div class="sub" style="font-size:31px;margin-top:16px">${where}<br>Forecast ${height}, ${span}</div>
    </div>
    <div class="abs scrim" style="height:330px"></div>
    <div class="abs" style="left:80px;right:80px;bottom:52px">
      <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:40px">${brand()}<div style="width:380px">${legend('New snow, cm')}</div></div>
      <div class="dim" style="font-size:16px;margin-top:18px">${fcCredit}</div>
    </div>`);

  // Story, 9:16: the same, with room for the link sticker at the bottom.
  const story = await capture({ hash: hash(last), size: [1080, 1920], camera: ISLAND_STORY, labels: 'none', setup: towns ? () => addTowns(14) : undefined });
  await frame(path.join(outDir, 'story-9x16.jpg'), [1080, 1920], `${img(story)}
    <div class="abs sky" style="height:620px"></div>
    <div class="abs" style="left:80px;right:80px;top:270px">
      <div class="title" style="font-size:96px">${headline}<br>of new snow</div>
      <div class="sub" style="font-size:36px;margin-top:18px">${where}<br>Forecast ${height}, ${span}</div>
    </div>
    <div class="abs scrim" style="height:760px;background:linear-gradient(rgba(12,22,34,0),rgba(12,22,34,.7) 34%,rgba(12,22,34,.82) 70%,rgba(12,22,34,.5))"></div>
    <div class="abs" style="left:80px;right:80px;bottom:400px">
      <div style="width:460px;margin-bottom:34px">${legend('New snow, cm', 1.15)}</div>
      ${brand(1.1)}
      <div class="dim" style="font-size:18px;margin-top:18px">${fcCredit}</div>
    </div>`);

  }

  // Reel, 9:16: one capture per forecast step from just before the snow starts, a closer and
  // tilted camera so the terrain reads in 3D, blended into a video with a slow push in.
  // Without the island cut, so the terrain fills the tall frame to its edges.
  const reelCam = [9.05, 46.6, 11.55, -10, 50];
  const tmp = path.join(outDir, '.reel');
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp);
  const steps = [];
  // --quick: the first and the last step only, to check the camera and the text.
  for (let k = first; k <= last; k++) if (!QUICK || k === first || k === last) steps.push(k);
  // Hold the start a little, and the end long enough to read the address.
  const seq = [steps[0], steps[0], ...steps, ...Array(7).fill(last)];
  const shots = {};
  for (const k of steps) {
    const t0 = Date.now();
    shots[k] = await capture({ hash: hash(k, `forecast,${TERRAIN}`), size: [1080, 1920], camera: reelCam, labels: 'none', setup: towns ? () => addTowns(19) : undefined });
    console.log(`reel frame ${k}/${last} in ${Date.now() - t0} ms`);
  }
  for (const [i, k] of seq.entries()) {
    const end = i >= seq.length - 5;
    await writeFile(path.join(tmp, `map-${String(i).padStart(3, '0')}.jpg`), Buffer.from(shots[k].split(',')[1], 'base64'));
    await frame(path.join(tmp, `ov-${String(i).padStart(3, '0')}.png`), [1080, 1920], `
      <div class="abs sky" style="height:560px"></div>
      <div class="abs" style="left:80px;right:80px;top:250px">
        <div class="title" style="font-size:72px">Snow is coming<br>to South Tyrol</div>
        <div class="sub" style="font-size:34px;margin-top:16px">Forecast, ${dayTime(frames[k].time)}</div>
      </div>
      <div class="abs scrim" style="height:820px"></div>
      <div class="abs" style="left:80px;right:180px;bottom:430px">
        <div class="cap" style="font-size:26px;margin-bottom:12px">Typical new snow ${height}</div>
        <div class="big" style="font-size:${end ? 120 : 150}px">${end ? headline.replace(' to ', '–') : `${typ.medianAt(frames[k].time) ?? 0} cm`}</div>
        ${end ? `<div class="sub white" style="font-size:30px;margin-top:10px">${where}</div>` : ''}
        ${end ? `<div style="margin-top:34px">${brand(1.25)}</div><div class="dim" style="font-size:30px;margin-top:20px">Free, in your browser</div>` : `<div style="width:440px;margin-top:34px">${legend('New snow, cm', 1.1)}</div>`}
      </div>
      <div class="abs dim" style="left:80px;right:180px;bottom:350px;font-size:17px">${fcCredit}</div>`, { transparent: true });
  }
  // About 6 s for the build-up, however many forecast steps the storm spans.
  const STEP = Math.min(0.7, Math.max(0.42, 6 / steps.length));
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-framerate', String(1 / STEP), '-i', path.join(tmp, 'map-%03d.jpg'),
    '-framerate', String(1 / STEP), '-i', path.join(tmp, 'ov-%03d.png'),
    '-filter_complex',
    // Blend between forecast steps, push in slowly (scaled up first so the crop does not jitter; at
    // most 18 %, so the towns at the sides stay in),
    // then lay the text on top.
    `[0:v]scale=2160:3840,framerate=fps=30:interp_start=0:interp_end=255:scene=100,zoompan=z='min(1+0.0009*on\\,1.18)':x='iw/2-(iw/zoom/2)':y='ih*0.55-(ih/zoom*0.55)':d=1:s=1080x1920:fps=30[m];` +
    `[1:v]fps=30[o];[m][o]overlay=0:0:shortest=1,format=yuv420p[v]`,
    '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-movflags', '+faststart', '-r', '30',
    path.join(outDir, 'reel-9x16.mp4'),
  ]);
  console.log(`made ${path.relative(process.cwd(), path.join(outDir, 'reel-9x16.mp4'))} (${(seq.length * STEP).toFixed(1)} s)`);
  // A still from the end of the reel, for the cover in the grid.
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-sseof', '-0.5', '-i', path.join(outDir, 'reel-9x16.mp4'), '-frames:v', '1', '-q:v', '3', path.join(outDir, 'reel-end.jpg')]);
  await rm(tmp, { recursive: true, force: true });
  await writeFile(path.join(outDir, 'data.json'), `${JSON.stringify({
    site: SITE, forecastGeneratedAt: fc.generatedAt, peakCm: peak, until: frames[last].time, firstFrame: first,
    // The headline, and the most anywhere for the caption ("up to", with its place and height).
    typical: { text: typ.text, low: typ.low, high: typ.high, median: typ.median, aboveM: above, where, regions: typ.regions.map((r) => r.name), cells: typ.n },
    most: typ.most,
  }, null, 1)}\n`);
}
