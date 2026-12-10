// facts: The Facts and Comparison carousels (4:5 slides), one topic a carousel, every number from
// the site's data of the moment (into data.json with the time of the data).
//   --topic faces      North face, south face: how much of the ground the satellite sees white on
//                      slopes facing north and south, by height (default)
//   --topic ferratas   Via ferratas and bivouacs under snow: how many have snow, by height
//   --topic depth      How the map guesses the snow depth: stations, height, satellite, how far off
//   --topic space      How the satellite sees the snow: 60 m, clouds, the older days, true colour
// The stations carousel is its own post (`stations`). Render one topic at a time; it writes into
// <date>-facts-<topic>.

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ISLAND_45, TERRAIN, arg, brand, capture, credit, data, dayOnly, dayTime, frame, img, legend } from '../core.mjs';
import { face, loadCells } from '../cells.mjs';

const TOPICS = ['faces', 'ferratas', 'depth', 'space'];
export const usage = `facts [--topic ${TOPICS.join('|')}]`;
const TOPIC = arg('topic', 'faces');
export const variant = () => `-${TOPIC}`;

const n = (v) => Math.round(v).toLocaleString('en-GB');
const m = (v) => `${n(v)} m`;
const pct = (v) => `${Math.round(v)} %`;
const day = (ymd) => dayOnly(`${ymd}T12:00:00Z`);
const SIZE = [1080, 1350];
const BLUE = '#3b86d6';
const BROWN = '#a8865c';
const WHITE = 'rgba(255,255,255,.92)';

// Slide parts, as in the stations carousel.
const top = (title, sub, size = 76) => `
  <div class="abs sky" style="height:420px"></div>
  <div class="abs" style="left:80px;right:80px;top:70px">
    <div class="title" style="font-size:${size}px">${title}</div>
    <div class="sub" style="font-size:31px;margin-top:16px;line-height:1.3">${sub}</div>
  </div>`;
const foot = (h, body, credits) => `
  <div class="abs scrim" style="height:${h}px"></div>
  <div class="abs" style="left:80px;right:80px;bottom:46px;color:#fff">${body}
    <div class="dim" style="font-size:16px;margin-top:24px">${credits}</div>
  </div>`;
const closing = (shot, title, lines, credits) => `${img(shot)}
  <div class="abs" style="inset:0;background:rgba(12,22,34,.78)"></div>
  <div class="abs" style="left:80px;right:80px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:32px">
    <div class="title white" style="font-size:76px">${title}</div>
    ${lines.map((l) => `<div class="dim" style="font-size:32px;line-height:1.35">${l}</div>`).join('')}
    <div>${brand(1.5)}</div>
  </div>
  <div class="abs dim" style="left:80px;right:80px;bottom:46px;font-size:16px">${credits}</div>`;
const bigRow = (cap, big, line) => `<div style="border-top:1px solid rgba(255,255,255,.25);padding-top:12px">
    <div class="cap" style="font-size:20px">${cap}</div>
    <div style="display:flex;align-items:baseline;gap:18px;margin-top:4px"><b style="font-size:52px;line-height:1">${big}</b><span style="font-size:27px;font-weight:500">${line}</span></div></div>`;
// Two bars a row (north and south, or snow and none), each 0–100 %.
const pairRows = (rows, [aLabel, aColor], [bLabel, bColor]) => `<div style="display:grid;gap:16px">${rows
  .map(
    (r) => `<div style="display:grid;grid-template-columns:200px 1fr;align-items:center;gap:18px;font-size:26px">
      <span style="font-weight:500">${r.label}</span>
      <span style="display:grid;gap:6px">
        <span style="display:flex;align-items:center;gap:12px"><i style="height:24px;width:${Math.max(1, r.a) * 0.8}%;background:${aColor};border-radius:4px"></i><b>${r.aText ?? pct(r.a)}</b></span>
        <span style="display:flex;align-items:center;gap:12px"><i style="height:24px;width:${Math.max(1, r.b) * 0.8}%;background:${bColor};border-radius:4px"></i><b>${r.bText ?? pct(r.b)}</b></span>
      </span></div>`,
  )
  .join('')}</div>
  <div style="display:flex;gap:28px;font-size:22px;margin-top:20px;opacity:.85">
    <span><i style="display:inline-block;width:18px;height:18px;background:${aColor};border-radius:3px;vertical-align:-2px;margin-right:8px"></i>${aLabel}</span>
    <span><i style="display:inline-block;width:18px;height:18px;background:${bColor};border-radius:3px;vertical-align:-2px;margin-right:8px"></i>${bLabel}</span>
  </div>`;

const BANDS = [
  ['1,000–1,500 m', 1000, 1500],
  ['1,500–2,000 m', 1500, 2000],
  ['2,000–2,500 m', 2000, 2500],
  ['Over 2,500 m', 2500, 9000],
];

export async function run({ outDir }) {
  if (!TOPICS.includes(TOPIC)) throw new Error(`--topic: one of ${TOPICS.join(', ')}`);
  const out = await { faces, ferratas, depth, space }[TOPIC](outDir);
  await writeFile(path.join(outDir, 'data.json'), `${JSON.stringify({ site: 'https://cimamap.com/', topic: TOPIC, ...out }, null, 1)}\n`);
}

// --- North face, south face ------------------------------------------------------------------

// The Vinschgau: the Sonnenberg on its north side faces south, the Nördersberg across faces north.
const VINSCHGAU = { west: 10.55, east: 11.0, south: 46.55, north: 46.72 };

async function faces(outDir) {
  const c = await loadCells();
  const cov = c.snow.cover;
  if (!cov.available) throw new Error('No snow from space today');
  // The share of the ground the satellite saw white on steep enough slopes (15° or more) facing
  // north or south, by height; `box` limits it to an area.
  const share = (lo, hi, box) => {
    const acc = { N: [0, 0], S: [0, 0] };
    for (let i = 0; i < c.n; i++) {
      if (c.cover[i] > 100 || !(c.slope[i] >= 15) || c.ele[i] < lo || c.ele[i] >= hi) continue;
      const f = face(c.aspect[i]);
      if (!f) continue;
      if (box) {
        const col = i % c.grid.width;
        const row = (i - col) / c.grid.width;
        const lon = c.lonOf(col);
        const lat = c.latOf(row);
        if (lon < box.west || lon > box.east || lat < box.south || lat > box.north) continue;
      }
      acc[f][0] += c.cover[i];
      acc[f][1] += 1;
    }
    return { N: acc.N[0] / acc.N[1], S: acc.S[0] / acc.S[1], cells: { N: acc.N[1], S: acc.S[1] } };
  };
  const bands = BANDS.map(([label, lo, hi]) => ({ label, ...share(lo, hi) }));
  // The band where the two differ most makes the headline.
  const key = bands.reduce((a, b) => (b.N - b.S > a.N - a.S ? b : a));
  const [, klo, khi] = BANDS.find(([l]) => l === key.label);
  const local = share(klo, khi, VINSCHGAU);
  const seen = `Snow from space, ${day(cov.date)}`;
  const credits = `${credit(', snow Copernicus Sentinel-2')}. ${seen}`;
  const layers = `snow,${TERRAIN},labels,basemap`;
  const hash = `#map=11/46.63/10.78/0/60&layers=${layers}`;

  // 1. Cover: down the Vinschgau, the white side and the brown side.
  const along = await capture({ hash, size: SIZE, camera: [11.6, 46.625, 10.66, 75, 66], labels: 'summits' });
  await frame(path.join(outDir, '1-cover.jpg'), SIZE, `${img(along)}
    ${top('North face,<br>south face', `Where the snow stays. ${seen}.`, 84)}
    ${foot(330, `<div style="font-size:32px;font-weight:500;margin-bottom:22px">At ${key.label}: ${pct(key.N)} of the north slopes white, ${pct(key.S)} of the south slopes</div>${brand()}`, credits)}`);

  // 2. The sunny side: looking north at the Sonnenberg.
  const sunny = await capture({ hash, size: SIZE, camera: [12.2, 46.655, 10.79, 350, 62], labels: 'summits' });
  await frame(path.join(outDir, '2-south.jpg'), SIZE, `${img(sunny)}
    ${top('Facing south', 'The Sonnenberg above the Vinschgau, looking north. The low winter sun still reaches it all day.')}
    ${foot(380, bigRow(`South slopes, ${key.label}, Vinschgau`, pct(local.S), 'of the ground white'), credits)}`);

  // 3. The shady side: looking south at the Nördersberg.
  const shady = await capture({ hash, size: SIZE, camera: [12.2, 46.6, 10.76, 170, 62], labels: 'summits' });
  await frame(path.join(outDir, '3-north.jpg'), SIZE, `${img(shady)}
    ${top('Facing north', 'The Nördersberg across the valley, looking south. In December the sun hardly reaches it.')}
    ${foot(380, bigRow(`North slopes, ${key.label}, Vinschgau`, pct(local.N), 'of the ground white'), credits)}`);

  // 4. By height, in and around South Tyrol.
  const island = await capture({ hash: `#map=8/46.6/11.45/0/30&layers=snow,${TERRAIN},island`, size: SIZE, camera: ISLAND_45, labels: 'none' });
  await frame(path.join(outDir, '4-heights.jpg'), SIZE, `${img(island)}
    ${top('Every slope, by height', 'How much of the ground the satellite saw white, in and around South Tyrol, on slopes of 15° or more. Snow under the trees does not show from space.')}
    ${foot(640, pairRows(bands.map((b) => ({ label: b.label, a: b.N, b: b.S })), ['Facing north', WHITE], ['Facing south', BROWN]), credits)}`);

  // 5. Why, and the app.
  await frame(path.join(outDir, '5-open.jpg'), SIZE, closing(along, 'The sun decides', [
    'In December the sun stays low. A north slope gets little of it or none, so the snow keeps; a south slope warms up every clear day.',
    'Turn on Sun and shade in the map to see which slopes get the sun, at any hour.',
  ], credit(', snow Copernicus Sentinel-2')));

  return {
    snowGeneratedAt: c.snow.generatedAt, coverDate: cov.date, composite: cov.composite.map((d) => d.date),
    rule: 'mean snow cover of the 250 m cells with a slope of 15° or more, facing 315°–45° (N) or 135°–225° (S)',
    bands: bands.map((b) => ({ label: b.label, northPct: Math.round(b.N), southPct: Math.round(b.S), cells: b.cells })),
    vinschgau: { band: key.label, northPct: Math.round(local.N), southPct: Math.round(local.S), cells: local.cells, box: VINSCHGAU },
  };
}

// --- Via ferratas and bivouacs ---------------------------------------------------------------

async function ferratas(outDir) {
  const c = await loadCells();
  const cov = c.snow.cover;
  if (!cov.available) throw new Error('No snow from space today');
  const fer = JSON.parse(await readFile('web/src/data/ferratas.json', 'utf8'));
  const biv = JSON.parse(await readFile('web/src/data/bivouacs.json', 'utf8'));
  // A ferrata's cells: every cell its line passes through, once; the share of them the
  // satellite saw mostly white (50 % or more of the cell).
  const routes = [];
  for (const f of fer.features) {
    if (f.properties.closed) continue;
    const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const cells = new Set();
    for (const line of lines) for (const [lon, lat] of line) { const i = c.at(lon, lat); if (i !== null && c.cover[i] <= 100) cells.add(i); }
    if (!cells.size) continue;
    const white = [...cells].filter((i) => c.cover[i] >= 50).length;
    routes.push({ name: f.properties.name, top: f.properties.maxM, share: white / cells.size });
  }
  const huts = [];
  for (const b of biv.bivouacs) {
    const i = c.at(b.lon, b.lat);
    if (i === null || c.cover[i] > 100) continue;
    huts.push({ name: b.name, ele: b.ele ?? c.ele[i], cover: c.cover[i], depthCm: c.depth[i] });
  }
  const snowy = (r) => r.share >= 0.5;
  const bands = BANDS.map(([label, lo, hi]) => {
    const rs = routes.filter((r) => r.top >= lo && r.top < hi);
    return { label, all: rs.length, snowy: rs.filter(snowy).length };
  }).filter((b) => b.all);
  const below = routes.filter((r) => r.top < 1000);
  if (below.length) bands.unshift({ label: 'Under 1,000 m', all: below.length, snowy: below.filter(snowy).length });
  const hutSnow = huts.filter((h) => h.cover >= 50);
  const highest = [...huts].sort((a, b) => b.ele - a.ele)[0];
  const short = (name) => name.split(/ - | \/ /)[0];
  const seen = `Snow from space, ${day(cov.date)}`;
  const credits = `${credit(', snow Copernicus Sentinel-2')}. ${seen}`;
  const layers = `ferratas,bivouacs,snow,${TERRAIN},labels,basemap`;
  const hash = `#map=12/46.51/11.82/0/60&layers=${layers}`;

  // 1. Cover: the Sella with its ferratas and bivouacs.
  const sella = await capture({ hash, size: SIZE, camera: [13.1, 46.515, 11.82, 200, 62], labels: 'summits' });
  const allSnowy = routes.filter(snowy).length;
  await frame(path.join(outDir, '1-cover.jpg'), SIZE, `${img(sella)}
    ${top('Via ferratas and<br>bivouacs under snow', `${seen}. What the satellite sees on each route and at each hut.`, 80)}
    ${foot(330, `<div style="font-size:32px;font-weight:500;margin-bottom:22px">${allSnowy} of ${routes.length} via ferratas have snow on most of the way</div>${brand()}`, credits)}`);

  // 2. By the height of their highest point.
  const brenta = await capture({ hash: `#map=11/46.62/11.9/0/60&layers=${layers}`, size: SIZE, camera: [12.3, 46.6, 11.95, 230, 60], labels: 'summits' });
  const most = Math.max(...bands.map((b) => b.all));
  const bars = bands.map((b) => `<div style="display:grid;grid-template-columns:200px 1fr 110px;align-items:center;gap:16px;font-size:26px">
      <span style="font-weight:500">${b.label}</span>
      <span style="display:flex;height:30px"><i style="width:${(b.snowy / most) * 100}%;background:${WHITE};border-radius:4px 0 0 4px"></i><i style="width:${((b.all - b.snowy) / most) * 100}%;background:${BROWN};border-radius:0 4px 4px 0"></i></span>
      <b style="text-align:right">${b.snowy}/${b.all}</b></div>`).join('');
  await frame(path.join(outDir, '2-ferratas.jpg'), SIZE, `${img(brenta)}
    ${top('By their highest point', `${routes.length} via ferratas on the map, in and around South Tyrol. White: the satellite saw snow on most of the way.`)}
    ${foot(560, `<div style="display:grid;gap:14px">${bars}</div>
      <div style="display:flex;gap:28px;font-size:22px;margin-top:20px;opacity:.85">
        <span><i style="display:inline-block;width:18px;height:18px;background:${WHITE};border-radius:3px;vertical-align:-2px;margin-right:8px"></i>Snow on most of the way</span>
        <span><i style="display:inline-block;width:18px;height:18px;background:${BROWN};border-radius:3px;vertical-align:-2px;margin-right:8px"></i>Mostly bare</span>
      </div>`, credits)}`);

  // 3. The bivouacs.
  const ortler = await capture({ hash: `#map=11/46.5/10.6/0/60&layers=${layers}`, size: SIZE, camera: [12.2, 46.49, 10.6, 200, 62], labels: 'summits' });
  await frame(path.join(outDir, '3-bivouacs.jpg'), SIZE, `${img(ortler)}
    ${top('The bivouacs', `${huts.length} on the map, in and around South Tyrol: the empty huts high up for a night on the way.`)}
    ${foot(560, `<div style="display:grid;gap:18px">
      ${bigRow('Standing in snow', `${hutSnow.length} of ${huts.length}`, 'as the satellite saw them')}
      ${bigRow('The highest', m(highest.ele), short(highest.name))}
      ${bigRow('Snow there', `about ${highest.depthCm} cm`, 'the map’s own estimate, not measured')}
    </div>`, credits)}`);

  // 4. The app, and the line that goes with it.
  await frame(path.join(outDir, '4-open.jpg'), SIZE, closing(sella, 'Tap a route for<br>the snow along it', [
    'Turn on Via ferratas and Bivouacs in the map. Every route shows its grade, its height and the snow the satellite saw along it.',
    'Not for avalanche decisions: avalanche.report',
  ], credit(', snow Copernicus Sentinel-2')));

  return {
    snowGeneratedAt: c.snow.generatedAt, coverDate: cov.date,
    rule: 'a route has snow when 50 % or more of the 250 m cells it passes are mostly white (cover 50 % or more); closed routes left out',
    ferratas: { onMap: routes.length, snowy: allSnowy, bands },
    bivouacs: { onMap: huts.length, inSnow: hutSnow.length, highest: { name: highest.name, ele: highest.ele, coverPct: highest.cover, depthEstimateCm: highest.depthCm } },
  };
}

// --- How the map guesses the snow depth --------------------------------------------------------

async function depth(outDir) {
  const snow = await data('snow.json');
  const st = await data('stations.json');
  const d = snow.depth;
  if (!d) throw new Error('No depth estimate today');
  const at = dayTime(d.stationsObservedAt ?? snow.generatedAt);
  const per100 = d.trend.b * 100;
  const atH = (h) => Math.max(0, d.trend.a + d.trend.b * h);
  const mae = d.validation.maeCm[d.method];
  const km2 = (cells) => cells * 0.0624;
  const credits = `${credit(', snow depth estimate of Cima Map from the stations of avalanche.report and the Province of Bolzano and Copernicus Sentinel-2')}. Data of ${at}`;
  const hash = (layers) => `#map=10/46.6/11.45/0/50&layers=${layers}`;
  const withSnow = st.stations.filter((s) => s.snowDepthCm !== null).length;

  // 1. Cover: the estimate on the island.
  const island = await capture({ hash: `#map=8/46.6/11.45/0/30&layers=depth,${TERRAIN},island`, size: SIZE, camera: ISLAND_45, labels: 'none' });
  await frame(path.join(outDir, '1-cover.jpg'), SIZE, `${img(island)}
    ${top('How the map<br>guesses the snow depth', `From ${d.stationCount} stations and the satellite, three times a day`, 80)}
    ${foot(330, `<div style="width:480px;margin-bottom:24px">${legend('Snow depth, cm')}</div>${brand()}`, credits)}`);

  // 2. It starts at the stations.
  const meran = await capture({ hash: hash(`stations,depth,${TERRAIN},labels,basemap`), size: SIZE, camera: [10.6, 46.72, 11.1, 15, 55], labels: 'summits' });
  await frame(path.join(outDir, '2-stations.jpg'), SIZE, `${img(meran)}
    ${top('It starts at the stations', `${withSnow} stations measure the snow depth. The ones with a fresh reading go into the estimate.`)}
    ${foot(480, `<div style="display:grid;gap:18px">
      ${bigRow('Stations used', d.stationCount, 'with a fresh snow depth')}
      ${bigRow('From', m(d.stationElevationRange[0]), `to ${m(d.stationElevationRange[1])}`)}
    </div>`, credits)}`);

  // 3. More snow higher up.
  const rows = [1000, 1500, 2000, 2500, 3000].map((h) => `<div style="display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid rgba(255,255,255,.25);padding-top:10px">
      <span style="font-size:30px;font-weight:500">${m(h)}</span><b style="font-size:44px">${Math.round(atH(h))} cm</b></div>`).join('');
  const ötztal = await capture({ hash: hash(`depth,${TERRAIN},labels,basemap`), size: SIZE, camera: [10.9, 46.86, 10.95, 200, 60], labels: 'summits' });
  await frame(path.join(outDir, '3-height.jpg'), SIZE, `${img(ötztal)}
    ${top('More snow higher up', `Today about ${Math.round(per100)} cm more for every 100 m up, across all the stations.${d.method === 'trend+residuals' ? ' Near each station the map bends to what it measured.' : ''}`)}
    ${foot(600, `<div class="cap" style="font-size:20px;margin-bottom:8px">The line through the stations</div><div style="display:grid;gap:10px">${rows}</div>`, credits)}`);

  // 4. Cut where the satellite sees bare ground.
  const vinschgau = await capture({ hash: hash(`depth,${TERRAIN},labels,basemap`), size: SIZE, camera: [11.6, 46.625, 10.66, 75, 66], labels: 'summits' });
  await frame(path.join(outDir, '4-satellite.jpg'), SIZE, `${img(vinschgau)}
    ${top('Cut where the ground is bare', 'Where the satellite saw no snow, the map shows none, whatever the height says. That is why sunny slopes stay empty.')}
    ${foot(380, d.stats.maskedBySatellite > 0
      ? bigRow('Cut by the satellite', `${n(km2(d.stats.maskedBySatellite))} km²`, `of ${n(km2(d.stats.cells))} km² with an estimate`)
      : bigRow('Today', 'Nothing cut', snow.cover.available && snow.cover.newSnow ? 'snow fell after the last clear view, so it waits for the next' : 'the last clear views are too old to cut by'), credits)}`);

  // 5. How far to trust it.
  const bandRows = d.validation.byBand.filter((b) => b.n >= 5).map((b) => `<div style="display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid rgba(255,255,255,.25);padding-top:10px">
      <span style="font-size:30px;font-weight:500">${b.label}</span><b style="font-size:40px">${Math.round(b.maeCm)} cm</b></div>`).join('');
  await frame(path.join(outDir, '5-trust.jpg'), SIZE, `${img(meran)}
    ${top('How far off it is', `Each station is left out in turn and guessed from the others. On average the guess is about ${Math.round(mae)} cm off.`)}
    ${foot(620, `<div class="cap" style="font-size:20px;margin-bottom:8px">Off on average, by height</div><div style="display:grid;gap:10px">${bandRows}</div>
      <div class="dim" style="font-size:24px;margin-top:18px">Wind blows the snow into gullies and off ridges, so one spot can be far deeper or shallower.</div>`, credits)}`);

  // 6. Open.
  await frame(path.join(outDir, '6-open.jpg'), SIZE, closing(island, 'Tap anywhere<br>for the estimate', [
    'The map shows the depth, how sure it is, and when the satellite last saw that spot.',
    'Not for avalanche decisions: avalanche.report',
  ], credit(', stations avalanche.report and Province of Bolzano, Copernicus Sentinel-2')));

  return {
    snowGeneratedAt: snow.generatedAt, stationsObservedAt: d.stationsObservedAt, method: d.method,
    stationCount: d.stationCount, stationsWithSnowSensor: withSnow, elevationRange: d.stationElevationRange,
    cmPer100m: Number(per100.toFixed(1)), trendAt: Object.fromEntries([1000, 1500, 2000, 2500, 3000].map((h) => [h, Math.round(atH(h))])),
    maeCm: Number(mae.toFixed(1)), byBand: d.validation.byBand,
    maskedBySatelliteKm2: Math.round(km2(d.stats.maskedBySatellite)), cellsKm2: Math.round(km2(d.stats.cells)),
  };
}

// --- How the satellite sees the snow --------------------------------------------------------

async function space(outDir) {
  const snow = await data('snow.json');
  const sat = await data('satellite.json');
  const cov = snow.cover;
  if (!cov.available) throw new Error('No snow from space today');
  const days = cov.composite.map((x) => x.date);
  const oldest = days.at(-1);
  const credits = `${credit(', Copernicus Sentinel-2')}. Snow from space ${day(days[0])}`;

  // 1. Cover: the white snow on the island.
  const island = await capture({ hash: `#map=8/46.6/11.45/0/30&layers=snow,${TERRAIN},island`, size: SIZE, camera: ISLAND_45, labels: 'none' });
  await frame(path.join(outDir, '1-cover.jpg'), SIZE, `${img(island)}
    ${top('How the satellite<br>sees the snow', `Sentinel-2, about ${cov.resolutionM} m a pixel. Last seen ${day(days[0])}.`, 80)}
    ${foot(260, brand(), credits)}`);

  // 2. About 60 m: a close look at one valley.
  const gröden = await capture({ hash: `#map=12/46.57/11.72/0/60&layers=snow,${TERRAIN},labels,basemap`, size: SIZE, camera: [12.6, 46.56, 11.72, 110, 60], labels: 'summits' });
  await frame(path.join(outDir, '2-pixels.jpg'), SIZE, `${img(gröden)}
    ${top(`One pixel, ${cov.resolutionM} m`, 'Snow is bright in visible light and dark in short-wave infrared; clouds are bright in both. That is how it tells them apart.')}
    ${foot(320, bigRow('Sentinel-2', 'every 2–3 days', 'three satellites, passing late in the morning'), credits)}`);

  // 3. Clouds, and the older days.
  const rows = cov.composite.map((x, k) => `<div style="display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid rgba(255,255,255,.25);padding-top:10px">
      <span style="font-size:30px;font-weight:500">${day(x.date)}</span><span style="font-size:26px" class="dim">${k === 0 ? 'newest' : 'fills the gaps'}</span></div>`).join('');
  await frame(path.join(outDir, '3-clouds.jpg'), SIZE, `${img(island)}
    ${top('Clouds hide the snow', `On ${day(days[0])} it saw ${pct(cov.shares.newest * 100)} of the map. Under the clouds, the map takes each spot’s last clear view, back to ${day(oldest)}.`)}
    ${foot(560, `<div class="cap" style="font-size:20px;margin-bottom:8px">The days in the map now</div><div style="display:grid;gap:10px">${rows}</div>`, credits)}`);

  // 4. The true-colour photo.
  let truecolour = null;
  if (sat.available) {
    const shot = await capture({ hash: `#map=11/46.57/11.72/0/60&layers=satellite,${TERRAIN},labels`, size: SIZE, camera: [11.8, 46.56, 11.76, 110, 60], labels: 'summits' });
    await frame(path.join(outDir, '4-truecolour.jpg'), SIZE, `${img(shot)}
      ${top('And the photo itself', `The true-colour picture of ${day(sat.date)}, under Map style, Satellite photo.`)}
      ${foot(260, brand(), `${credit(', Copernicus Sentinel-2')}. Photo ${day(sat.date)}`)}`);
    truecolour = sat.date;
  }

  // 5. Open.
  await frame(path.join(outDir, `${truecolour ? 5 : 4}-open.jpg`), SIZE, closing(island, 'Tap a spot for<br>when it was seen', [
    'The map says for every spot how many days ago the satellite last saw it clear.',
    'Snow that fell since does not show yet: the stations fill that in.',
  ], credit(', Copernicus Sentinel-2')));

  return {
    snowGeneratedAt: snow.generatedAt, resolutionM: cov.resolutionM, days,
    shares: { newest: Number(cov.shares.newest.toFixed(3)), older: Number(cov.shares.older.toFixed(3)), never: Number(cov.shares.never.toFixed(4)) },
    trueColourDate: truecolour,
  };
}
