// stations: The Facts carousel about the weather stations (4:5 slides): how many are on the map,
// how high they stand, what they measure, what the dots mean, the highest and the deepest, and
// who runs them. Every number comes from the site's stations.json of the moment, and goes into
// data.json with the time of the data.

import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ISLAND_45, TERRAIN, brand, capture, credit, data, dayTime, frame, img } from '../core.mjs';

export const usage = 'stations';

// The map's area (shared/grid.ts MODEL_GRID, web/src/island.ts inArea): only these are drawn.
const AREA = { west: 10.2, south: 46.1, east: 12.7, north: 47.25 };
const inArea = (s) => s.lon >= AREA.west && s.lon <= AREA.east && s.lat >= AREA.south && s.lat <= AREA.north;
// The Province of Bolzano's own stations, the ones inside South Tyrol.
const SOUTH_TYROL = (s) => s.sources.includes('province-bz') || s.operator.startsWith('Autonomous Province of Bolzano') || s.operator === 'Eurac Research';
// shared/snowColors.ts and web/src/colors.ts.
const BROWN = '#a8865c';
const GREY = '#707b87';
const BLUE = '#3b86d6';

const n = (v) => v.toLocaleString('en-GB');
const m = (v) => `${n(Math.round(v))} m`;
const cm = (v) => `${Math.round(v)} cm`;
// "Sulden Madritsch - Solda Madriccio" is the German and the Italian name: the German one is enough.
const short = (name) => name.split(/ - | \/ /)[0].replace(/^Eurac S\d+ /, '');
const credits = ', stations avalanche.report and Province of Bolzano';

export async function run({ outDir }) {
  const st = await data('stations.json');
  const at = dayTime(st.generatedAt);
  const on = st.stations.filter(inArea);
  const snow = on.filter((s) => s.snowDepthCm !== null);
  const sorted = (list, f) => [...list].sort((a, b) => f(b) - f(a));
  const byHeight = sorted(on, (s) => s.elevation);
  const median = byHeight[Math.floor(byHeight.length / 2)].elevation;
  const highest = byHeight[0];
  const lowest = byHeight.at(-1);
  const highestST = byHeight.find(SOUTH_TYROL);
  const deepest = sorted(snow, (s) => s.snowDepthCm)[0];
  const deepestST = sorted(snow.filter(SOUTH_TYROL), (s) => s.snowDepthCm)[0];
  const highestSnow = sorted(snow, (s) => s.elevation)[0];
  const measures = [
    ['Air temperature', on.filter((s) => s.airTempC !== null).length],
    ['Wind', on.filter((s) => s.windSpeedKmh !== null).length],
    ['Snow depth', snow.length],
    ['Rain and snow in 24 h', on.filter((s) => s.precip24hMm !== null).length],
  ];
  const bare = snow.filter((s) => s.snowDepthCm < 0.5).length;
  const bands = [
    ['Under 1,000 m', 0, 1000],
    ['1,000–1,500 m', 1000, 1500],
    ['1,500–2,000 m', 1500, 2000],
    ['2,000–2,500 m', 2000, 2500],
    ['2,500–3,000 m', 2500, 3000],
    ['Over 3,000 m', 3000, 9000],
  ].map(([label, lo, hi]) => {
    const b = on.filter((s) => s.elevation >= lo && s.elevation < hi);
    return { label, all: b.length, snow: b.filter((s) => s.snowDepthCm !== null).length };
  });

  const out = {
    site: 'https://cimamap.com/',
    stationsGeneratedAt: st.generatedAt,
    inData: st.stations.length,
    onMap: on.length,
    southTyrol: on.filter(SOUTH_TYROL).length,
    medianElevation: median,
    measures: Object.fromEntries(measures),
    bare,
    bands,
    highest: pick(highest),
    highestSouthTyrol: pick(highestST),
    lowest: pick(lowest),
    highestSnowSensor: pick(highestSnow),
    deepest: pick(deepest),
    deepestSouthTyrol: pick(deepestST),
    sources: st.sources.map((s) => ({ name: s.name, ok: s.ok, count: s.stationCount })),
  };
  await writeFile(path.join(outDir, 'data.json'), `${JSON.stringify(out, null, 1)}\n`);

  const hash = (layers) => `#map=10/46.6/11.45/0/50&layers=${layers}`;
  const top = (title, sub, size = 76) => `
    <div class="abs sky" style="height:420px"></div>
    <div class="abs" style="left:80px;right:80px;top:70px">
      <div class="title" style="font-size:${size}px">${title}</div>
      <div class="sub" style="font-size:31px;margin-top:16px;line-height:1.3">${sub}</div>
    </div>`;
  const foot = (h, body) => `
    <div class="abs scrim" style="height:${h}px"></div>
    <div class="abs" style="left:80px;right:80px;bottom:46px;color:#fff">${body}
      <div class="dim" style="font-size:16px;margin-top:24px">${credit(credits)}. Data of ${at}</div>
    </div>`;

  // 1. Cover: every dot on the island.
  const island = await capture({ hash: `#map=8/46.6/11.45/0/30&layers=stations,${TERRAIN},island`, size: [1080, 1350], camera: ISLAND_45, labels: 'none' });
  await frame(path.join(outDir, '1-cover.jpg'), [1080, 1350], `${img(island)}
    ${top(`${n(on.length)} weather stations<br>on the map`, 'Where they stand, what they measure and what the dots mean', 80)}
    ${foot(260, brand())}`);

  // 2. How high they stand: a bar per 500 m, the part with a snow sensor in blue.
  const most = Math.max(...bands.map((b) => b.all));
  const ötztal = await capture({ hash: hash(`stations,${TERRAIN},labels,basemap`), size: [1080, 1350], camera: [10.9, 46.86, 10.95, 200, 60], labels: 'summits' });
  const bars = bands
    .map(
      (b) => `<div style="display:grid;grid-template-columns:200px 1fr 64px;align-items:center;gap:16px;font-size:26px">
        <span style="font-weight:500">${b.label}</span>
        <span style="display:flex;height:30px"><i style="width:${(b.snow / most) * 100}%;background:${BLUE};border-radius:4px 0 0 4px"></i><i style="width:${((b.all - b.snow) / most) * 100}%;background:rgba(255,255,255,.55);border-radius:0 4px 4px 0"></i></span>
        <b style="text-align:right">${b.all}</b>
      </div>`,
    )
    .join('');
  await frame(path.join(outDir, '2-heights.jpg'), [1080, 1350], `${img(ötztal)}
    ${top('How high they stand', `Half of them above ${m(median)}. From ${short(lowest.name)} at ${m(lowest.elevation)} to the ${short(highest.name)} at ${m(highest.elevation)}.`)}
    ${foot(640, `<div style="display:grid;gap:14px">${bars}</div>
      <div style="display:flex;gap:28px;font-size:22px;margin-top:20px;opacity:.85">
        <span><i style="display:inline-block;width:18px;height:18px;background:${BLUE};border-radius:3px;vertical-align:-2px;margin-right:8px"></i>Measures snow depth</span>
        <span><i style="display:inline-block;width:18px;height:18px;background:rgba(255,255,255,.55);border-radius:3px;vertical-align:-2px;margin-right:8px"></i>Weather only</span>
      </div>`)}`);

  // 3. What they measure.
  const meran = await capture({ hash: hash(`stations,depth,${TERRAIN},labels,basemap`), size: [1080, 1350], camera: [10.6, 46.72, 11.1, 15, 55], labels: 'summits' });
  const rows = measures
    .map(([what, count]) => `<div style="display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid rgba(255,255,255,.25);padding-top:12px">
        <span style="font-size:32px;font-weight:500">${what}</span><b style="font-size:48px">${count}</b></div>`)
    .join('');
  await frame(path.join(outDir, '3-measure.jpg'), [1080, 1350], `${img(meran)}
    ${top('What they measure', `Not every station has every sensor. Of the ${n(on.length)}, this many measure:`)}
    ${foot(560, `<div style="display:grid;gap:14px">${rows}</div>`)}`);

  // 4. What the dots mean, looking south up the Zillertal: bare valley stations and snowy ones above.
  const zillertal = await capture({ hash: hash(`stations,${TERRAIN},labels,basemap`), size: [1080, 1350], camera: [11.3, 47.19, 11.75, 190, 55], labels: 'summits' });
  const dot = (color, size, ring = true) => `<i style="flex:none;display:inline-block;width:${size}px;height:${size}px;border-radius:50%;background:${color};${ring ? 'box-shadow:0 0 0 4px #fff' : 'box-shadow:0 0 0 2px rgba(255,255,255,.6)'}"></i>`;
  const key = [
    [`<span style="display:flex;gap:8px">${['#a9d4f5', '#6fb1ea', '#3b86d6', '#1f5cb4', '#183a87', '#4b1a83'].map((c) => dot(c, 26)).join('')}</span>`, 'Blue: snow on the ground', 'The darker, the deeper: from 1 cm to over 200 cm'],
    [dot(BROWN, 30), 'Brown: no snow', 'It has a snow sensor, and it reads 0 cm'],
    [dot(GREY, 20, false), 'Small and grey: no snow sensor', 'Temperature, wind or rain only'],
    [`<span style="font-weight:600;font-size:28px;color:#1d4ea3;background:#fff;border-radius:8px;padding:2px 10px">+12 cm</span>`, 'New snow', 'At least 5 cm more snow in 24 hours'],
  ]
    .map(([mark, what, line]) => `<div style="display:grid;grid-template-columns:240px 1fr;align-items:center;gap:20px">
        <span style="display:flex;justify-content:center">${mark}</span>
        <span><b style="font-size:32px;display:block">${what}</b><span style="font-size:24px;opacity:.85">${line}</span></span></div>`)
    .join('');
  await frame(path.join(outDir, '4-dots.jpg'), [1080, 1350], `${img(zillertal)}
    ${top('What the dots mean', 'The colour is the snow depth the station measured last. Tap a dot for all its readings.')}
    ${foot(600, `<div style="display:grid;gap:22px">${key}</div>`)}`);

  // 5. The highest and the deepest.
  const glacier = await capture({ hash: hash(`stations,depth,${TERRAIN},labels,basemap`), size: [1080, 1350], camera: [11.2, 46.86, 10.88, 160, 62], labels: 'summits' });
  const record = (cap, big, line) => `<div style="border-top:1px solid rgba(255,255,255,.25);padding-top:12px">
      <div class="cap" style="font-size:20px">${cap}</div>
      <div style="display:flex;align-items:baseline;gap:18px;margin-top:4px"><b style="font-size:52px;line-height:1">${big}</b><span style="font-size:27px;font-weight:500">${line}</span></div></div>`;
  await frame(path.join(outDir, '5-records.jpg'), [1080, 1350], `${img(glacier)}
    ${top('The highest and<br>the deepest', `On the map, ${dayTime(st.generatedAt)}`)}
    ${foot(720, `<div style="display:grid;gap:18px">
      ${record('Highest station', m(highest.elevation), short(highest.name))}
      ${record('Highest in South Tyrol', m(highestST.elevation), short(highestST.name))}
      ${record('Deepest snow', cm(deepest.snowDepthCm), `${short(deepest.name)}, ${m(deepest.elevation)}`)}
      ${record('Deepest in South Tyrol', cm(deepestST.snowDepthCm), `${short(deepestST.name)}, ${m(deepestST.elevation)}`)}
    </div>`)}`);

  // 6. Who runs them, why some are outside, and the address.
  await frame(path.join(outDir, '6-open.jpg'), [1080, 1350], `${img(island)}
    <div class="abs" style="inset:0;background:rgba(12,22,34,.78)"></div>
    <div class="abs" style="left:80px;right:80px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:32px">
      <div class="title white" style="font-size:76px">Tap a dot for<br>its readings</div>
      <div class="dim" style="font-size:32px;line-height:1.35">The stations of the Province of Bolzano, and through avalanche.report those of the avalanche and weather services around it.</div>
      <div class="dim" style="font-size:32px;line-height:1.35">${n(st.stations.length)} in the data: the ones just outside the map help the snow depth estimate near its edges.</div>
      <div>${brand(1.5)}</div>
    </div>
    <div class="abs dim" style="left:80px;right:80px;bottom:46px;font-size:16px">${credit(credits)}</div>`);
}

const pick = (s) => s && { name: s.name, elevation: s.elevation, snowDepthCm: s.snowDepthCm, operator: s.operator, observedAt: s.observedAt };
