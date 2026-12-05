# New: share the map as a picture (v1.1.0)

A one-off post (`docs/social.md`, One-off posts: Releases): the share picture of `v1.1.0`, made with the feature itself. Every map picture in it came out of the live app's own share sheet, as anyone would make it.

- **Format**: carousel, 3:4 (1080 × 1440), 6 slides (`1-cover.jpg` to `6-how.jpg`, in that order), and a story (`story-9x16.jpg`). 3:4 is the share picture's own format for Instagram, so the pictures go in as they are; the square one sits on a 3:4 slide (`5-island.jpg`), as a carousel takes the first slide's shape
- **Post**: Sat 5 Dec 2026, about 18:00, when people are back from the first day of the long weekend. Not Fri 4 Dec: the weekend reel has that slot
- **Made with**: the track picture with `node scripts/social.mjs share --gpx pennes-campolasta.gpx --title "Pennes to Campolasta" --tourday --hide-ends --no-labels`, Fri 4 Dec; the rest rendered again Sat 5 Dec from the 13:40 data with `node scripts/social.mjs share --track-picture social/posts/2026-12-05-share/sheet-track-portrait.jpg --out social/posts/2026-12-05-share`, as 21 Nov had left the 14-day timeline. v1.1.0 live. The track: our own run of Sat 21 Nov from Pennes to Campolasta (COROS file, kept out of git), with the snow on the day of the tour, start and end hidden (it starts in the village), no map labels (a summit name sat under the subtitle, #144): 19.0 km, 1,605 m up, top 2,438 m, 56 % on snow, snow seen from space 13–21 Nov, 28 % of the track seen on the tour day. Snow seen from space 28 Nov to 3 Dec (a clear pass on Thu 3 Dec, 86 % clear). Under snow: Langkofel 77 %, Ortler 78 %, South Tyrol 64 %, the Langkofel story 73 % (a taller view, so another share). The sheet's pictures as it made them are `sheet-*.jpg`
- **Before posting**: if a new clear satellite day comes before Saturday, render again (about 2 minutes) and check the four numbers in the alt text against the pictures
- **Before posting, the track**: "Run" is the activity type from the file; change the file's `<type>` and render again if it should say Hike or Tour

## Caption

```
New in Cima Map: share the map as a picture.

Tap share, pick a format (3:4 for the feed, a story, square for a chat, or wide) and the picture is ready: the mountains in 3D, the snow seen from space, the name of the place and the dates of the data. The pictures in this post were made that way: a run from Pennes to Campolasta with the snow on its day, 21 November, and three views with the snow the satellite saw up to Thursday 3 December.

Load a GPX file and tap "Picture of this track": it adds the distance, the climb, the highest point and the elevation profile with the snow along the way. For Strava, a story after the tour or the group chat. The track stays on your phone.

Also new in version 1.1.0: the map takes shape at once, the snow along a route says which satellite pass saw it, and phones get a tip for adding Cima Map to the home screen.

Free, no account: cimamap.com, link in bio. Send it to the one you tour with.

Not for avalanche decisions: check avalanche.report before you go.

Neu: die Karte als Bild teilen, mit deiner Tour oder dem Ausblick.
Novità: condividi la mappa come immagine, con il tuo giro o la vista.

#südtirol #altoadige #dolomites #skitouring #strava
```

## Alt text

One per slide (Advanced settings, Write alt text).

```
Cover: New in Cima Map. Share the map as a picture. Your tour or the view, ready for Instagram, Strava or a chat. Two pictures made with the app: a run from Pennes to Campolasta with its numbers, and the Langkofel in 3D, white with snow.
```

```
A picture made with the app of a run from Pennes to Campolasta in the Sarntal Alps on Sat 21 Nov 2026: the purple line in 3D over green valleys and snowy ridges, the highest point 2,438 m marked. 19.0 km, 1,605 m up, 56% on snow. An elevation profile below shows where the satellite saw snow and bare ground along the way.
```

```
A picture made with the app: the Langkofel / Sassolungo and the Sella in the Dolomites in 3D, white with the snow seen from space between 28 Nov and 3 Dec, green in the valleys. 77% of the view under snow. Cima Map, cimamap.com.
```

```
A picture made with the app: the Ortler / Ortles and Monte Cevedale in 3D, white with the snow seen from space between 28 Nov and 3 Dec, green forest in the valleys below. 78% of the view under snow.
```

```
Also square, for a chat: South Tyrol as a 3D block, white with the snow seen from space between 28 Nov and 3 Dec, the valleys green. 64% of the view under snow.
```

```
How: 1. Tap share, on the map or "Picture of this track". 2. Pick a format: 3:4, Story, Square or Wide. 3. Share it, or download it on a computer. Free, no account. A track stays on your phone: the picture is made there. Cima Map, cimamap.com.
```

## Settings

- **Music**: optional for a carousel; if you add it, light and calm, instrumental, "acoustic" or "lofi", low volume
- **Location**: South Tyrol (Südtirol), Italy
- **Topics**: Travel, Sports, where offered
- **Pin**: no
- **Tags**: none
- **Share to Facebook**: off

## Story

`story-9x16.jpg`, the share picture in its Story format: its texts already keep out of the zones Instagram covers. The link sticker goes in the empty band under the credits, above the reply bar.

Link sticker, the address:

```
https://cimamap.com/?ref=ig-story
```

Link sticker, its text:

```
Make your own picture
```

## Posted
