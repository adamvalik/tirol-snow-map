# Share picture – concept

Nov 3, 2026, reworked Nov 13 after mock-ups and a capture spike. Nov 27: the terrain-aware track fit ([#91](https://github.com/adamvalik/tirol-snow-map/issues/91)), dating the snow along a track ([#92](https://github.com/adamvalik/tirol-snow-map/issues/92)) and the four open decisions. Dec 1: where the picture starts, the picture link's form, and the first code. Part of the [roadmap](../roadmap.md). The work is in the [share picture issue](https://github.com/adamvalik/tirol-snow-map/issues/31).

## What changed since the first design (Nov 3)

The first design is still the base. Working it through with real captures changed these points:

| Topic | Nov 3 | Now | Why |
| --- | --- | --- | --- |
| Main use | The current view | **Your track first**, the view second | The GPX track is built ([`gpx-api.md`](gpx-api.md)). "After a tour, into Strava" is the case the picture exists for |
| Rendering | A second, hidden MapLibre map | **The visible map, resized behind the sheet** | Spike (below): sharp at every size, every layer comes along, no second WebGL context, no tile refetch |
| Default format | 4:5, 1080 × 1350 | **3:4, 1080 × 1440** | Instagram's feed and profile grid are 3:4 since 2025; a 4:5 picture loses 34 px on each side in the grid |
| Frame styles | Minimal or Poster, light and dark picked automatically | **One frame per format, no style picker**: Poster for portrait, story and square, a Minimal card for wide | Mock-ups below. Fewer choices; a light sky band and a dark scrim are always readable, so no brightness detection |
| QR code | Always, on by default | **Off by default except on Wide**, and a shorter link | A QR on a phone screen can rarely be scanned; the link is copied at share time instead |
| Date of the snow on a track | "Snow seen 16 Oct", the newest pass | **The passes that saw the track**: a range, a line when earlier passes saw much of it, earlier parts fainter on the profile | Clouds make the snow along a track a patchwork of passes up to two weeks apart (#92) |
| Labels in the picture | As on the map | **Summits only** | Town, road and water names through the frame are noise |
| Attribution | OSM, Mapterhorn, Copernicus | **Plus Open-Meteo (CC BY 4.0) and the station sources**, built from the layers shown | Every source in the picture needs credit |
| New | | Tour date from the GPX file, "hide start and end", picture links, the elevation profile with snow along it | Below |

## Goal

One tap turns a tour or a view into a picture that looks good as a Strava activity photo, an Instagram post or story, or a chat message, and that brings people back: the address is on it, and the link to the same view is copied when you share.

**Success looks like:** back from a tour, you load the GPX file, tap the camera, and the track on the snow is in the Strava activity in under 30 seconds. A friend who sees it knows the place, the numbers and the snow on that day, and finds the app from the address on it.

The three uses that matter most, in order: a **Strava** activity photo, an **Instagram post**, an **Instagram story**. All three are seen on a phone, portrait, often at thumbnail size. Wide and the chat message come after them.

## Decisions (Nov 27)

The four open questions in #31, decided with those three uses in mind. All four keep the recommendation; the reasons are sharper now.

| Question | Decision | Why |
| --- | --- | --- |
| Frame | **Poster for 3:4, story and square; a Minimal card for Wide. No style picker.** | Strava, the Instagram feed and stories are all portrait and seen small. The poster keeps the map edge to edge and the numbers big on the scrim, so it reads as a thumbnail. The white bar of the Minimal frame takes a sixth of a 3:4 picture and looks like a screenshot. Wide is looked at on a large screen, where the floating card works. |
| QR code | **On by default only on Wide**, a toggle on the others | All three main uses are seen on the phone you would scan with. Each has a better way back: the Strava description and the Instagram link sticker take the copied link, and the address is on every picture. On a 3:4 picture a scannable code would take a seventh of the width. The 3:4 mock-ups no longer show one. |
| "Hide start and end" | **Off by default, in the sheet's first row** | Most tours start at a car park, and the approach is part of the tour on Strava. But Strava's privacy zones do not reach a picture: someone whose activities start at home would show it. So the toggle is visible next to the preview without scrolling, and once turned on it stays on for the next picture on that device (local storage only). |
| Story frame | **Everything readable inside Instagram's covered zones**: 250 px from the top, 340 px from the bottom of 1080 × 1920 | Stories are one of the three main uses, and Instagram puts its own bar over the top and the reply field and stickers over the bottom. The map runs edge to edge under the zones; the title, numbers, profile and brand row stay out. On a track story the camera's free box stays out too, so the track never sits under the reply bar. See the track story mock-up. |

Decided on Dec 1, before building:

| Question | Decision | Why |
| --- | --- | --- |
| Where the picture starts | **The share button opens the sheet.** "Copy link" in the sheet keeps the old action; the track panel gets "Picture of this track". No new map control. | The app's rule: remove and group, do not add. The share button is already where people look for sharing, on phones and on desktop. |
| Picture link | **`l=` lists the layers relative to the defaults**, a minus for a default that is off: `l=forecast,-stations`. `layers=` stays the absolute list and wins when a link has both. | A minus inside `layers=` would make `layers=snow` mean two things. A key of its own keeps every old link as it was, and is shorter. |
| Strava's crop | **The 3:4 layout stays.** 3:4 mock-ups posted to Strava looked right. | The check this section asked for. |

## Mock-ups

Rendered by [`scripts/share-mockups.mjs`](../../scripts/share-mockups.mjs) from the built app with the fixture data (October 2026, so little snow; the views use the forecast's new snow). The map parts are real captures made as the app would make them, the frames are HTML with the app's font. The snow along the tracks and the passes that saw it are illustrative: the fixtures have no satellite day. The long track is drawn for the mock-up (the fixtures have no long track): a line up the Sarntal from Sarnthein to Pens, 16 km south to north, with heights from the terrain.

![All mock-ups](share-snapshot/overview.jpg)

| Track, Poster, 3:4 (recommended) | Long north–south track, Poster, 3:4 |
| --- | --- |
| ![Track, Poster](share-snapshot/track-poster-3x4.jpg) | ![Long track, Poster](share-snapshot/track-long-poster-3x4.jpg) |

| Track, Poster, 9:16 story | Same, Instagram's covered zones marked |
| --- | --- |
| ![Track story](share-snapshot/track-poster-story.jpg) | ![Track story with safe zones](share-snapshot/track-poster-story-safe-zones.jpg) |

| View, Poster, 9:16 story | Same, Instagram's covered zones marked |
| --- | --- |
| ![Story](share-snapshot/view-poster-story.jpg) | ![Story with safe zones](share-snapshot/view-poster-story-safe-zones.jpg) |

| Island, Poster, 1:1 | View, Minimal card, 16:9, with QR |
| --- | --- |
| ![Island](share-snapshot/island-poster-1x1.jpg) | ![Wide](share-snapshot/view-minimal-wide.jpg) |

The Minimal frame on a track, for comparison: [`track-minimal-3x4.jpg`](share-snapshot/track-minimal-3x4.jpg).
[`view-poster-4x5-grid-crop.jpg`](share-snapshot/view-poster-4x5-grid-crop.jpg) shows the strips the 3:4 grid cuts from a 4:5 picture.

What the mock-ups taught:

- **Poster beats Minimal.** The white bar takes a sixth of the picture and makes it look like an app screenshot. The poster keeps the map edge to edge and reads at thumbnail size: the title in the sky, the numbers big on the scrim. The Minimal look is still right for Wide, as a floating card, because a 16:9 picture is looked at on a large screen.
- **The camera depends on the frame.** The track has to sit in the space the frame leaves free (between the title and the numbers), so the frame layout gives the camera its padding. With the Minimal bar the camera comes closer.
- **The elevation profile with the snow along it is the one thing no other app shows.** It gets a row of its own on track pictures.
- **The island is the strongest "South Tyrol" picture.** A block on a plain floor, like a printed relief. It is the natural Square default when the whole area is in view, and a candidate look for the link preview.
- **Bilingual labels are long** ("Wilde Kreuzspitze / Picco della Croce 3,135 m"). Summits only keeps them few. The title uses one name, editable.

## Two kinds of picture

**Track picture** (when a GPX track is loaded; the default then):

- **Camera**: fits the track in the frame's free box, tilted 58–60°, looking along it (the start-to-end bearing `viewBearing` already gives; for a loop, towards the farthest point). The fit has to be terrain-aware, and when a ridge hides part of the track the capture turns or lowers the camera, see "How the capture works". One "Adjust view" step lets you rotate or zoom before export; the frame then keeps your camera.
- **Title**: the track name, editable. **Subline**: activity type and date from the file ("Hike, Sun 18 Oct 2026"), then when the snow along the track was seen ("snow seen from space 13–16 Oct"). See "Dating the snow along the track" below.
- **Numbers**: distance, climb, highest point and share on snow, from `ShownTrack.stats` and `gpxSnow()`. Without heights: distance and share on snow only. Without a clear view of any point: no share on snow.
- **Profile**: `ShownTrack.profile` with `gpxSnow().points`: white where the satellite saw snow, earth where bare, hatched where it could not see. Parts seen on an earlier pass than the newest are fainter. A legend line under it, and the pass line when it is needed.
- **Highest point pin** with its height, so the eye finds the summit.
- **Snow on the day of the tour**: GPX files from watches carry times. Read the first `<time>` (a small addition to `parseGpx`), and if that day is in the 14-day timeline, the sheet offers "Show the snow on the day of the tour" and moves the day slider there. Without it, the picture says which day the snow is from, never implying it is the tour day.
- **Hide start and end**: a toggle that trims the first and last 300 m and drops the end dots, as Strava's privacy zones do for a track that starts at home. Off by default (most tours start at a car park), always visible in the sheet.
- The track stays in the browser. The copied link and the QR open the view without it; the sheet says so.

### Dating the snow along the track

The snow from space is a composite: each 250 m cell shows the newest pass that saw it clear, up to 14 days back (`viewAge` in `snow-data.png`, days before the newest pass, 15 for never). Under clouds the cells along one track come from several passes. A real example (#92), Pennes to Campolasta on 21 Nov: 29% of the points seen on 21 Nov, 49% on 18 Nov, 12% on 16 Nov, 6% on 13 Nov, 4% never. "Snow seen 21 Nov" would claim far more than the data shows. So the picture dates the snow by the passes that saw the track:

- **The subline gives the range** from the oldest to the newest pass that saw a point of the track: "snow seen from space 13–21 Nov". One date when a single pass saw every seen point. Across a month end: "28 Oct – 3 Nov". The range ends on the newest pass along the track, which may be older than the newest pass of the composite.
- **The pass line** says how much the newest pass saw, when earlier passes saw more than a tenth of the track. It sits under the profile's legend: "29% of the track seen on the tour day, 67% 3–8 days before." "The tour day" when the newest pass is the day in the GPX file, else its date ("seen on 21 Nov"). When the newest pass saw none of it: "Not seen on 21 Nov, the newest pass. 96% seen 3–8 days before." Shares are of the points in the grid, as the share on snow is, so with the hatched part they add up to 100%.
- **The profile draws earlier passes fainter**: at 55% of the opacity, as the map's cover layer draws views from earlier days (`coverRgba` in `pipeline/src/snow/render.ts`). Both snow and bare ground fade: bare ground seen eight days ago may have snow now. The legend gets "paler: earlier pass" when there is any.
- **No clear view of the track at all**: the subline says "no clear view from space 8–21 Nov" (the composite's oldest to newest pass), the profile is hatched, and the share on snow is left out.

| Along the track | Subline | Pass line |
| --- | --- | --- |
| All seen points from one pass | snow seen from space 21 Nov | – |
| Earlier passes saw a tenth or less | snow seen from space 13–21 Nov | – |
| Earlier passes saw more than a tenth | snow seen from space 13–21 Nov | 29% of the track seen on 21 Nov, 67% 3–8 days before. |
| The newest pass saw none of it | snow seen from space 13–18 Nov | Not seen on 21 Nov, the newest pass. 96% seen 3–8 days before. |
| No clear view anywhere | no clear view from space 8–21 Nov | – |

The words follow the app's rules: they say what was seen from space and when, never whether the snow is good, enough or safe. The date of the data is always on the picture, as the range or as the "no clear view" span. Avalanches appear only as "Not for avalanche decisions" in the credits; a picture cannot carry a link, so it carries no avalanche content at all, no danger level and no slope angle.

**What is built for this** (#131, Dec 1). `gpxSnow()` gives the view age per point; the shares per pass date follow from it, and the profile needs it per point anyway. The track panel's snow card and profile use them already: `snowPasses` and `snowSeenText` in `web/src/snow.ts` give the range and the pass line in the panel's words. The shape:

```ts
// web/src/snow.ts
/** The summary, each point's state and each point's view age, in the order of `points`. */
export function routeSnowPoints(
  values: Pick<SnowValues, 'at'>,
  points: readonly number[][],
): { route: RouteSnow | null; points: PointSnow[]; ages: (number | null)[] };
// ages[i]: `viewAge` of point i's cell, days before `file.cover.date` (0 = the newest pass);
// null where points[i] is 'unseen' (viewAge 15 or cloud) or null (outside the grid).

// web/src/layers/snow.ts
export interface SnowAlong {
  route: RouteSnow | null;
  points: PointSnow[];
  /** Days before `date` of the pass that saw each point's cell; null where `points[i]` is 'unseen' or null. */
  ages: (number | null)[];
  sensor: 'Sentinel-2' | 'VIIRS' | 'MODIS';
  /** Newest satellite pass in the composite, YYYY-MM-DD. The picture's range is built from `ages`. */
  date: string;
  day: string | null;
  depth: boolean;
}
```

The picture's texts come from `snowDating({ states: along.points, ages: along.ages, date: along.date, oldest, tourDay }) → { snow, line }` in `web/src/picture/texts.ts`, with a unit test for each row of the table, built on `snowPasses`; it adds "the tour day" and the picture's own wording. `oldest`, for the "no clear view" case, is the last entry of `SnowFile.cover.composite`.

**View picture** (no track):

- **Camera**: the current one. Same ground width as on screen (zoom changes by log2 of export width over screen width), so what you framed stays framed.
- **Title**: nearest major summit or place to the centre (from `summits.json`, then basemap places), editable; "South Tyrol" when the island is in view.
- **Subline**: what and when: "Forecast: new snow by Fri 23 Oct, 06:00", "Snow seen from space, 8–16 Oct", "Snow depth estimate, 20 Oct". The snow from space gives the composite's oldest to newest pass: a view's cells come from several passes, as a track's do.
- **One hero number**, picked by the top snow layer that is on: forecast → most new snow in view; depth estimate → depth at the selected point, else the median in view; snow from space → share of the view under snow; stations only → deepest station in view. Nothing when no snow layer is on.
- **Legend** of that layer only, compact.
- The selected point's pin is a DOM marker, so it is not in the captured map: the frame draws it at the projected position.

## Formats

| Preset | Size | For | Frame | QR default |
| --- | --- | --- | --- | --- |
| **Portrait 3:4** (default) | 1080 × 1440 | Strava activity photo, Instagram feed, WhatsApp | Poster | Off |
| Story 9:16 | 1080 × 1920 | Instagram and WhatsApp stories | Poster, everything inside 250 px from the top and 340 px from the bottom; on tracks the camera's free box too | Off: use the link sticker |
| Square 1:1 | 1080 × 1080 | Anywhere; the island | Poster | Off |
| Wide 16:9 | 1920 × 1080 | Chats on a laptop, slides, wallpaper, the link preview | Minimal card | On |

Strava's own crop for feed photos is not documented. 3:4 mock-ups posted to Strava looked right (Dec 1), so the numbers stay at the bottom.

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
- **Picture links** (`pictureHash` in `web/src/viewState.ts`) leave out what the defaults give: `x` at the default height, and the layers as `l=` relative to the defaults (`#map=10.40/46.4700/11.3540/20/60&l=forecast,-stations&day=2026-10-18&s`). Old links keep working. `&s` replaces `ref=snap` and lets GoatCounter count arrivals from pictures later.
- Encoder: [`uqr`](https://www.npmjs.com/package/uqr) 0.1.3 (MIT, about 4 KB gzipped, no dependencies), loaded with the picture code, not with the app. Error correction level M, the modules drawn whole pixels each so the code stays sharp, on a white tile in the Poster.

## The sheet

1. **The share button** (panel head on wider screens, the round map button on phones) opens the sheet, and "Picture of this track" in the track panel opens it on the track. "Copy link" in the sheet copies the view link, as the button did before.
2. A sheet over the map with: a **live preview** (the real picture, scaled), **format** chips (3:4, Story, Square, Wide), **title** text field, toggles for **numbers**, **QR**, and for tracks **hide start and end** and **snow on the tour day** (when there is a time), and **Adjust view** (closes the sheet, the map shows the frame's outline, "Done" returns).
3. **Share** on phones, **Download** on desktop, **Copy image** where the Clipboard API takes images.

The share sheet gets the picture and a text: the title and the picture link. Chats (Messenger, WhatsApp) send it as the message or caption; Instagram, Strava and Photos take only the picture, so the link is also copied. Strava takes a picture only on an existing activity, so there it goes through Photos ("Save image"). Before Dec 3 the share passed the title alone, which Messenger sent without the link.

Rendering starts as soon as the sheet opens and again after each change (debounced). The Share button is enabled when the picture is ready, and its click calls `navigator.share({ files: [jpeg], title })` before anything else is awaited: browsers allow share only within a few seconds of the tap ("transient activation"), and a render can take longer than that. Clipboard write of the link goes right before the share call; check on iOS that both are allowed from one tap, otherwise offer "Copy link" in the sheet after sharing.

File: JPEG at quality 0.9 (the mock-ups are 150–370 KB; a PNG of terrain is several MB and every platform recompresses anyway), named `cimamap-seiser-alm-schlern-2026-10-18.jpg`.

**Built** (Dec 1) in `web/src/picture/sheet.ts`, with the content read from the app in `content.ts`:

- The sheet covers the whole screen with the map's floor colour, so the map resized behind it never shows. On wider screens the preview is on the left and the choices on the right; on phones they stack, with the buttons along the bottom.
- With a track on the map, "Your track" and "This view" choose the kind of picture; the track is the default. Without a track there is no choice.
- "Snow on the day of the tour" is offered only when that day is an earlier day of the timeline; it moves the timeline there, as a tap on that day would.
- "Adjust view" hides everything but the map, and the map itself takes the picture's shape, the largest that fits, at the picture's camera. With a tilted camera the view depends on the map's shape, so an outline over the full map showed something else than the picture; and the map was where it had been before the sheet, not at the picture's camera (found on an iPhone, Dec 3). Done keeps the camera (the capture shows what was in the frame), Cancel puts the map back. A new format drops the adjusted camera, since the frame had the old shape.
- Copy image (a PNG, the type clipboards take) only on computers; on phones the system share sheet does that.
- A new title, the numbers or the QR code switched only repaint the frame when the free box stays the same: the last capture is reused (`render.ts`).
- When the capture runs out of time the preview says "The map did not finish loading." with Try again.
- A view picture's number: the most new snow in view as a snow class (the forecast pictures hold classes, not centimetres), the depth at the selected place or the median in view, the share of the view seen under snow, or the deepest station on the screen; sampled on a 24 × 24 grid over the screen.

## How the capture works (spiked Nov 13)

The spike is `scripts/share-mockups.mjs`. It runs the steps below in headless Chromium on the built app:

1. Let the camera settle, as in step 4: a search or a tap on a summit may still be moving it when the sheet opens. Then cover the map with the sheet. Set the map container to `export size / 2` CSS pixels (`position: fixed`) and `map.setPixelRatio(2)`, then `map.resize()`.
2. Adjust the zoom for the size, and lower `minZoom` for the capture: a 540 px wide export of the whole island needs zoom 7, under the app's 7.5.
3. Picture-only styling: hide `gpx-label` (the frame shows the name), the basemap's label layers and the valley and range names (`valleys`), keep the summits; restore afterwards.
4. **Track pictures: the fit.** The track has to fill the frame's free box (between the title and the numbers), seen from the side at pitch 58–60.
   - **Start from a still camera.** Loading a GPX file flies to it (`flyToGpx`, 2.5 s). When the sheet opens right after a load, a fit that starts during that flight is carried off by it. So the capture waits until `!map.isMoving()`, then calls `map.stop()`, before the first `fitBounds`. Wait on `moveend` and `idle`, both with the time limit below.
   - **First guess.** `fitBounds` with the frame's padding, the track's bearing (`viewBearing`), pitch 58 (60 for long tracks is fine too), the zoom limit below as `maxZoom`, and `duration: 0`.
   - **Terrain-aware correction.** `fitBounds` frames the track as if it lay at sea level; a real track on the terrain then lands too small and too high, under the title. Found with a real 19 km loop on the Seiser Alm (1,700–2,650 m, Nov 15). After `idle`, `project` every tenth track point, compare their box with the frame's free box, `panBy` the difference of the centres and change the zoom by log2 of the size ratio (damped by 0.9). Repeat until the centres are within 3 px and the size within 2%, or the zoom is at the limit with the track centred, at most 10 rounds. In the app (Dec 1) the zoom goes around the middle of the free box, not the map's centre, which sits lower: zooming around the centre moved the track off the middle again. Tilted, a pan also brings the camera nearer or farther, so it changes the size as much as the zoom does: the Seiser Alm track went back and forth between two cameras for all 10 rounds. So when a round overshoots (the vertical offset or the size error changes sign), the next steps are halved, and when the rounds run out the best round's camera is kept. The Seiser Alm track now settles in 2 rounds at 3:4 and in 4 to 6 in the other formats.
   - **The zoom limit is absolute and set by the track's extent.** The free box always spans at least 2.5 km of ground across, or a quarter of the track's extent when that is more. The extent is the diagonal of the track's bounding box: the ground it covers, not the distance walked, so a winding loop does not count as long. As a zoom: `maxZoom = log2(78,271.5 × cos(latitude) × box width / ground)`, with the box width in CSS pixels of the resized map, and never above 14.5 (as in `flyToGpx`). 78,271.5 m is one CSS pixel at zoom 0 in MapLibre's 512 px world.
   - **Why not relative.** The Nov 13 limit, "at most one zoom level closer than `fitBounds`", trusted the sea-level guess, and that guess is worst for long tracks. At pitch 60 a track seen along its length is foreshortened, so it needs a closer zoom than `fitBounds` thinks. Pennes to Campolasta (19 km, north–south, #91): `fitBounds` gave 9.8, the track needed about 11.5, and the relative limit stopped at 10.8 with the track small in the middle. With the absolute limit that track's limit is at least 12.5, so the fit is free to reach 11.5. A short track still keeps its surroundings: a 1 km walk fills less than half the box.
   - **Measured on the mock-ups** (Nov 27, `share-snapshot/captures.json`). The Seiser Alm track, 5.1 km across, Poster 3:4: `fitBounds` 11.29, the fit 12.41 after 6 rounds, limit 13.07. That is already more than one level, so the old limit held back even this short track. As a story: 11.03 to 12.13. The drawn Sarntal line, 16.2 km south to north at pitch 60: `fitBounds` 9.58, the fit 11.03 after 7 rounds, limit 12.37, where the old limit would have stopped at 10.58. Looking along it (16°), a ridge hid the last 18% of it, so the picture now looks 331° (#134, Dec 1): `fitBounds` 9.6, the fit 11.28 after 6 rounds, nothing hidden. In the Minimal frame, whose free box is larger, the Seiser Alm track stops at the limit, 13.07, and keeps its surroundings.
   - **Keep the track in sight** (#134). Looking along the track, the terrain can hide part of it: on a 12 km track to Biwak Mintl (Nov 28), looking 306° at pitch 60, about 1 km of the traverse lay behind a ridge and the line broke in two. Pitch 45 in the same direction showed all of it, and so did north at pitch 50, which also spread the track across the width. So after the fit, check every tenth track point: a straight ray from the camera (`getCameraLngLat()` and `getCameraAltitude()` of the transform, metres above sea level; MapLibre 6 keeps it in `map._camera`, with no public getter) to the point on the terrain is sampled 64 times, and the point counts as hidden when `queryTerrainElevation` is more than 20 m above the ray at any sample. When more than 2% of the points are hidden, try other cameras in groups, nearest to the first one: the direction ±45° at the same pitch; then pitch 50 straight on and ±45°; then ±90° at the same pitch; then pitch 45 straight on and ±45°, and ±90° at pitch 50. Each is judged at the fitted zoom, turned around the ground point in the middle of the free box (`jumpTo` with the frame's padding), after one `idle`: close to where its own fit would end, and far cheaper than fitting each. Judging on the sea-level first guess does not work: that camera is farther away, and from there less is hidden (the Sarntal line looking north: none of the candidates hid anything there, the one kept then hid 18% after its fit). In the first group with a camera that hides 2% or less, keep the one where the track, scaled to fit, fills most of the free box's width, and give only that one the full fit. When none passes, keep the one that hides least; "Adjust view" in the sheet is the way out. The mock-up script does this and logs the cameras it tried in `captures.json`.
5. Wait for `idle`. **No summit label under the frame** (#144, Dec 4): MapLibre places the labels without knowing where the frame draws, so a summit low in the view ended up under a view's big number ("Sas Rigais" under "74%" in a 3:4 view of the Langkofel, "Cima Presanella" under a square picture's number). The layout lists where the frame draws over the map (`drawnBoxes`: the title, the subline, the numbers as far as their texts reach, the profile, the legend, the brand row, the credits and the QR code, or the whole card), each with 16 px around it. `queryRenderedFeatures` on the summits layer in those boxes finds the labels that touch them, and a filter on their names leaves them out. Another label can then take a freed place, so it looks again after `idle`, three rounds at most. The highest point's pin is drawn by the frame, not the map, so it stays. Then `triggerRepaint()` and in the next `render` event `drawImage` the WebGL canvas into a 2D canvas. Reading inside the render event works without `preserveDrawingBuffer`.
6. Restore size, pixel ratio, min zoom, layers, the summits' filter and camera.

**Built** (Dec 1) in `web/src/picture/capture.ts`, with the maths in `camera.ts` (unit-tested against the mock-up's numbers). Beyond the steps above:

- One capture at a time: a new one waits until the one before has put the map back.
- It pauses the forecast and the sun day, if they play, and leaves them paused: a picture shows one frame.
- "Hide start and end" draws the cut track (`trimEnds` in `web/src/gpx.ts`: 300 m off each end, at most a quarter of a short track) without the end dots, and fits the camera to it.
- The ridge check and the fit look at no more than 300 points along a long recorded track.
- It reads the camera's position from MapLibre's `_camera.transform`; without it, in a later MapLibre, the check finds nothing hidden and the first camera stays.
- It gives the positions of the points the frame pins (the highest point, the selected point) on the picture, and the picture's camera.
- `window.__snowmap.picture.capture` runs it from the console and from browser tests.

Checked in the built app in software WebGL (Dec 1), fixture data, no basemap file: every format for the Seiser Alm track and a Dolomites view came out at its exact size, and the map, the labels and the track were back as before every time, after a time-out too. A track capture took 23–53 s, a view 9–13 s. The long Sarntal line, looking along it, hid 10% of the track; the capture turned to 331° (the second camera tried) with nothing hidden, as the mock-up script did.

**Every wait has a time limit of 60 s**: for the camera to settle, for each `idle` and for the `render` event. Call `triggerRepaint()` before waiting for `idle`, so it comes even when nothing changed since the last frame. One spike capture hung on `idle` until it was killed. When the time runs out, the capture stops, the map is restored (step 6), and the sheet says "The map did not finish loading. Try again." A half-loaded picture is never shared. "Try again" starts the capture afresh; the tiles loaded so far are in the browser cache, so the second try is quicker. In software WebGL behind a proxy (Nov 27) the first `idle` after `fitBounds` sometimes ran out of time while terrain tiles were still loading, and the second try worked. Once, on a long track looking south from Pens, one basemap tile stayed "loading" for minutes with no request open, so `idle` never came at all (#132); without the limit that capture would have hung like the spike's. The cause was MapLibre's reload of a failed tile: a read of the basemap file failed once, the basemap retry (`app/basemapRetry.ts`) gave the source a new URL, and MapLibre then waited for an answer to a request it never sent. The retry now marks failed tiles expired first, so they load afresh (Dec 1). The phone check has to show that 60 s is plenty on a real GPU (`SHARE_LIMIT_MS` lets the mock-up script wait longer on slow machines).

Results: the canvas came out at exactly 1080 × 1440, 1080 × 1920, 1080 × 1080 and 1920 × 1080, sharp, with terrain, hillshade, relief, forecast, the island cut and the GPX line. In software WebGL (CI-like) a capture took 4–27 s; a phone GPU should be far quicker, which the phone check has to show. On Nov 27, with the basemap and the iterative fit, a track capture took 65–90 s in software WebGL, a view 3–30 s. Terrain tiles at the new size mostly come from the browser cache.

Not seen in the spike, to check while building:

- **iOS Safari**: the read in the render event, and memory at 1080 × 1920 × ratio 2 (fall back to ratio 1.5, then to 1:1 at 810 px if the context is lost).
- **Sun and shade**: cast shadows are a canvas source over the snow grid, and the 3D cabins are extrusions, so both should follow the resize. Neither is a custom layer any more, so the Nov 3 worry about re-adding custom layers is gone.
- **Live location dot** (when built): a DOM marker, so it is left out. Keep it out.
- The forecast animation must be paused during a capture.

Composition in the app: a 2D canvas, the captured map, then the frame drawn with canvas text in Barlow after `document.fonts.ready`. The mock-ups used HTML for speed; the layout numbers above carry over.

**The layout and the words** (Dec 1) are pure functions in `web/src/picture/`, so they are unit-tested and can be reused for the link preview and a later orbit video:

- `layout.ts`: `pictureLayout(format, content, measure)` gives the boxes and font sizes of every part and the camera's free box. It measures text with the function it is given: canvas `measureText` in the app, an estimate in the tests. A long title gets smaller, down to three quarters, then takes two lines; text past its lines ends in "…". With the QR code on, it sits beside the brand row and the credits.
- `texts.ts`: `snowDating`, the track and view sublines, the activity from the GPX `<type>`, the numbers, the hero number by layer, the credits by layer and the file name.
- `parseGpx` gives the first point time (`time`) and the `<type>` (`activity`). The file's `<metadata><time>` is not used: route planners put the export time there.
- `parts.ts`: the profile as runs of one state each (snow, bare, not seen), earlier passes at 55%; its key, which names only what the profile shows; and a view's legend: the snow classes as a colour bar for new snow, the depth estimate and the stations (no snow left out, as the map leaves it transparent), a key for the snow seen from space (snow, earlier pass, cloud).

**The frame** (`frame.ts`) paints the captured map and then the layout: the sky band and the scrim (a story's scrim lightens again under the reply bar), or the Wide card with a soft shadow; the texts; the numbers with small capitals and thin rules; the profile; the legend; the brand row with the icon; the credits; the QR code; and the pins: the highest point's height in a dark pill, the selected point as the map's own dot. On the white card the profile's snow is the map's light snow blue, since white would vanish. `render.ts` puts it together: it loads Barlow and the icon, lays out, captures into the free box and the QR code at the same time, and paints. The JPEG is quality 0.9.

## Link preview

Shipped in v0.2.1: `scripts/og-image.mjs` renders `dist/og.jpg` (1200 × 630, under 280 KB for WhatsApp) from the default view in the deploy workflow. Once the picture frame exists, give the preview the same look as the Wide picture (or the island poster) by drawing it with the app's own layout function, so the two never drift apart. Not needed for v0.3.0.

## Analytics

`share-picture/<format>` with `track` or `view`, once per share. Whether the QR is on, as a second event, only if the QR question is still open after testing.

## Acceptance

- 3:4 export on a mid-range phone in under 5 seconds, sharp at 1080 px, no UI in the map area, and the visible map back as it was.
- Shares straight into the Strava and Instagram apps from iOS Safari and Android Chrome (manual check, both), and the link is in the clipboard afterwards.
- A track picture shows the four numbers and the profile with snow, and the camera keeps the whole track clear of the title and the numbers, and in sight: when a ridge hides more than 2% of it, another camera is chosen. That holds for a long north–south track at pitch 60, a short walk does not become a close-up, and opening the sheet right after a GPX load gives the same picture as opening it later.
- A track picture dates the snow by the passes that saw the track (the range, and the pass line when earlier passes saw more than a tenth), never by the newest pass alone.
- A capture that cannot finish gives up after 60 s, restores the map and says so; it never hangs or shares a half-loaded picture.
- A picture link opens the same camera, layers and day; old links still open.
- Credits for every source in the picture.
- Tests: the layout function (texts fit at every format, numbers chosen by layer, credits by layer), `snowDating` for each row of its table, the zoom limit for a short and a long track, the order of the cameras tried when the track is hidden, `routeSnowPoints` returning the ages, the picture link round trip, the GPX `<time>` read; a smoke test step that exports every format without console errors and checks the size.

The unit tests are in `web/test/picture.test.ts` and `web/test/pictureCamera.test.ts`. The smoke test (`scripts/smoke.mjs`) drives the sheet as a person would. Every pull request makes one picture: the 3:4 view on desktop from the share button. The whole set (the view in all four formats, a track picture from the track panel, one picture on the phone from the round button) adds about four minutes in software WebGL, so CI runs it only for pull requests into `main`, for pull requests that change the picture code or what the capture depends on, and when started by hand with `share_pictures`; locally `SMOKE_PICTURES=all`. Each picture must have its exact size and be a JPEG of at least 60 KB, and the map must be as before once the sheet closes. In software WebGL (Dec 1) a view took 8–50 s and the track 43–58 s; CI's smoke job has 30 minutes. What only real phones can show (sharing into Strava and Instagram, the time on a phone GPU, iOS Safari's memory) is the phone check of the release.
