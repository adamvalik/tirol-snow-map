# Share picture – concept

Nov 3, 2026, reworked Nov 13 after mock-ups and a capture spike. Part of the [roadmap](../roadmap.md). The open decisions and the work are in the [share picture issue](https://github.com/adamvalik/tirol-snow-map/issues/31).

## What changed since the first design (Nov 3)

The first design is still the base. Working it through with real captures changed these points:

| Topic | Nov 3 | Now | Why |
| --- | --- | --- | --- |
| Main use | The current view | **Your track first**, the view second | The GPX track is built ([`gpx-api.md`](gpx-api.md)). "After a tour, into Strava" is the case the picture exists for |
| Rendering | A second, hidden MapLibre map | **The visible map, resized behind the sheet** | Spike (below): sharp at every size, every layer comes along, no second WebGL context, no tile refetch |
| Default format | 4:5, 1080 × 1350 | **3:4, 1080 × 1440** | Instagram's feed and profile grid are 3:4 since 2025; a 4:5 picture loses 34 px on each side in the grid |
| Frame styles | Minimal or Poster, light and dark picked automatically | **One frame per format, no style picker**: Poster for portrait, story and square, a Minimal card for wide | Mock-ups below. Fewer choices; a light sky band and a dark scrim are always readable, so no brightness detection |
| QR code | Always, on by default | **Off by default except on Wide**, and a shorter link | A QR on a phone screen can rarely be scanned; the link is copied at share time instead |
| Labels in the picture | As on the map | **Summits only** | Town, road and water names through the frame are noise |
| Attribution | OSM, Mapterhorn, Copernicus | **Plus Open-Meteo (CC BY 4.0) and the station sources**, built from the layers shown | Every source in the picture needs credit |
| New | | Tour date from the GPX file, "hide start and end", picture links, the elevation profile with snow along it | Below |

## Goal

One tap turns a tour or a view into a picture that looks good as a Strava activity photo, an Instagram post or story, or a chat message, and that brings people back: the address is on it, and the link to the same view is copied when you share.

**Success looks like:** back from a tour, you load the GPX file, tap the camera, and the track on the snow is in the Strava activity in under 30 seconds. A friend who sees it knows the place, the numbers and the snow on that day, and finds the app from the address on it.

## Mock-ups

Rendered by [`scripts/share-mockups.mjs`](../../scripts/share-mockups.mjs) from the built app with the fixture data (October 2026, so little snow; the views use the forecast's new snow). The map parts are real captures made as the app would make them, the frames are HTML with the app's font. The snow along the track is illustrative: the fixtures have no satellite day.

![All mock-ups](share-snapshot/overview.jpg)

| Track, Poster, 3:4 (recommended) | Track, Minimal, 3:4 |
| --- | --- |
| ![Track, Poster](share-snapshot/track-poster-3x4.jpg) | ![Track, Minimal](share-snapshot/track-minimal-3x4.jpg) |

| View, Poster, 9:16 story | Same, Instagram's covered zones marked |
| --- | --- |
| ![Story](share-snapshot/view-poster-story.jpg) | ![Story with safe zones](share-snapshot/view-poster-story-safe-zones.jpg) |

| Island, Poster, 1:1 | View, Minimal card, 16:9, with QR |
| --- | --- |
| ![Island](share-snapshot/island-poster-1x1.jpg) | ![Wide](share-snapshot/view-minimal-wide.jpg) |

[`view-poster-4x5-grid-crop.jpg`](share-snapshot/view-poster-4x5-grid-crop.jpg) shows the strips the 3:4 grid cuts from a 4:5 picture.

What the mock-ups taught:

- **Poster beats Minimal.** The white bar takes a sixth of the picture and makes it look like an app screenshot. The poster keeps the map edge to edge and reads at thumbnail size: the title in the sky, the numbers big on the scrim. The Minimal look is still right for Wide, as a floating card, because a 16:9 picture is looked at on a large screen.
- **The camera depends on the frame.** The track has to sit in the space the frame leaves free (between the title and the numbers), so the frame layout gives the camera its padding. With the Minimal bar the camera comes closer.
- **The elevation profile with the snow along it is the one thing no other app shows.** It gets a row of its own on track pictures.
- **The island is the strongest "South Tyrol" picture.** A block on a plain floor, like a printed relief. It is the natural Square default when the whole area is in view, and a candidate look for the link preview.
- **Bilingual labels are long** ("Wilde Kreuzspitze / Picco della Croce 3,135 m"). Summits only keeps them few. The title uses one name, editable.

## Two kinds of picture

**Track picture** (when a GPX track is loaded; the default then):

- **Camera**: fits the track in the frame's free box, tilted 58–60°, looking along it (the start-to-end bearing `viewBearing` already gives; for a loop, towards the farthest point). The fit has to be terrain-aware, see "How the capture works". One "Adjust view" step lets you rotate or zoom before export; the frame then keeps your camera.
- **Title**: the track name, editable. **Subline**: activity type and date from the file ("Hike, Sun 18 Oct 2026"), then the date of the snow shown ("snow seen 16 Oct").
- **Numbers**: distance, climb, highest point and share on snow, from `ShownTrack.stats` and `gpxSnow()`. Without heights: distance and share on snow only.
- **Profile**: `ShownTrack.profile` with `gpxSnow().points`: white where the satellite saw snow, earth where bare, hatched where it could not see. A legend line under it.
- **Highest point pin** with its height, so the eye finds the summit.
- **Snow on the day of the tour**: GPX files from watches carry times. Read the first `<time>` (a small addition to `parseGpx`), and if that day is in the 14-day timeline, the sheet offers "Show the snow on the day of the tour" and moves the day slider there. Without it, the picture says which day the snow is from, never implying it is the tour day.
- **Hide start and end**: a toggle that trims the first and last 300 m and drops the end dots, as Strava's privacy zones do for a track that starts at home. Off by default (most tours start at a car park), always visible in the sheet.
- The track stays in the browser. The copied link and the QR open the view without it; the sheet says so.

**View picture** (no track):

- **Camera**: the current one. Same ground width as on screen (zoom changes by log2 of export width over screen width), so what you framed stays framed.
- **Title**: nearest major summit or place to the centre (from `summits.json`, then basemap places), editable; "South Tyrol" when the island is in view.
- **Subline**: what and when: "Forecast: new snow by Fri 23 Oct, 06:00", "Snow seen from space, 16 Oct", "Snow depth estimate, 20 Oct".
- **One hero number**, picked by the top snow layer that is on: forecast → most new snow in view; depth estimate → depth at the selected point, else the median in view; snow from space → share of the view under snow; stations only → deepest station in view. Nothing when no snow layer is on.
- **Legend** of that layer only, compact.
- The selected point's pin is a DOM marker, so it is not in the captured map: the frame draws it at the projected position.

## Formats

| Preset | Size | For | Frame | QR default |
| --- | --- | --- | --- | --- |
| **Portrait 3:4** (default) | 1080 × 1440 | Strava activity photo, Instagram feed, WhatsApp | Poster | Off |
| Story 9:16 | 1080 × 1920 | Instagram and WhatsApp stories | Poster, everything inside 250 px from the top and 340 px from the bottom | Off: use the link sticker |
| Square 1:1 | 1080 × 1080 | Anywhere; the island | Poster | Off |
| Wide 16:9 | 1920 × 1080 | Chats on a laptop, slides, wallpaper, the link preview | Minimal card | On |

Strava's own crop for feed photos is not documented. Upload a 3:4 and a 1:1 mock-up to a test activity on both phones before fixing the layout; if the feed crops 3:4, move the numbers up into the centre square.

## The frame

Sizes in pixels of a 1080-wide picture; Wide scales by height.

- **Sky band** at the top: white, 90 % to 0 over about 330 px. At the usual pitch the top of the picture is pale haze, so dark text works; at low pitch the band itself carries it. Title Barlow 700 at 78 px (96 px on stories), subline Barlow 500 at 32 px in `--ink-2`.
- **Scrim** at the bottom: ink `#0c1622`, 0 → 86 % over 470–700 px. Numbers Barlow 700 at 66 px with small uppercase labels; one hero number at 92–118 px.
- **Brand row**: the app icon, the app name, the address. One component reading `APP_NAME` and `ADDRESS` constants, so the name decision (roadmap, Name) changes one line. The name is Cima Map and the address `cimamap.com` (roadmap, Name).
- **Credits**, 16–18 px at 78 % white: one line built from the layers in the picture, plus "Not for avalanche decisions" whenever a snow layer is shown.
- **No middle dots as separators.** Texts are sentences or lists with commas ("Hike, Sun 18 Oct 2026, snow seen 16 Oct"), a colon for a label ("Forecast: new snow by …"), a slash for bilingual names ("Ortler / Ortles", as on the map), and a new line where a comma would make a line too long.
- Margins 72 px left and right, so the 3:4 grid crop and rounded corners in apps never cut text.
- No light or dark variants and no brightness detection: the two bands always give the contrast.

## The link and the QR code

The view link carries every layer and the exaggeration, which makes it long. Measured with the real encoder:

| Link | Characters | QR at level M |
| --- | --- | --- |
| Today's `toHash` for a typical view | 144 | version 8, 49 × 49 modules |
| **Picture link**: only what differs from the defaults (`x` left out at 1.5, default layers left out) plus `&s` | ~103 | version 6, 41 × 41 |
| The same on a short domain | ~72 | version 5, 37 × 37 |

For a code to survive Strava and WhatsApp compression and be scanned off another screen it needs about 3.5 px per module: about 150 px for version 6, a seventh of the picture's width. That is fine in the Wide card and too much for a story. And most people see the picture on the phone they would scan with. So:

- **On share, the picture link is copied** and the toast says "Picture shared. Link copied: paste it in the activity description or as a link sticker." This is the real way back to the app on Strava and Instagram, which usually ignore a `url` shared along with a file.
- **QR on by default only on Wide**, a toggle on the others.
- **Picture links** need `parseHash` to accept a short layer form relative to the defaults. Old links keep working. `&s` replaces `ref=snap` and lets GoatCounter count arrivals from pictures later.
- Encoder: [`uqr`](https://www.npmjs.com/package/uqr) (MIT, about 4 KB gzipped, no dependencies), loaded with the sheet. Not yet in `package.json`.

## The sheet

1. **Camera button** in the panel head next to the share button, and "Picture of this track" in the track panel. On phones the map button gets a second action.
2. A sheet over the map with: a **live preview** (the real picture, scaled), **format** chips (3:4, Story, Square, Wide), **title** text field, toggles for **numbers**, **QR**, and for tracks **hide start and end** and **snow on the tour day** (when there is a time), and **Adjust view** (closes the sheet, the map shows the frame's outline, "Done" returns).
3. **Share** on phones, **Download** on desktop, **Copy image** where the Clipboard API takes images.

Rendering starts as soon as the sheet opens and again after each change (debounced). The Share button is enabled when the picture is ready, and its click calls `navigator.share({ files: [jpeg], title })` before anything else is awaited: browsers allow share only within a few seconds of the tap ("transient activation"), and a render can take longer than that. Clipboard write of the link goes right before the share call; check on iOS that both are allowed from one tap, otherwise offer "Copy link" in the sheet after sharing.

File: JPEG at quality 0.9 (the mock-ups are 150–370 KB; a PNG of terrain is several MB and every platform recompresses anyway), named `snowmap-seiser-alm-schlern-2026-10-18.jpg`.

## How the capture works (spiked Nov 13)

The spike is `scripts/share-mockups.mjs`. It runs the steps below in headless Chromium on the built app:

1. Let the camera settle, as in step 4: a search or a tap on a summit may still be moving it when the sheet opens. Then cover the map with the sheet. Set the map container to `export size / 2` CSS pixels (`position: fixed`) and `map.setPixelRatio(2)`, then `map.resize()`.
2. Adjust the zoom for the size, and lower `minZoom` for the capture: a 540 px wide export of the whole island needs zoom 7, under the app's 7.5.
3. Picture-only styling: hide `gpx-label` (the frame shows the name), the basemap's label layers and the valley and range names (`valleys`), keep the summits; restore afterwards.
4. **Track pictures: the fit.** The track has to fill the frame's free box (between the title and the numbers), seen from the side at pitch 58–60.
   - **Start from a still camera.** Loading a GPX file flies to it (`flyToGpx`, 2.5 s). When the sheet opens right after a load, a fit that starts during that flight is carried off by it. So the capture waits until `!map.isMoving()`, then calls `map.stop()`, before the first `fitBounds`. Wait on `moveend` and `idle`, both with the time limit below.
   - **First guess.** `fitBounds` with the frame's padding, the track's bearing (`viewBearing`), pitch 58 (60 for long tracks is fine too), the zoom limit below as `maxZoom`, and `duration: 0`.
   - **Terrain-aware correction.** `fitBounds` frames the track as if it lay at sea level; a real track on the terrain then lands too small and too high, under the title. Found with a real 19 km loop on the Seiser Alm (1,700–2,650 m, Nov 15). After `idle`, `project` every tenth track point, compare their box with the frame's free box, `panBy` the difference of the centres and change the zoom by log2 of the size ratio (damped by 0.9). Repeat until the centres are within 3 px and the size within 2%, or the zoom is at the limit with the track centred, at most 10 rounds.
   - **The zoom limit is absolute and set by the track's extent.** The free box always spans at least 2.5 km of ground across, or a quarter of the track's extent when that is more. The extent is the diagonal of the track's bounding box: the ground it covers, not the distance walked, so a winding loop does not count as long. As a zoom: `maxZoom = log2(78,271.5 × cos(latitude) × box width / ground)`, with the box width in CSS pixels of the resized map, and never above 14.5 (as in `flyToGpx`). 78,271.5 m is one CSS pixel at zoom 0 in MapLibre's 512 px world.
   - **Why not relative.** The Nov 13 limit, "at most one zoom level closer than `fitBounds`", trusted the sea-level guess, and that guess is worst for long tracks. At pitch 60 a track seen along its length is foreshortened, so it needs a closer zoom than `fitBounds` thinks. Pennes to Campolasta (19 km, north–south, #91): `fitBounds` gave 9.8, the track needed about 11.5, and the relative limit stopped at 10.8 with the track small in the middle. With the absolute limit that track's limit is at least 12.5, so the fit is free to reach 11.5. A short track still keeps its surroundings: a 1 km walk fills less than half the box.
   - **Measured on the mock-ups** (Nov 27, `share-snapshot/captures.json`). The Seiser Alm track, 5.1 km across, Poster 3:4: `fitBounds` 11.29, the fit 12.41 after 6 rounds, limit 13.07. That is already more than one level, so the old limit held back even this short track. As a story: 11.03 to 12.13. The drawn Sarntal line, 16.2 km south to north at pitch 60: `fitBounds` 9.58, the fit 11.03 after 7 rounds, limit 12.37, where the old limit would have stopped at 10.58. In the Minimal frame, whose free box is larger, the Seiser Alm track stops at the limit, 13.07, and keeps its surroundings.
5. Wait for `idle`, then `triggerRepaint()` and in the next `render` event `drawImage` the WebGL canvas into a 2D canvas. Reading inside the render event works without `preserveDrawingBuffer`.
6. Restore size, pixel ratio, min zoom, layers and camera.

**Every wait has a time limit of 60 s**: for the camera to settle, for each `idle` and for the `render` event. Call `triggerRepaint()` before waiting for `idle`, so it comes even when nothing changed since the last frame. One spike capture hung on `idle` until it was killed. When the time runs out, the capture stops, the map is restored (step 6), and the sheet says "The map did not finish loading. Try again." A half-loaded picture is never shared. "Try again" starts the capture afresh; the tiles loaded so far are in the browser cache, so the second try is quicker. In software WebGL behind a proxy (Nov 27) the first `idle` after `fitBounds` sometimes ran out of time while terrain tiles were still loading, and the second try worked. Once, on a long track looking south from Pens, one basemap tile stayed "loading" for minutes with no request open, so `idle` never came at all (#132); without the limit that capture would have hung like the spike's. The phone check has to show that 60 s is plenty on a real GPU (`SHARE_LIMIT_MS` lets the mock-up script wait longer on slow machines).

Results: the canvas came out at exactly 1080 × 1440, 1080 × 1920, 1080 × 1080 and 1920 × 1080, sharp, with terrain, hillshade, relief, forecast, the island cut and the GPX line. In software WebGL (CI-like) a capture took 4–27 s; a phone GPU should be far quicker, which the phone check has to show. On Nov 27, with the basemap and the iterative fit, a track capture took 65–90 s in software WebGL, a view 3–30 s. Terrain tiles at the new size mostly come from the browser cache.

Not seen in the spike, to check while building:

- **iOS Safari**: the read in the render event, and memory at 1080 × 1920 × ratio 2 (fall back to ratio 1.5, then to 1:1 at 810 px if the context is lost).
- **Sun and shade**: cast shadows are a canvas source over the snow grid, and the 3D cabins are extrusions, so both should follow the resize. Neither is a custom layer any more, so the Nov 3 worry about re-adding custom layers is gone.
- **Live location dot** (when built): a DOM marker, so it is left out. Keep it out.
- The forecast animation must be paused during a capture.

Composition in the app: a 2D canvas, the captured map, then the frame drawn with canvas text in Barlow after `document.fonts.ready`. The mock-ups used HTML for speed; the layout numbers above carry over. Keep the layout a pure function (texts, format → boxes and font sizes) so it can be unit-tested and reused for the link preview and a later orbit video.

## Link preview

Shipped in v0.2.1: `scripts/og-image.mjs` renders `dist/og.jpg` (1200 × 630, under 280 KB for WhatsApp) from the default view in the deploy workflow. Once the picture frame exists, give the preview the same look as the Wide picture (or the island poster) by drawing it with the app's own layout function, so the two never drift apart. Not needed for v0.3.0.

## Analytics

`share-picture/<format>` with `track` or `view`, once per share. Whether the QR is on, as a second event, only if the QR question is still open after testing.

## Acceptance

- 3:4 export on a mid-range phone in under 5 seconds, sharp at 1080 px, no UI in the map area, and the visible map back as it was.
- Shares straight into the Strava and Instagram apps from iOS Safari and Android Chrome (manual check, both), and the link is in the clipboard afterwards.
- A track picture shows the four numbers and the profile with snow, and the camera keeps the whole track clear of the title and the numbers. That holds for a long north–south track at pitch 60, a short walk does not become a close-up, and opening the sheet right after a GPX load gives the same picture as opening it later.
- A capture that cannot finish gives up after 60 s, restores the map and says so; it never hangs or shares a half-loaded picture.
- A picture link opens the same camera, layers and day; old links still open.
- Credits for every source in the picture.
- Tests: the layout function (texts fit at every format, numbers chosen by layer, credits by layer), the picture link round trip, the GPX `<time>` read; a smoke test step that exports every format without console errors and checks the size.
