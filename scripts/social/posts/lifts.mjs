// lifts: The Map trick series: lifts and slopes in 3D, a short flight over each of a few ski
// areas, each with what is open there. A reel (9:16 MP4).
//   The areas and their lines come from areas.json in the output folder (the app does not know
//   which lifts run). Without it, the script writes an example and stops. The places are in
//   LIFT_PLACES; docs/social.md, "The lifts reel", has how to add one.
// Render --quick first.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { QUICK, SITE, TERRAIN, brand, credit, fly, frame } from '../core.mjs';

export const usage = 'lifts (reads areas.json in the output folder)';

// A start and an end camera for each area (zoom, lat, lon, bearing, pitch, as for capture). The
// camera turns while it zooms in to a lift, so its cabins or chairs show, or out from one to the
// whole area, and tilts towards the app's limit of 75 so the lifts stand up. The app builds the
// lifts in 3D from map zoom 13.3 (14.3 here), with finer cables and carriers from 15.3 (16.3).
// The centre is where the zoom goes: a lift's middle, not its valley station.
const LIFT_PLACES = {
  // In over the Ochsenweide gondola towards the Latemar.
  obereggen: { cams: [[14.8, 46.381, 11.522, 130, 62], [16.2, 46.378, 11.529, 160, 74]] },
  // Out from the Falzeben gondola to the area. Zoom 15.1 at tilt 66 once never settled; a moving
  // camera has not shown it (core.mjs takes the frame after 20 s anyway).
  meran2000: { cams: [[15.9, 46.6725, 11.2495, 50, 72], [14.7, 46.676, 11.258, 80, 62]] },
  // In over the Hubertus gondola, the Latemar behind.
  carezza: { cams: [[14.8, 46.416, 11.588, 105, 62], [16, 46.4055, 11.599, 140, 74]] },
  // Out from the Bamby chair at Compatsch, looking at the Schlern.
  seiseralm: { cams: [[16, 46.5325, 11.636, 205, 74], [14.8, 46.537, 11.640, 235, 64]] },
  // Up the gondola to the Horn, a little closer and steeper; a turn across north is -15 to 10.
  ritten: { cams: [[14.6, 46.594, 11.450, -15, 60], [15.1, 46.598, 11.455, 10, 68]] },
};

const EXAMPLE = {
  title: 'Ski season<br>around Bozen',
  sub: 'Lifts and slopes in 3D',
  areas: [
    { place: 'obereggen', name: 'Obereggen, Latemar', head: 'Open', line: 'since Fri 27 Nov' },
    { place: 'ritten', name: 'Rittner Horn', head: 'Sat 5 Dec', line: 'opens for the long weekend' },
  ],
  source: 'Opening dates from the ski areas, as of 1 Dec. Check before you go.',
};

export async function run({ outDir }) {
  const file = path.join(outDir, 'areas.json');
  if (!existsSync(file)) {
    await mkdir(outDir, { recursive: true });
    await writeFile(file, `${JSON.stringify(EXAMPLE, null, 1)}\n`);
    throw new Error(`No areas.json: wrote an example to ${file}; fill it in and run again`);
  }
  const plan = JSON.parse(await readFile(file, 'utf8'));
  for (const a of plan.areas) if (!LIFT_PLACES[a.place]) throw new Error(`Unknown place ${a.place}; one of ${Object.keys(LIFT_PLACES).join(', ')}`);

  const FPS = QUICK ? 3 : 30;
  // Each area a few seconds; the last one longer, with the address over it.
  const PER = Number(plan.seconds ?? 3.4);
  const HOLD = 2.6;
  const ease = (t) => t - (Math.sin(2 * Math.PI * t) / (2 * Math.PI)) * 0.35;
  const lerp = (a, b, t) => a + (b - a) * t;

  // One flight per area: the page loads once for each, the lifts are built for that view.
  const t0 = Date.now();
  const segs = [];
  for (const [k, a] of plan.areas.entries()) {
    const last = k === plan.areas.length - 1;
    const n = Math.round(FPS * (PER + (last ? HOLD : 0)));
    const [c0, c1] = LIFT_PLACES[a.place].cams;
    const cameras = Array.from({ length: n }, (_, i) => c0.map((v, j) => lerp(v, c1[j], ease(i / (n - 1)))));
    const [, lat, lon] = c0;
    const flight = () => fly({
      hash: `#map=14/${lat}/${lon}/0/60&layers=${plan.layers ?? `snow,winter,${TERRAIN},labels,basemap`}`,
      size: [1080, 1920], cameras, labels: 'summits', textScale: 1.5,
      // The 3D lifts are built when the map stops moving; give the first frame time for them.
      setup: async () => { await new Promise((r) => setTimeout(r, 1500)); },
    });
    // A page that does not load (a slow tile server) is tried once more, so the areas before it
    // are not lost.
    const shots = await flight().catch((e) => {
      if (e.name !== 'TimeoutError') throw e;
      console.log(`${a.place}: ${e.message.split('\n')[0]}, once more`);
      return flight();
    });
    segs.push({ a, shots, last, moveN: Math.round(FPS * PER) });
    console.log(`${a.place}: ${n} frames, ${((Date.now() - t0) / 1000).toFixed(0)} s so far`);
  }

  const liftCredit = credit(`. ${plan.source.replace(/\.$/, '')}`);
  const END = `<div class="title white" style="font-size:64px;margin-bottom:16px">Every lift and slope in 3D</div>
    <div class="dim" style="font-size:34px;margin-bottom:34px">And the snow on each one.</div>${brand(1.25)}`;
  const body = (a) => `<div class="cap" style="font-size:28px;margin-bottom:12px">${a.name}</div>
    <div class="big" style="font-size:${a.head.length > 6 ? 120 : 150}px">${a.head}</div>
    <div class="dim" style="font-size:36px;margin-top:14px">${a.line}</div>`;

  const tmp = path.join(outDir, '.reel');
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp);
  const FADE = Math.max(1, Math.round(FPS * 0.3));
  let i = 0;
  for (const s of segs) {
    for (const [j, shot] of s.shots.entries()) {
      const name = String(i).padStart(4, '0');
      await writeFile(path.join(tmp, `map-${name}.jpg`), Buffer.from(shot.split(',')[1], 'base64'));
      const end = s.last && j >= s.moveN;
      // Each area's text fades in; the first one is there from the start.
      const alpha = end ? Math.min(1, (j - s.moveN + 1) / FADE) : i === 0 ? 1 : Math.min(1, (j + 1) / FADE);
      await frame(path.join(tmp, `ov-${name}.png`), [1080, 1920], `
        <div class="abs sky" style="height:600px"></div>
        <div class="abs" style="left:80px;right:80px;top:250px">
          <div class="title" style="font-size:80px">${plan.title}</div>
          <div class="sub" style="font-size:34px;margin-top:16px">${plan.sub}</div>
        </div>
        <div class="abs scrim" style="height:${end ? 900 : 820}px;background:linear-gradient(rgba(12,22,34,0),rgba(12,22,34,.78) 28%,rgba(12,22,34,.92))"></div>
        <div class="abs" style="left:80px;right:180px;bottom:430px;opacity:${alpha}">${end ? END : body(s.a)}</div>
        <div class="abs dim" style="left:80px;right:180px;bottom:350px;font-size:17px">${liftCredit}</div>`, { transparent: true });
      i++;
    }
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
  const seconds = i / FPS;
  console.log(`made ${path.relative(process.cwd(), reel)} (${seconds.toFixed(1)} s)`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-sseof', '-0.5', '-i', reel, '-frames:v', '1', '-q:v', '3', path.join(outDir, 'reel-end.jpg')]);
  // One frame from the middle of each area, and the end.
  const pick = segs.map((_, k) => Math.round(30 * PER * (k + 0.6)));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', reel, '-vf', `select='${[...pick, Math.round(30 * seconds) - 10].map((n) => `eq(n\\,${n})`).join('+')}',scale=300:-1,tile=${pick.length + 1}x1`, '-frames:v', '1', '-vsync', 'vfr', path.join(outDir, 'reel-sheet.jpg')]);
  await rm(tmp, { recursive: true, force: true });
  await writeFile(path.join(outDir, 'data.json'), `${JSON.stringify({ site: SITE, areas: plan.areas, source: plan.source, seconds: Number(seconds.toFixed(1)) }, null, 1)}\n`);
}
