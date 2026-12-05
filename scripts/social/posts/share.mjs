// share: the release post of the share picture (v1.1.0), made with the feature itself. The app's
// own share sheet on the live site makes every picture, as a person would make it: the post
// opens a view, taps the share button, picks the format and saves what the sheet made. No
// mock-up, so what the post shows is what people get.
//
//   node scripts/social.mjs share [--views dolomites,ortler,island] [--gpx FILE] [--title TEXT] [--tourday]
//
// Makes a carousel in 3:4 (1080 × 1440, the share picture's own format for Instagram):
// 1-cover.jpg, with --gpx a track picture first, then one picture per view, and an end slide on how
// (`<n>-how.jpg`); and story-9x16.jpg, the first view in the sheet's Story format, with
// Instagram's covered zones already left free. `sheet-<view>-<format>.jpg` are the pictures as the
// sheet made them; a 3:4 one is its slide as it is, a square one is put on a 3:4 slide.
//
// --views    which of VIEWS, in order (default all)
// --gpx      one of our own tracks: a picture from "Picture of this track" (docs/social.md, Tours)
// --title    the track picture's title (else the track's name)
// --tourday  turn on "Snow on the day of the tour" (the day in the file must be in the timeline)
// --track-picture FILE  a track picture the sheet made before, instead of --gpx (once the tour's
//             day has left the 14-day timeline, the sheet can no longer show its snow)
// --no-labels  the track picture without map labels, when a summit name lands under its texts (#144)
// --hide-ends  turn on "Hide start and end" (300 m each), for a track that starts or ends at a home
//
// Takes about a minute a picture: the sheet resizes the map and loads its tiles at the new size.

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SITE, arg, brand, data, dayOnly, frame, mapPage } from '../core.mjs';

export const usage = 'share [--views dolomites,ortler,island] [--gpx FILE] [--title TEXT] [--tourday] [--hide-ends] [--no-labels] [--track-picture FILE]';

// Hashes for the 1440 × 1000 window the posts use; the picture keeps the window's ground width.
const VIEWS = {
  dolomites: { hash: '#map=12.8/46.515/11.76/170/62&l=-stations', format: 'portrait' },
  ortler: { hash: '#map=12.1/46.545/10.55/180/60&l=-stations', format: 'portrait' },
  island: { hash: '#map=8.0/46.64/11.45/0/30&l=island,-stations,-labels', format: 'square' },
};

const SIZES = { portrait: [1080, 1440], story: [1080, 1920], square: [1080, 1080], wide: [1920, 1080] };
const FORMAT_NAMES = { square: 'square, for a chat', wide: 'wide, for a big screen', story: 'as a story' };
const WAIT = { timeout: 240_000, polling: 500 };

/** Opens the site at `hash`, still, with nothing over the map. */
async function open(hash) {
  await mapPage.goto('about:blank');
  await mapPage.goto(`${SITE}${hash}`, { waitUntil: 'load' });
  await mapPage.waitForFunction(() => document.body.dataset.mapReadyMs, null, { timeout: 120_000 });
  await mapPage.evaluate(() => new Promise((r) => {
    const map = window.__snowmap.map;
    if (map.loaded() && map.areTilesLoaded()) r(); else map.once('idle', r);
  }));
  // The welcome card sits over the map on a first visit.
  for (const sel of ['.intro-card .intro-ok']) {
    const b = await mapPage.$(sel);
    if (b && (await b.isVisible())) await b.click().catch(() => {});
  }
  await mapPage.waitForTimeout(1500);
}

/** The picture the sheet shows once it is ready, as a JPEG file. */
async function savePreview(file, format) {
  const state = await mapPage
    .waitForFunction(() => {
      const s = document.querySelector('.ps-preview')?.dataset.state;
      return s === 'ready' || s === 'error' ? s : null;
    }, null, WAIT)
    .then((h) => h.jsonValue(), () => 'timeout');
  if (state !== 'ready') throw new Error(`${path.basename(file)}: the sheet says ${state}: ${(await mapPage.textContent('.ps-status').catch(() => '')).trim()}`);
  const pic = await mapPage.evaluate(async () => {
    const img = document.querySelector('.ps-preview img');
    await img.decode();
    const buf = new Uint8Array(await (await fetch(img.src)).arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { w: img.naturalWidth, h: img.naturalHeight, b64: btoa(s) };
  });
  const [w, h] = SIZES[format];
  if (pic.w !== w || pic.h !== h) throw new Error(`${path.basename(file)}: ${pic.w}×${pic.h}, not ${w}×${h}`);
  await writeFile(file, Buffer.from(pic.b64, 'base64'));
  console.log(`made ${path.relative(process.cwd(), file)}`);
  return `data:image/jpeg;base64,${pic.b64}`;
}

/** Picks `format` in the open sheet, sets `title` if given, and saves the picture. */
async function sheetPicture(file, format, title) {
  await mapPage.waitForSelector('.picture-sheet .ps-preview', { timeout: 30_000 });
  const chip = `.picture-sheet [data-format="${format}"]`;
  if ((await mapPage.getAttribute(chip, 'aria-checked')) !== 'true') await mapPage.click(chip);
  if (title) {
    await mapPage.fill('[data-ps-title]', title);
    // Typing waits half a second before the picture is made again.
    await mapPage.waitForFunction(() => document.querySelector('.ps-preview')?.dataset.state !== 'ready', null, { timeout: 5_000 }).catch(() => {});
  }
  return savePreview(file, format);
}

export async function run({ outDir }) {
  const names = arg('views', Object.keys(VIEWS).join(',')).split(',').filter(Boolean);
  for (const n of names) if (!VIEWS[n]) throw new Error(`--views: ${n} is not one of ${Object.keys(VIEWS).join(', ')}`);
  const sat = await data('satellite.json');
  const pictures = [];
  const story = path.join(outDir, 'story-9x16.jpg');
  // The sheet's own pictures, as it made them; the carousel's slides are numbered at the end.
  const sheetFile = (name, format) => path.join(outDir, `sheet-${name}-${format}.jpg`);

  for (const [i, name] of names.entries()) {
    const v = VIEWS[name];
    await open(v.hash);
    await mapPage.click('.brand [data-share]');
    pictures.push({ name, format: v.format, uri: await sheetPicture(sheetFile(name, v.format), v.format) });
    // The story from the same sheet, so the first view's camera and title.
    if (i === 0) await sheetPicture(story, 'story');
    await mapPage.keyboard.press('Escape');
  }

  const gpx = arg('gpx');
  const kept = arg('track-picture');
  if (kept) {
    // A track picture the sheet made before, for when the tour's day has left the timeline.
    pictures.unshift({ name: 'track', format: 'portrait', uri: `data:image/jpeg;base64,${(await readFile(kept)).toString('base64')}` });
  } else if (gpx) {
    await open(`#map=9/46.6/11.45/0/0&l=-stations${process.argv.includes('--no-labels') ? ',-labels' : ''}`);
    await mapPage.evaluate(async ([text, fileName]) => {
      await window.__snowmap.gpx.load(text, fileName);
    }, [await readFile(gpx, 'utf8'), path.basename(gpx)]);
    await mapPage.waitForSelector('[data-picture="track"]', { timeout: 30_000 });
    // The flight to the track ends before the picture starts from its camera.
    await mapPage.waitForFunction(() => !window.__snowmap.map.isMoving(), null, { timeout: 60_000, polling: 250 });
    await mapPage.waitForTimeout(1500);
    await mapPage.click('[data-picture="track"]');
    if (process.argv.includes('--hide-ends')) {
      await mapPage.waitForSelector('[data-choice="hideEnds"]', { timeout: 30_000 });
      await mapPage.check('[data-choice="hideEnds"]');
      await mapPage.waitForTimeout(1500);
    }
    if (process.argv.includes('--tourday')) {
      await mapPage.waitForSelector('[data-ps-tourday]', { timeout: 30_000 });
      await mapPage.check('[data-ps-tourday]');
      await mapPage.waitForTimeout(1500);
    }
    pictures.unshift({ name: 'track', format: 'portrait', uri: await sheetPicture(sheetFile('track', 'portrait'), 'portrait', arg('title')) });
    await mapPage.keyboard.press('Escape');
  }

  const [W, H] = SIZES.portrait;
  const portraits = pictures.filter((p) => p.format === 'portrait');
  const [front, back] = [portraits[0], portraits[1] ?? pictures[1]];
  const card = (p, css) => `<img src="${p.uri}" class="abs" style="${css};border-radius:22px;box-shadow:0 30px 70px rgba(12,22,34,.35),0 4px 14px rgba(12,22,34,.18)">`;

  // 1. Cover: what is new, with two real pictures as cards.
  await frame(path.join(outDir, '1-cover.jpg'), [W, H], `
    <div class="abs" style="inset:0;background:linear-gradient(#f4f6f8,#dfe6ee)"></div>
    <div class="abs" style="left:80px;right:80px;top:84px">
      <div class="chip" style="font-size:26px;padding:8px 20px">New in Cima Map</div>
      <div class="title" style="font-size:88px;margin-top:26px">Share the map<br>as a picture</div>
      <div class="sub" style="font-size:33px;margin-top:20px">Your tour or the view, ready for<br>Instagram, Strava or a chat</div>
    </div>
    ${back ? card(back, `width:${back.format === 'square' ? 470 : 430}px;left:${back.format === 'square' ? 520 : 560}px;top:${back.format === 'square' ? 620 : 560}px;transform:rotate(5deg)`) : ''}
    ${card(front, 'width:520px;left:96px;top:520px;transform:rotate(-4deg)')}
    <div class="abs" style="left:0;right:0;bottom:0;height:150px;background:linear-gradient(rgba(22,32,42,0),rgba(22,32,42,.75))"></div>
    <div class="abs" style="left:80px;bottom:44px">${brand(1.1)}</div>`);

  // The pictures, in order. A carousel takes the first slide's shape, so a square one sits on a
  // 3:4 slide rather than be cut.
  let n = 2;
  for (const p of pictures) {
    const file = path.join(outDir, `${n++}-${p.name}.jpg`);
    if (p.format === 'portrait') {
      await writeFile(file, Buffer.from(p.uri.split(',')[1], 'base64'));
      console.log(`made ${path.relative(process.cwd(), file)}`);
      continue;
    }
    await frame(file, [W, H], `
      <div class="abs" style="inset:0;background:linear-gradient(#f4f6f8,#dfe6ee)"></div>
      <div class="abs" style="left:80px;right:80px;top:96px"><div class="chip" style="font-size:26px;padding:8px 20px">Also ${FORMAT_NAMES[p.format]}</div></div>
      ${card(p, `width:920px;left:80px;top:${p.format === 'square' ? 210 : 380}px`)}
      <div class="abs" style="left:0;right:0;bottom:0;height:150px;background:linear-gradient(rgba(22,32,42,0),rgba(22,32,42,.75))"></div>
      <div class="abs" style="left:80px;bottom:44px">${brand(1.1)}</div>`);
  }

  // Last: how, over the middle of the first picture (its own texts cropped away).
  const how = [
    ['Tap share', 'on the map, or "Picture of this track"'],
    ['Pick a format', '3:4, Story, Square or Wide'],
    ['Share it', 'or download it on a computer'],
  ];
  await frame(path.join(outDir, `${n}-how.jpg`), [W, H], `<img class="map" src="${front.uri}" style="filter:blur(4px);transform:scale(2.1);transform-origin:50% 40%">
    <div class="abs" style="inset:0;background:rgba(12,22,34,.7)"></div>
    <div class="abs" style="left:96px;right:96px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:46px">
      <div class="title white" style="font-size:84px">How</div>
      ${how.map(([a, b], i) => `<div style="display:flex;gap:30px;align-items:baseline">
        <div class="big" style="font-size:72px;width:56px;color:#7aa7f0">${i + 1}</div>
        <div><div class="white" style="font-size:52px;font-weight:700">${a}</div><div class="dim" style="font-size:32px;margin-top:6px">${b}</div></div></div>`).join('')}
      <div class="dim" style="font-size:31px;line-height:1.35">Free, no account. A track stays on your phone:<br>the picture is made there.</div>
      <div>${brand(1.4)}</div>
    </div>`);

  await writeFile(path.join(outDir, 'data.json'), `${JSON.stringify({ site: SITE, made: new Date().toISOString(), views: names, gpx: gpx ? path.basename(gpx) : null, trackPicture: kept ? path.basename(kept) : null, satellite: sat.available ? { date: sat.date, day: dayOnly(`${sat.date}T12:00:00Z`), clearShare: sat.clearShare } : null }, null, 1)}\n`);
}
