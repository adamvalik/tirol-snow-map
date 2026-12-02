// Smoke test for the built app: serves dist/, opens it in Chromium (desktop and phone profiles),
// and reports time to first rendered map, console errors and warnings, and a rough frame rate while rotating;
// on desktop also the day slider, forecast playback, the via ferrata and winter sports layers (drawn
// with one terrain texture per tile), a shared link
// and "Where am I"; and the share picture at its exact size, with the map put back afterwards: one
// 3:4 view on desktop, or with SMOKE_PICTURES=all every format, a track picture and one on the phone.
//
//   npm run build && node scripts/smoke.mjs [--out <screenshot dir>]
//
// Env: CHROMIUM_PATH to use a specific Chromium; HTTPS_PROXY is passed to the browser if set;
// SMOKE_READY_LIMIT_MS overrides the 5000 ms limit for the first rendered map (CI runners render in software);
// SMOKE_LIVE_FORECAST=1 asks the real Open-Meteo API instead of answering from the saved fixture;
// SMOKE_PICTURES is one (the default: a 3:4 view on desktop), all (every format, a track, the
// phone; a few minutes in software GL, CI runs it for pull requests into main and for changes to
// the picture code) or off.
// Headless Chromium renders WebGL in software, so frame rates here are a lower bound, not a phone measurement.

import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, devices } from 'playwright';
import { preview } from 'vite';

const outIdx = process.argv.indexOf('--out');
const outDir = path.resolve(outIdx >= 0 ? process.argv[outIdx + 1] : 'smoke-output');
await mkdir(outDir, { recursive: true });

// CI runners draw WebGL in software, so a screenshot while the map is still drawing new terrain can
// take well over Playwright's default 30 s; every screenshot gets the same allowance.
const SHOT_TIMEOUT_MS = 120_000;
// Whether a panel opens, not how fast: in software GL the page is busy for seconds after a click
// (a frame of the 3D map, the place's skyline), so a panel that opened at once was seen after the
// old 5 s. Checked every 250 ms rather than once a frame (Playwright's default), as frames are slow.
const PANEL_WAIT = { timeout: 20_000, polling: 250 };
// A share picture resizes the map and loads its tiles at the new size; in software GL a track
// picture took up to a minute. The capture gives up by itself after 60 s per wait.
const PICTURE_WAIT_MS = 240_000;
/** The share picture formats and their sizes (web/src/picture/layout.ts, FORMATS). */
const PICTURE_SIZES = { portrait: [1080, 1440], story: [1080, 1920], square: [1080, 1080], wide: [1920, 1080] };
/** A JPEG this small is a blank or half-drawn picture; the mock-ups are 150–370 KB. */
const PICTURE_MIN_KB = 60;
const pictureMode = process.env.SMOKE_PICTURES || 'one';
if (!['one', 'all', 'off'].includes(pictureMode)) throw new Error(`SMOKE_PICTURES must be one, all or off, not "${pictureMode}"`);

/**
 * The share picture sheet: opened with `opener`, a picture for each format, checked for its size
 * and weight; then closed, and the map must be as it was. Returns the report and whether all passed.
 */
async function pictureCheck(page, opener, formats, shot) {
  const mapState = () =>
    page.evaluate(() => {
      const m = window.__snowmap.map;
      return JSON.stringify([m.getContainer().getAttribute('style') || null, m.getPixelRatio(), m.getZoom().toFixed(3), m.getMinZoom()]);
    });
  // Start from a still camera, as the capture does: it waits for a move to end (the flight to a
  // new track, to the position from "Where am I") and puts back the camera that move ended at.
  const still = () => page.waitForFunction(() => !window.__snowmap.map.isMoving(), null, { timeout: 60_000, polling: 250 });
  await still();
  await page.waitForTimeout(1000);
  await still();
  const before = await mapState();
  await page.click(opener);
  const parts = [];
  let ok = true;
  for (const [i, format] of formats.entries()) {
    // A format chip starts a new picture at once (the preview turns to "loading" in the click).
    if (i) await page.click(`.picture-sheet [data-format="${format}"]`);
    const t0 = Date.now();
    const state = await page
      .waitForFunction(
        () => {
          const s = document.querySelector('.ps-preview')?.dataset.state;
          return s === 'ready' || s === 'error' ? s : null;
        },
        null,
        { timeout: PICTURE_WAIT_MS, polling: 500 },
      )
      .then((h) => h.jsonValue(), () => 'timeout');
    if (state !== 'ready') {
      ok = false;
      const status = await page.textContent('.ps-status').catch(() => '');
      parts.push(`${format} FAILED (${state}${status ? `: ${status.trim()}` : ''})`);
      continue;
    }
    const pic = await page.evaluate(async () => {
      const img = document.querySelector('.ps-preview img');
      await img.decode();
      const blob = await (await fetch(img.src)).blob();
      return { w: img.naturalWidth, h: img.naturalHeight, kb: Math.round(blob.size / 1024), type: blob.type };
    });
    const [w, h] = PICTURE_SIZES[format];
    const good = pic.w === w && pic.h === h && pic.type === 'image/jpeg' && pic.kb >= PICTURE_MIN_KB;
    if (!good) ok = false;
    parts.push(`${format} ${pic.w}×${pic.h} ${pic.kb} KB ${Math.round((Date.now() - t0) / 1000)} s${good ? '' : ' FAILED'}`);
    if (i === 0 && shot) await page.screenshot({ path: shot, timeout: SHOT_TIMEOUT_MS });
  }
  await page.keyboard.press('Escape');
  const closed = (await page.$('.picture-sheet')) === null;
  const after = await mapState();
  if (!closed || after !== before) {
    ok = false;
    parts.push(`map not put back (${before} -> ${after}${closed ? '' : ', sheet still open'})`);
  }
  return { text: parts.join(', '), ok };
}

const server = await preview({ preview: { port: 4174, strictPort: true }, logLevel: 'silent' });
const url = 'http://localhost:4174/';
const readyLimitMs = Number(process.env.SMOKE_READY_LIMIT_MS) || 5000;
// Open-Meteo limits are per IP, and CI and sandbox IPs are shared, so the live API often answers 429.
// By default the point forecast is answered from a saved response: the request still goes out from the
// app (and is checked against the allowed hosts), it just never reaches Open-Meteo.
const liveForecast = process.env.SMOKE_LIVE_FORECAST === '1';
const forecastFixture = liveForecast ? null : await readFile('fixtures/open-meteo/forecast-bolzano-7d.json', 'utf8');

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: [
    ...(process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`, '--proxy-bypass-list=localhost;127.0.0.1'] : []),
   '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const profiles = [
  // Desktop also checks "Where am I", with a position near Bolzano and the permission granted.
  {
    name: 'desktop',
    context: { viewport: { width: 1440, height: 900 }, geolocation: { latitude: 46.62, longitude: 11.45, accuracy: 30 }, permissions: ['geolocation'] },
  },
  { name: 'phone', context: { ...devices['Pixel 7'] } },
];

let failed = false;
for (const profile of profiles) {
  const context = await browser.newContext({ ...profile.context, ignoreHTTPSErrors: true });
  const page = await context.newPage();
  const errors = [];
  // Warnings are listed for a person to read. MapLibre logs a style it rejects (a bad paint
  // expression, a layer it could not add) as a warning, which main.ts prefixes with "Map error:";
  // those fail the run, since a whole layer can be missing without a single console error (#79).
  const warnings = [];
  const onConsole = (m) => {
    if (m.type() === 'error') errors.push(m.text());
    else if (m.type() === 'warning') warnings.push(m.text());
  };
  const external = new Set();
  page.on('console', onConsole);
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('request', (r) => {
    const host = new URL(r.url()).host;
    if (host && !host.startsWith('localhost')) external.add(host);
  });
  let forecastRequests = 0;
  if (forecastFixture) {
    await context.route('https://api.open-meteo.com/v1/forecast?*', (route) => {
      forecastRequests++;
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: forecastFixture });
    });
  }

  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.mapReadyMs, null, { timeout: 90_000 });
  const readyMs = Date.now() - t0;
  const readyInPage = Number(await page.evaluate(() => document.body.dataset.mapReadyMs));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(outDir, `${profile.name}-start.png`), timeout: SHOT_TIMEOUT_MS });

  // Rotate for 3 s and count animation frames.
  const fps = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const { map } = window.__snowmap;
        let frames = 0;
        const count = () => frames++;
        map.on('render', count);
        map.easeTo({ bearing: map.getBearing() + 90, pitch: 65, duration: 3000 });
        setTimeout(() => {
          map.off('render', count);
          resolve(frames / 3);
        }, 3000);
      }),
  );

  // Click a station with snow data, then a terrain point, and check the panels fill.
  await page.evaluate(() => window.__snowmap.map.jumpTo({ center: [11.69, 46.51], zoom: 11, pitch: 50, bearing: 0 }));
  await page.waitForFunction(() => window.__snowmap.map.loaded(), null, { timeout: 90_000 });
  const stationPoint = await page.evaluate(() => {
    const { map } = window.__snowmap;
    // Pick a snow station that is not covered by a panel.
    // Map coordinates are relative to the map, which starts right of the sidebar on desktop.
    const box = map.getContainer().getBoundingClientRect();
    for (const f of map.queryRenderedFeatures({ layers: ['stations'] })) {
      if (f.properties.hasSnow !== 1) continue;
      const p = map.project(f.geometry.coordinates);
      const x = p.x + box.left;
      const y = p.y + box.top;
      if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') return { x, y };
    }
    return null;
  });
  let stationOk = false;
  if (stationPoint) {
    await page.mouse.click(stationPoint.x, stationPoint.y);
    stationOk = await page
      .waitForFunction(() => document.querySelector('#details-body')?.textContent?.includes('Snow depth'), null, PANEL_WAIT)
      .then(() => true, () => false);
    await page.screenshot({ path: path.join(outDir, `${profile.name}-station.png`), timeout: SHOT_TIMEOUT_MS });
  }

  // Close the station (on a phone this lowers the sheet), then tap the terrain.
  await page.keyboard.press('Escape');
  const box = page.viewportSize();
  await page.mouse.click(box.width * 0.62, box.height * 0.3);
  const forecastOk = await page
    .waitForSelector('.fc-list', { timeout: 20_000 })
    .then(() => true, () => false);
  // Only with the live API: a 429 shows the error in the panel, which is the intended behaviour, so it is
  // reported but does not fail the run.
  const rateLimited = liveForecast && !forecastOk && /limit|in time/i.test((await page.textContent('#details-body')) ?? '');
  const appErrors = errors.filter((e) => !(rateLimited && e.includes('status of 429')));
  await page.screenshot({ path: path.join(outDir, `${profile.name}-forecast.png`), timeout: SHOT_TIMEOUT_MS });

  // The status line, read now: the shared-link check below opens a second tab, which sends this page
  // to the background, where Chromium stops the animation frames Playwright's lookups wait on.
  const stationsText = await page.evaluate(
    () => `stations: ${document.getElementById('stations-count').textContent}, data age: ${[...document.querySelectorAll('#data-age .age')].map((b) => b.getAttribute('aria-label')).join('; ')}`,
  );
  // V3 (desktop): the timeline (a past day, forecast playback), and a shared link that restores the view.
  let v3 = '';
  let v3Failed = false;
  let picture = '';
  let pictureFailed = false;
  if (profile.name === 'desktop') {
    await page.keyboard.press('Escape');
    const dayOk = await page.evaluate(async () => {
      const first = document.querySelector('#days .day');
      if (!first || first.getAttribute('aria-label').endsWith(', now') || first.classList.contains('fc')) return 'no history (only today)';
      first.click();
      const note = document.getElementById('day-note');
      for (let i = 0; i < 50 && !/as of|only snow|no data/i.test(note.textContent); i++) await new Promise((r) => setTimeout(r, 100));
      const ok = /as of|only snow|no data/i.test(note.textContent) && document.getElementById('day-badge').textContent === 'Past';
      document.getElementById('day-back').click();
      return ok ? 'OK' : 'FAILED';
    });
    const forecastAnim = await page.evaluate(async () => {
      const play = document.getElementById('forecast-play');
      if (play.disabled) return 'unavailable';
      const timeline = document.getElementById('timeline');
      const before = timeline.dataset.frame;
      play.click();
      await new Promise((r) => setTimeout(r, 2000));
      const moved = timeline.dataset.frame !== before && document.getElementById('toggle-forecast').checked;
      play.click(); // pause: software GL re-renders the 3D view per frame
      return moved ? 'OK' : 'FAILED';
    });
    // Via ferratas: switch the layer on over the Sella group and open a route's panel.
    await page.evaluate(() => {
      window.__snowmap.map.jumpTo({ center: [11.815, 46.525], zoom: 12.6, pitch: 50, bearing: 150 });
      document.getElementById('toggle-ferratas').click();
    });
    const ferrataPoint = await page
      .waitForFunction(
        () => {
          const { map } = window.__snowmap;
          const box = map.getContainer().getBoundingClientRect();
          for (const f of map.queryRenderedFeatures({ layers: ['ferrata-hit'] })) {
            const coords = f.geometry.type === 'LineString' ? f.geometry.coordinates : f.geometry.coordinates.flat();
            for (const c of coords) {
              const p = map.project(c);
              const hit = map.queryRenderedFeatures([p.x, p.y], { layers: ['ferrata-hit'] }).length;
              if (hit && document.elementFromPoint(p.x + box.left, p.y + box.top)?.tagName === 'CANVAS') return { x: p.x + box.left, y: p.y + box.top };
            }
          }
          return null;
        },
        null,
        { timeout: 60_000, polling: 1000 },
      )
      .then((h) => h.jsonValue(), () => null);
    let ferrata = 'FAILED (no route drawn)';
    if (ferrataPoint) {
      await page.mouse.click(ferrataPoint.x, ferrataPoint.y);
      ferrata = await page
        .waitForFunction(() => document.querySelector('#details-body')?.textContent?.includes('Mapped length'), null, PANEL_WAIT)
        .then(
          () => 'OK',
          // What the click hit and what the panel shows instead, to tell a slow panel from a wrong one.
          () =>
            page.evaluate(([x, y]) => {
              const { map } = window.__snowmap;
              const box = map.getContainer().getBoundingClientRect();
              const hit = map.queryRenderedFeatures([x - box.left, y - box.top]).map((f) => f.layer.id).slice(0, 5).join(', ');
              const title = document.getElementById('details-title')?.textContent ?? '';
              return `FAILED (no panel; under the click: ${document.elementFromPoint(x, y)?.className || '?'}, layers ${hit || 'none'}; panel: "${title}", tab ${document.getElementById('panel').dataset.tab})`;
            }, [ferrataPoint.x, ferrataPoint.y]),
        );
    }
    await page.screenshot({ path: path.join(outDir, 'desktop-v3.png'), timeout: SHOT_TIMEOUT_MS });
    // Winter sports: switch the layer on over Val Gardena and open a lift's panel.
    await page.evaluate(() => {
      document.getElementById('details-close')?.click();
      window.__snowmap.map.jumpTo({ center: [11.76, 46.545], zoom: 12.8, pitch: 50, bearing: 20 });
      document.getElementById('toggle-winter').click();
    });
    const liftPoint = await page
      .waitForFunction(
        () => {
          const { map } = window.__snowmap;
          const box = map.getContainer().getBoundingClientRect();
          for (const f of map.queryRenderedFeatures({ layers: ['winter-hit'] })) {
            if (f.properties.kind !== 'lift' || f.geometry.type !== 'LineString') continue;
            const c = f.geometry.coordinates;
            const p = map.project([(c[0][0] + c.at(-1)[0]) / 2, (c[0][1] + c.at(-1)[1]) / 2]);
            const hit = map.queryRenderedFeatures([p.x, p.y], { layers: ['winter-hit'] })[0];
            if (hit?.properties.kind === 'lift' && document.elementFromPoint(p.x + box.left, p.y + box.top)?.tagName === 'CANVAS') return { x: p.x + box.left, y: p.y + box.top };
          }
          return null;
        },
        null,
        { timeout: 60_000, polling: 1000 },
      )
      .then((h) => h.jsonValue(), () => null);
    let winter = 'FAILED (no lift drawn)';
    if (liftPoint) {
      await page.mouse.click(liftPoint.x, liftPoint.y);
      winter = await page
        .waitForFunction(() => document.querySelector('#details-body')?.textContent?.includes('Top station'), null, PANEL_WAIT)
        .then(() => 'OK', () => 'FAILED (no panel)');
    }
    await page.screenshot({ path: path.join(outDir, 'desktop-winter.png'), timeout: SHOT_TIMEOUT_MS });
    // With via ferratas and winter sports on, the flat layers still share one texture per terrain
    // tile (web/src/drape.ts); each extra one cost phones about 21 MB a tile, and the tab (#55).
    // Reads MapLibre's render-to-texture stacks, an internal of the last frame.
    const stacks = await page.evaluate(() => window.__snowmap.map.painter.renderToTexture?._stacks.length ?? 0);
    const drape = stacks === 1 ? 'OK' : `FAILED (${stacks} textures per terrain tile)`;
    await page.waitForTimeout(500);
    const hash = await page.evaluate(() => window.location.hash);
    const shared = await context.newPage();
    shared.on('pageerror', (e) => errors.push(`pageerror (shared link): ${e.message}`));
    shared.on('console', onConsole);
    await shared.goto(`${url}${hash}`, { waitUntil: 'load' });
    await shared.waitForFunction(() => window.__snowmap?.map.loaded(), null, { timeout: 90_000 });
    const restored = await shared.evaluate(() => {
      const m = window.__snowmap.map;
      return {
        zoom: m.getZoom(),
        forecast: document.getElementById('toggle-forecast').checked,
        ferratas: document.getElementById('toggle-ferratas').checked,
        winter: document.getElementById('toggle-winter').checked,
        day: document.querySelector('#days [aria-checked="true"]')?.dataset.date ?? null,
      };
    });
    const linkOk = hash.includes('map=') && Math.abs(restored.zoom - 12.8) < 0.05 && restored.forecast && restored.ferratas && restored.winter;
    await shared.close();
    await page.bringToFront();
    // Where am I: the button finds the position, the dot shows, and a second tap switches it off.
    await page.click('#locate-btn');
    const locate = await page
      .waitForFunction(() => document.getElementById('locate-btn').dataset.state === 'on' && document.querySelector('.maplibregl-user-location-dot'), null, { timeout: 20_000 })
      .then(
        async () => {
          await page.click('#locate-btn');
          return (await page.$eval('#locate-btn', (b) => b.dataset.state)) === 'off' ? 'OK' : 'FAILED (does not switch off)';
        },
        () => 'FAILED (no position)',
      );
    v3 = `timeline day ${dayOk}, forecast animation ${forecastAnim}, via ferratas ${ferrata}, winter sports ${winter}, draped layers ${drape}, shared link ${linkOk ? 'OK' : `FAILED (${hash} -> ${JSON.stringify(restored)})`}, where am I ${locate}`;
    if (dayOk === 'FAILED' || forecastAnim === 'FAILED' || ferrata !== 'OK' || winter !== 'OK' || drape !== 'OK' || !linkOk || locate !== 'OK') v3Failed = true;

    // Share picture: the view from the share button (every format with SMOKE_PICTURES=all), then
    // with all a track picture from the track panel.
    if (pictureMode !== 'off') {
      const formats = pictureMode === 'all' ? Object.keys(PICTURE_SIZES) : ['portrait'];
      const views = await pictureCheck(page, '.brand [data-share]', formats, path.join(outDir, 'desktop-picture.png'));
      picture = `view ${views.text}`;
      if (!views.ok) pictureFailed = true;
    }
    if (pictureMode === 'all') {
      await page.evaluate(async (text) => {
        await window.__snowmap.gpx.load(text, 'tour.gpx');
      }, await readFile('fixtures/gpx/track-ele.gpx', 'utf8'));
      const trackPanel = await page.waitForSelector('[data-picture="track"]', { timeout: 20_000 }).then(() => true, () => false);
      const tracks = trackPanel ? await pictureCheck(page, '[data-picture="track"]', ['portrait'], path.join(outDir, 'desktop-picture-track.png')) : { text: 'FAILED (no "Picture of this track")', ok: false };
      await page.evaluate(() => window.__snowmap.gpx.remove());
      picture += `; track ${tracks.text}`;
      if (!tracks.ok) pictureFailed = true;
    }
  }

  // The phone's share picture: the sheet over the whole screen, from the round share button.
  if (profile.name === 'phone' && pictureMode === 'all') {
    const phonePicture = await pictureCheck(page, '.map-buttons [data-share]', ['portrait'], path.join(outDir, 'phone-picture.png'));
    picture = `view ${phonePicture.text}`;
    if (!phonePicture.ok) pictureFailed = true;
  }

  // Without WebGL 2 the map cannot start: the start screen says so instead of an empty page (#70).
  let startScreen = '';
  if (profile.name === 'desktop') {
    const noGl = await context.newPage();
    await noGl.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        return type === 'webgl2' ? null : get.call(this, type, ...rest);
      };
    });
    await noGl.goto(url, { waitUntil: 'load' });
    startScreen = await noGl
      .waitForFunction(() => document.getElementById('start-error')?.dataset.problem === 'webgl' && !document.getElementById('start-error').hidden, null, { timeout: 10_000 })
      .then(() => 'OK', () => 'FAILED');
    await noGl.close();
    if (startScreen !== 'OK') v3Failed = true;
  }

  console.log(
    `${profile.name}: map ready ${readyMs} ms (in-page ${readyInPage} ms), ~${fps.toFixed(0)} fps while rotating (software GL), ` +
      `station panel ${stationOk ? 'OK' : 'FAILED'}, forecast ${forecastOk ? 'OK' : rateLimited ? 'RATE-LIMITED by Open-Meteo (error shown in panel)' : 'FAILED'}` +
      (liveForecast ? ' (live Open-Meteo)' : ` (fixture, ${forecastRequests} request${forecastRequests === 1 ? '' : 's'})`),
  );
  console.log(`  ${stationsText}`);
  if (v3) console.log(`  ${v3}, start screen without WebGL ${startScreen}`);
  if (picture) console.log(`  share picture: ${picture}`);
  else if (profile.name === 'desktop') console.log(`  share picture: off (SMOKE_PICTURES=${pictureMode})`);
  console.log(`  external hosts: ${[...external].sort().join(', ')}`);
  console.log(`  console errors: ${errors.length ? errors.join(' | ') : 'none'}`);
  // Reading a frame back for the share picture makes software GL log "GPU stall due to ReadPixels":
  // a note about speed from the driver, not about the app.
  const listed = [...new Set(warnings)].filter((w) => !/GL Driver Message .*GPU stall due to ReadPixels/.test(w));
  console.log(`  console warnings: ${listed.length ? listed.join(' | ') : 'none'}`);
  const mapErrors = warnings.filter((w) => w.startsWith('Map error:'));
  const allowed = ['tiles.mapterhorn.com', 'api.open-meteo.com'];
  const disallowed = [...external].filter((h) => !allowed.includes(h));
  if (disallowed.length) console.log(`  DISALLOWED external hosts: ${disallowed.join(', ')}`);
  const problems = [
    appErrors.length && 'console errors',
    mapErrors.length && 'MapLibre "Map error" warnings',
    !(forecastOk || rateLimited) && 'forecast panel',
    !stationOk && 'station panel',
    v3Failed && 'desktop checks (timeline, ferratas, shared link, where am I, start screen)',
    pictureFailed && 'share picture',
    disallowed.length && 'disallowed hosts',
    readyMs > readyLimitMs && `map ready > ${readyLimitMs} ms`,
  ].filter(Boolean);
  if (problems.length) {
    console.log(`  FAIL: ${problems.join(', ')}`);
    failed = true;
  }
  await context.close();
}

// The not-found page (dist/404.html, served by GitHub Pages for any unknown address): it loads
// nothing from other hosts, and its link leads to the site.
{
  const context = await browser.newContext();
  const page = await context.newPage();
  const requested = [];
  page.on('request', (r) => requested.push(r.url()));
  const res = await page.goto(`${url}404.html`, { waitUntil: 'load' });
  const text = await page.textContent('h2').catch(() => '');
  const href = await page.getAttribute('#to-map', 'href').catch(() => '');
  const others = requested.filter((u) => !u.startsWith(url));
  const ok = res?.ok() && /does not exist/.test(text ?? '') && /^https:\/\/\S+\/$/.test(href ?? '') && !others.length;
  console.log(`not-found page: ${ok ? 'OK' : `FAILED (status ${res?.status()}, "${text}", link ${href}, other hosts: ${others.join(', ') || 'none'})`}`);
  if (!ok) failed = true;
  await context.close();
}

await browser.close();
await new Promise((r) => server.httpServer.close(r));
console.log(`screenshots in ${outDir}`);
process.exitCode = failed ? 1 : 0;
