// sources: The carousel that says where the data comes from (4:5 slides), one source per slide on
// the view it gives the map, then what the app adds itself. Made to be pinned.

import path from 'node:path';
import { TERRAIN, brand, capture, credit, data, dayOnly, frame, img } from '../core.mjs';

// The Ortler group and the Vinschgau from the south-east, wide enough to read as the region.
const COVER = [10.2, 46.48, 10.75, 330, 60];

export const usage = 'sources';

export async function run({ outDir }) {
  const sat = await data('satellite.json');
  const satDay = sat.available ? dayOnly(`${sat.date}T12:00:00Z`) : null;
  const st = await data('stations.json');
  const stationCount = Math.round(st.stations.length / 50) * 50;
  const fc = await data('forecast.json');
  const lastFrame = Math.max(0, (fc.frames?.length ?? 1) - 1);
  // With no new snow in the forecast the forecast layer is empty, so the slide says so.
  const fcMax = Math.round(fc.frames?.[lastFrame]?.maxCm ?? 0);
  const fcNow = fcMax > 0 ? `This week: up to ${fcMax} cm in the next 3 days.` : 'This week: no new snow in the next 3 days.';

  // 1. Cover: the mountains in true colour from the last clear day, in 3D. (The photo is not drawn
  // on the island block at the zoom of the whole region, so this is a closer view.)
  const photo = await capture({ hash: `#map=10/46.6/11.45/0/50&layers=satellite,${TERRAIN}`, size: [1080, 1350], camera: COVER, labels: 'none' });
  await frame(
    path.join(outDir, '1-cover.jpg'),
    [1080, 1350],
    `${img(photo)}
    <div class="abs sky" style="height:420px"></div>
    <div class="abs" style="left:80px;right:80px;top:70px">
      <div class="title" style="font-size:84px">Where the data<br>comes from</div>
      <div class="sub" style="font-size:32px;margin-top:16px">Five open sources, one map</div>
    </div>
    <div class="abs scrim" style="height:260px"></div>
    <div class="abs" style="left:80px;right:80px;bottom:52px">${brand()}<div class="dim" style="font-size:16px;margin-top:18px">${credit(`, Copernicus Sentinel-2${satDay ? `, ${satDay}` : ''}`)}</div></div>`,
  );

  // 2–6. One source per slide: its name, what it is, what it gives the map, its licence.
  const slides = [
    {
      file: '2-sentinel',
      layers: `satellite,${TERRAIN},labels`,
      cam: [11.3, 46.5, 10.6, 25, 64],
      source: 'Copernicus Sentinel-2',
      title: 'Snow from space',
      sub: `The EU's satellites photograph the Alps every few days. The map reads the snow from them at about 60 m, where there are no clouds.${satDay ? ` Last clear look: ${satDay}.` : ''}`,
      gives: 'The snow cover and the true-colour photo',
      licence: 'Free and open Copernicus data',
      extra: ', Copernicus Sentinel-2',
    },
    {
      file: '3-stations',
      layers: `stations,depth,${TERRAIN},labels,basemap`,
      cam: [10.6, 46.72, 11.1, 15, 55],
      source: 'Weather stations',
      title: 'Measured on the ground',
      sub: `About ${stationCount} stations of the Province of Bolzano and of the avalanche services of the Euregio, via avalanche.report.`,
      gives: 'Snow depth, new snow, wind and temperature',
      licence: 'CC0 and CC BY 4.0, by operator',
      extra: ', stations avalanche.report and Province of Bolzano',
    },
    {
      file: '4-open-meteo',
      layers: `forecast,${TERRAIN},basemap`,
      cam: [10.4, 46.62, 11.55, 0, 55],
      f: lastFrame,
      source: 'Open-Meteo',
      title: 'The forecast',
      sub: `An open weather service built on the models of the national weather services. ${fcNow}`,
      gives: 'New snow hour by hour for 3 days, and the forecast for any place you tap',
      licence: 'CC BY 4.0',
      extra: ', forecast Open-Meteo (CC BY 4.0)',
    },
    {
      file: '5-mapterhorn',
      layers: `${TERRAIN},labels`,
      cam: [12.6, 46.53, 11.75, 150, 64],
      source: 'Mapterhorn',
      title: 'The terrain',
      sub: "Open elevation data made into 3D. In South Tyrol it is the Province's own model, one point every 2.5 m.",
      gives: 'The 3D mountains, the slopes and the sun and shade',
      licence: 'Open data: CC0, CC BY 4.0',
      extra: '',
    },
    {
      file: '6-openstreetmap',
      layers: `winter,${TERRAIN},labels,basemap`,
      cam: [12.6, 46.545, 11.76, 200, 58],
      source: 'OpenStreetMap',
      title: 'Lifts, slopes and names',
      sub: 'The map of the world made by volunteers, mapped one lift and one path at a time.',
      gives: 'Lifts, slopes, via ferratas, paths, bivouacs and the summit names',
      licence: 'ODbL',
      extra: '',
    },
  ];
  for (const s of slides) {
    const shot = await capture({ hash: `#map=10/46.6/11.45/0/50&layers=${s.layers}${s.f !== undefined ? `&f=${s.f}` : ''}`, size: [1080, 1350], camera: s.cam, labels: 'summits' });
    await frame(path.join(outDir, `${s.file}.jpg`), [1080, 1350], `${img(shot)}
      <div class="abs sky" style="height:520px"></div>
      <div class="abs" style="left:0;right:0;top:0;height:400px;background:linear-gradient(rgba(255,255,255,.6) 65%,rgba(255,255,255,0))"></div>
      <div class="abs" style="left:80px;right:80px;top:70px">
        <div class="dim" style="font-size:26px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#1f5cb4;opacity:1">${s.source}</div>
        <div class="title" style="font-size:72px;margin-top:10px">${s.title}</div>
        <div class="sub" style="font-size:30px;margin-top:16px;line-height:1.3">${s.sub}</div>
      </div>
      <div class="abs scrim" style="height:330px"></div>
      <div class="abs" style="left:80px;right:80px;bottom:46px;color:#fff">
        <div style="font-size:22px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;opacity:.75">Gives the map</div>
        <div style="font-size:34px;font-weight:600;margin-top:8px;line-height:1.25">${s.gives}</div>
        <div style="font-size:22px;margin-top:10px;opacity:.75">Licence: ${s.licence}</div>
        <div class="dim" style="font-size:16px;margin-top:22px">${credit(s.extra)}</div>
      </div>`);
  }

  // 7. What the app adds, the thanks and the address, on the cover photo.
  await frame(path.join(outDir, '7-together.jpg'), [1080, 1350], `${img(photo)}
    <div class="abs" style="inset:0;background:rgba(12,22,34,.78)"></div>
    <div class="abs" style="left:80px;right:80px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:34px">
      <div class="title white" style="font-size:76px">Put together,<br>three times a day</div>
      <div class="dim" style="font-size:34px;line-height:1.35">Cima Map joins the five into one map. The snow depth between the stations is the map's own estimate, not an official product.</div>
      <div class="dim" style="font-size:34px;line-height:1.35">Thank you to everyone who keeps this data open.</div>
      <div>${brand(1.5)}</div>
    </div>
    <div class="abs dim" style="left:80px;right:80px;bottom:46px;font-size:16px">${credit(', Copernicus Sentinel-2, Open-Meteo')}</div>`);

  const out = { site: 'https://cimamap.com/', forecastMaxCm: fcMax, forecastFetchedAt: fc.fetchedAt ?? null, satelliteDay: sat.date ?? null, stations: st.stations.length, stationsRounded: stationCount, sources: st.sources.map((s) => ({ name: s.name, licence: s.licence, count: s.stationCount })) };
  await (await import('node:fs/promises')).writeFile(path.join(outDir, 'data.json'), `${JSON.stringify(out, null, 1)}\n`);
}
