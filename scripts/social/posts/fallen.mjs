// fallen: After a storm: the stations with the most new snow in 72 hours, over the depth
// estimate (4:5 and a 9:16 story). From the site's stations.json.
//
// Only the stations in South Tyrol count (the warning regions of IT-32-BZ), so the list does not
// fill with the ridges of North Tyrol and Trentino. The headline is a typical amount where the snow
// fell (scripts/social/typical.mjs): the middle half of the stations' new snow in the warning
// regions that got the most, each with at least three stations if there are such regions, so one
// or two stations are not the headline. The deepest station is in the list and in data.json, for
// the caption.
//
//   --where "On the main ridge"   say the area in your own words instead of the region names
//   --no-towns                    without the town names on the map

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ISLAND_STORY, SITE, TERRAIN, addTowns, arg, brand, capture, credit, data, dayTime, frame, img } from '../core.mjs';
import { regionAt, whereAndTypical } from '../typical.mjs';

export const usage = 'fallen [--where "On the main ridge"] [--no-towns]';

export async function run({ outDir }) {
  const st = await data('stations.json');
  const regions = JSON.parse(await readFile(new URL('../../../web/src/data/regions.json', import.meta.url), 'utf8')).regions
    .filter((r) => r.service === 'IT-32-BZ');
  const fell = st.stations
    .filter((x) => x.snowDepthCm !== null && x.snowChange72hCm > 0)
    .map((x) => ({ ...x, region: regionAt(regions, x.lon, x.lat) }))
    .filter((x) => x.region)
    .sort((a, b) => b.snowChange72hCm - a.snowChange72hCm);
  const rows = fell.slice(0, 6);
  if (!rows.length) throw new Error('No station in South Tyrol measured new snow in the last 72 hours');
  const observed = rows.map((x) => x.observedAt).sort().at(-1);
  // Where it fell: the warning regions with the most, from at least three stations each if any.
  const groups = new Map();
  for (const x of fell) {
    if (!groups.has(x.region)) groups.set(x.region, []);
    groups.get(x.region).push(x.snowChange72hCm);
  }
  const typ = whereAndTypical(groups, { minCount: 3 }) ?? whereAndTypical(groups, { minCount: 2 }) ?? whereAndTypical(groups);
  if (!typ) throw new Error('No warning region with new snow at its stations');
  const where = arg('where', typ.where);
  const headline = typ.text[0].toUpperCase() + typ.text.slice(1);
  console.log(`typical ${typ.text}, ${where} (${typ.n} stations); deepest ${Math.round(rows[0].snowChange72hCm)} cm at ${rows[0].name}, ${rows[0].elevation} m`);
  // German and Italian names as the map writes them: "Rinner Scharte / Passo Romano".
  // The Meteomont stations carry the service's name in both: "Zirmuanhütte / Malga Fara".
  const name = (x) => x.name.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\bMeteomont\s+/g, '').replace(/\s+-\s+/g, ' / ').trim();
  // Four rows on the picture, so the list stays below Bozen; data.json keeps six.
  const list = (u) => rows.slice(0, 4).map((x) => `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:${24 * u}px;padding:${12 * u}px 0;border-top:${2 * u}px solid rgba(255,255,255,.16)">
      <span style="font-size:${30 * u}px;font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${name(x)} <span style="font-weight:500;color:rgba(255,255,255,.7)">${x.elevation.toLocaleString('en')} m</span></span>
      <b style="font-size:${40 * u}px;color:#fff;font-weight:700;white-space:nowrap">+${Math.round(x.snowChange72hCm)} cm</b></div>`).join('');
  const towns = !process.argv.includes('--no-towns');
  const stCredit = credit(', stations avalanche.report and Province of Bolzano, depth estimate Cima Map');
  const shot = await capture({ hash: `#map=8/46.6/11.45/0/30&layers=depth,${TERRAIN},island`, size: [1080, 1350], camera: [7.72, 46.3, 11.45, 0, 34], labels: 'none', setup: towns ? () => addTowns(13) : undefined });
  await frame(path.join(outDir, 'fallen-4x5.jpg'), [1080, 1350], `${img(shot)}
    <div class="abs sky" style="height:330px"></div>
    <div class="abs" style="left:80px;right:80px;top:70px">
      <div class="title" style="font-size:80px">${headline}<br>in 72 hours</div>
      <div class="sub" style="font-size:31px;margin-top:16px">${where}<br>New snow at the stations, to ${dayTime(observed)}</div>
    </div>
    <div class="abs scrim" style="height:700px;background:linear-gradient(rgba(12,22,34,0),rgba(12,22,34,.78) 22%,rgba(12,22,34,.9))"></div>
    <div class="abs" style="left:80px;right:80px;bottom:52px">
      <div style="margin-bottom:30px">${list(1)}</div>
      ${brand()}
      <div class="dim" style="font-size:16px;margin-top:18px">${stCredit}</div>
    </div>`);
  // Story, 9:16: the top four, the rest of the frame free for the link and a poll.
  const tall = await capture({ hash: `#map=8/46.6/11.45/0/30&layers=depth,${TERRAIN},island`, size: [1080, 1920], camera: ISLAND_STORY, labels: 'none', setup: towns ? () => addTowns(14) : undefined });
  const four = rows.slice(0, 4);
  await frame(path.join(outDir, 'story-9x16.jpg'), [1080, 1920], `${img(tall)}
    <div class="abs sky" style="height:620px"></div>
    <div class="abs" style="left:80px;right:80px;top:270px">
      <div class="title" style="font-size:96px">${headline}<br>in 72 hours</div>
      <div class="sub" style="font-size:34px;margin-top:18px">${where}<br>New snow at the stations, to ${dayTime(observed)}</div>
    </div>
    <div class="abs scrim" style="height:820px;background:linear-gradient(rgba(12,22,34,0),rgba(12,22,34,.8) 26%,rgba(12,22,34,.88) 70%,rgba(12,22,34,.55))"></div>
    <div class="abs" style="left:80px;right:80px;bottom:420px">
      ${four.map((x) => `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:24px;padding:14px 0;border-top:2px solid rgba(255,255,255,.16)"><span style="font-size:34px;font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${name(x).split(' / ')[0]}</span><b style="font-size:46px;color:#fff;white-space:nowrap">+${Math.round(x.snowChange72hCm)} cm</b></div>`).join('')}
      <div style="margin-top:30px">${brand(1.1)}</div>
      <div class="dim" style="font-size:18px;margin-top:16px">${stCredit}</div>
    </div>`);
  await writeFile(path.join(outDir, 'data.json'), `${JSON.stringify({ site: SITE, stationsGeneratedAt: st.generatedAt, typical: { text: typ.text, low: typ.low, high: typ.high, median: typ.median, where, regions: typ.regions.map((r) => r.name), stations: typ.n }, rows: rows.map((x) => ({ id: x.id, name: x.name, elevation: x.elevation, snowChange72hCm: x.snowChange72hCm, snowDepthCm: x.snowDepthCm, observedAt: x.observedAt })) }, null, 1)}\n`);
}
