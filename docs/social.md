# Instagram

The strategy of the [@cimamap](https://www.instagram.com/cimamap/) account, and the source of truth for it: what it posts, how often, why, and how a post is made. Started Nov 24, 2026, with no followers.

## Where things live

| What | Where |
| --- | --- |
| Strategy, series, rules, how a post is made | This file |
| Calendar, ideas, what was posted and how it did | The [tracker](https://claude.ai/artifact/46gg9eDGJTzrsT65PXFsCp), a private dashboard. Sessions read and write it |
| A post's pictures, caption, alt text and settings | `social/posts/<date>-<post>/`, made by `scripts/social.mjs` |
| The script of a post | `scripts/social/posts/<post>.mjs`, one file per post |
| Work on the post scripts | GitHub issues in the `Growth` milestone |

A post idea goes into the tracker, not into this file. A new kind of post that works goes into this file.

## The idea

The account does two jobs at once:

- **It answers the question the app answers**: where is the snow in South Tyrol, and where will it be? With the app's own data on the real terrain, never stock photos or generated landscapes. A dated map of what the satellite saw, what about 330 stations measured and what the forecast says is rarer and more useful than a photo from one slope.
- **It shows the app.** Reels of what the map can do (sun and shade, lifts in 3D, a tour on the terrain, the timeline) make people want to try it themselves. These posts are for views and curiosity, and every one ends on cimamap.com.

Being right matters more than being loud. A viral snow map that turns out wrong costs the trust the app lives on. Posts say "forecast" and give the time it is for. A headline is never the extreme: it says where the snow falls and a typical amount there ("30 to 40 cm on the main ridge by Friday"). The most anywhere, if it is said at all, goes in the caption with its place and height, as "up to" (Dec 9: the first storm reel said up to 71 cm, and the stations measured up to 37 cm). `storm` and `fallen` work the headline out the same way (`scripts/social/typical.mjs`): "where" is the avalanche warning regions with the most new snow, "typical" the middle half of the amounts there (forecast cells above a height for `storm`, stations for `fallen`). The most anywhere is in the post's `data.json` for the caption.

## Until Christmas: try everything

From the launch to Thu 24 Dec 2026 the account tries every series and every kind of post below, at a high pace, and the tracker keeps the numbers. After Christmas the numbers decide which kinds stay, which get more and which go. No follower target: it is an experiment.

| Period | Feed posts | Stories |
| --- | --- | --- |
| To Sun 6 Dec | Every day or every other day, when there is something worth posting | Every day |
| 7 to 24 Dec | 4 to 5 a week | Most days |

- **Reels wherever something moves**: snow building up, the shade going round, the camera along a track or around a summit. Most posts are reels.
- **A carousel** when there is something to read and save (a list of stations, a how-to, a comparison).
- **A picture** for one clear number or one striking view.
- **Never two feed posts on the same day.** A storm or a release takes the slot; the planned post moves to the next free day.
- **No post for the sake of the pace.** A missed day costs less than a wrong map.

## Series

Recurring posts with the same look each time, so people recognise them and come back.

| Series | When | Format | What | Script |
| --- | --- | --- | --- | --- |
| **Weekend snow** | Every Friday, about 17:00 | Reel | Snow now, the forecast to Sunday, the snow line; three numbers that matter | `weekend` |
| **Storm** | When the 3-day forecast has 20 cm or more somewhere | Reel, picture, reel | 1. The forecast building up, as soon as the storm is in the forecast. 2. What fell at the stations, the evening or morning after. 3. Before and after from space, on the first clear day | `storm`, `fallen`; the third by hand |
| **Map trick** | Once a week | Reel | One thing the map does, shown in use. Ends on "Try it: cimamap.com" | A phone recording |
| **Tour** | Every two weeks | Reel or carousel | One of our own GPX tracks on the terrain, with its numbers and the snow along it (see Tours) | `track`; two days with a night at a bivouac, `overnight` |
| **Place** | Once a week | Reel | One mountain group or valley with today's snow, its name in German, Italian and English, location tag on | `place` |

Script names are posts of `scripts/social.mjs` (Making a post). The rest of the week is filled with one-off posts.

Weekend snow sounds and looks the same every Friday, like a weather report on TV:

- **Music**: always the theme of *Panorama* (Česká televize), picked in the app's music library. Not a new track each week.
- **Story**: the reel itself, shared to the story, with the link sticker on it. The script still makes `story-9x16.jpg`, as a spare.

## One-off posts

Ideas that do not belong to a series. Each is tried at least once before Christmas.

| Kind | Format | Examples |
| --- | --- | --- |
| **Facts** | Carousel | The stations on the map (about 330), what each measures and where they stand; the highest station; the deepest snow today; what a brown dot means |
| **Comparisons** | Reel or carousel | Noon on 21 June and 21 December in the same valley; a north face and the south face across from it; the snow line now and two weeks ago |
| **How to** | Reel, phone recording | Check your mountain in 10 seconds; load a GPX file; share the view |
| **From space** | Picture or carousel | The true-colour satellite photo; what "60 m from space" means and why clouds hide the snow |
| **Releases** | Reel or carousel | Every version people can see: the feature shown in use, with the release notes in plain words. The share picture (`v1.1.0`) is made with the feature itself (`share`) |
| **Days** | Reel | The shortest day (21 Dec): where the sun does not reach |

A phone screen recording of the app is a quick reel when a script does not exist yet: open the map, do the thing, end on the address. Instagram ranks it as original content.

**Anything the app shows is material**: the depth estimate, snow from space, stations, the forecast, sun and shade, lifts and slopes in 3D, via ferratas, bivouacs, the true-colour satellite photo, tracks, the timeline of 14 days back and 3 ahead. A snow comparison of summer and winter needs a summer satellite day, which the app does not keep: it takes a one-off fetch of an archived Sentinel-2 scene.

## Tours

Tours are the posts people send to the one they tour with, and the case the share picture is built for. Our own GPX tracks only, until people send theirs.

- **Then and now**: a tour from summer or autumn, shown with today's snow. A comparison, not advice; it works in any weather.
- **What we did**: a winter tour, posted after it is done, with its date: the snow on that day. Never "go there now", and the avalanche line at the end.
- **For later**: a via ferrata or summer route with the snow on it now ("when will it melt?").
- The start and the end near a home or a car park are cut. The GPX file itself is never published.
- After `v1.1.0`, people make their own track pictures. Theirs are posted only with their written consent, best as a collab post with their name.

## Who it is for

- Ski tourers, freeriders, hikers and snowshoers in South Tyrol, North Tyrol and Trentino, who plan the weekend from the snow.
- People who live there and want to know if their valley got snow.
- Visitors planning a trip, often from Germany, Austria, Italy and the Czech Republic.

## What works for a new account in 2026

From Instagram's own statements (Adam Mosseri) and the larger studies of 2026. The exact weights are not public:

- **Reels reach people who do not follow you yet.** Under 1,000 followers they get clearly more reach than pictures or carousels. Watch time decides: short reels watched to the end win.
- **Sends are the strongest signal for new people.** A post sent in a DM ("look, snow on Saturday") is worth more than a like.
- **Carousels get saved.** They do best with people who already follow.
- **Hashtags matter less.** At most five per post. Keywords in the caption and the name field do more: Instagram search reads them.
- **Original content is ranked higher.** Reposts and watermarked videos from other apps are pushed down.
- **Trial reels** (shown to non-followers first) need 1,000 followers. Use them once there.

## Formats

| Format | Size | Rules |
| --- | --- | --- |
| **Reel** | 9:16, 1080 × 1920, 8–15 s | The map already moving and the headline on screen in the first second, no logo intro. One idea per reel. The last frame has the number, the logo and cimamap.com, and is the cover. Silent; music is added in the app |
| **Carousel** | 4:5, 3–7 slides | The first slide says what the rest shows |
| **Picture** | 4:5, 1080 × 1350 | The profile grid shows 3:4, which cuts 34 px from each side, so text stays away from the sides. The API takes no picture narrower than 4:5 |
| **Story** | 9:16 | Each feed post shared to the story the same day, with the link sticker. Polls and quizzes on quiet days |

## How it sounds

- Plain, short, calm English. A first line that says what the picture shows ("30 to 40 cm of new snow on the main ridge by Friday").
- The place names people search: South Tyrol, Südtirol, Alto Adige, and the valley or group (Vinschgau, Dolomites, Ötztal Alps).
- One line in German and one in Italian at the end, for the people who live there.
- At most one emoji, three to five hashtags.
- An en dash (–), never an em dash. No middle dots.
- Ask for a send only when the post is useful to send ("Send it to the one you tour with").
- No "I", "my", "we" or "our" on the pictures or in the captions: the map and the data speak ("Cima Map puts them together", "the map's own estimate").

## The rules

The app's rules hold on Instagram too (`CLAUDE.md`, Rules for the app):

- **Avalanches: link, never assess.** Snow posts end with "Not for avalanche decisions: avalanche.report". No danger levels, no "safe", "good to go" or "perfect conditions". Lots of new snow is news, not an invitation.
- **Nothing personal.** No one's track, location or face without their consent; followers' GPX files never.
- **Credit every source on the picture**: OpenStreetMap, Mapterhorn, Copernicus Sentinel-2, Open-Meteo, the station operators, for the layers shown.
- **Only our own pictures**, or others' with their written consent and their name on the post (a collab post is best).
- **Tracks** follow the rules under Tours. An example route is labelled as one ("an example line"), never shown as a tour someone did.

## Growing from zero

The algorithm does not know the account yet, so the first followers come from people:

- **Comments with substance** on posts of local accounts (tourism boards, huts, guides, ski areas), from the @cimamap account, about the snow on their mountain. Ten minutes a day, by hand: this is the part that cannot be automated.
- **Collab posts.** A mountain guide, a hut, a ski touring school or a photographer posts with us: their photo of the day, our map of the snow around it. The post shows on both profiles.
- **The testers.** The first people who use the app are the first followers; the link in the app's About tab and in the WhatsApp groups brings them.
- **Location tags** on every post (the valley or the summit) and keywords in the caption, so search finds the posts.
- **Every link is counted by its channel**: the bio link is `cimamap.com/ig`, a page that opens the map with `?ref=ig-bio` (`web/public/ig/index.html`), so the bio shows a clean address; the WhatsApp groups get `cimamap.com/wa` (`?ref=wa-erasmus`, `web/public/wa/index.html`); story stickers `?ref=ig-story` (README, Feedback and visit counts). GoatCounter then shows which posts bring visits.

## Measuring

Every Monday, about 15 minutes: the numbers of last week's posts go into the tracker from Instagram's Insights (and later from the API). Per post: views, reach, the share of non-followers, sends, saves and likes. Per week: visits with `ref=ig-*` in GoatCounter and the follower count.

The tracker compares the kinds of posts by sends and saves per 1,000 reach, so a reel with many views and a carousel with few can be weighed fairly. Followers count last: a post with many sends and few likes is a good post. At Christmas this comparison decides what the account posts next.

## Making a post

### Asking a session

Posts are made in a Claude session, so asking well is most of the work. Say which post, for which day, and what it is for; the session renders it, looks at the frames, writes `caption.md` and sends the files to the phone. For example:

- "Make Friday's weekend post." (the `weekend` post, rendered after the 14:00 data)
- "A storm is coming, make the storm reel." (`storm`)
- "Make a Tour reel from `ridge.gpx`, a ski tour, with the snow depth." (`track --gpx ridge.gpx --kind "Ski tour" --depth`)
- "Make the overnighter reel from `day1.gpx` and `day2.gpx`, a night at Biwak Mintl, a wooden hut." (`overnight --gpx day1.gpx --gpx2 day2.gpx --hut-kind wood`)
- "Make a sunset reel over the Dolomites." (`sun --mode sunset`; more under The sun reel)
- "Change the end frame of the track reel: ..." (a change to `scripts/social/posts/track.mjs`; the session renders `--quick` first)

What to give it:

- **A GPX track**: put the file in the repository folder (any name ending in `.gpx`; git ignores it). The app cannot read `~/Downloads` or `~/Desktop` without asking macOS, so a path there often fails. Say what kind of tour it was if the file does not, and the day if it has no timestamps.
- **Feedback on a frame**: a screenshot of the frame and what bothers you is enough; the session changes the script and renders the frame again.

What to check before posting:

- `reel-sheet.jpg`, a few frames side by side, and then the reel itself in playback: the sheet does not show stutter.
- The numbers in the caption against `data.json`, and the day the post says.
- The avalanche line on snow posts.

### The posts

`scripts/social.mjs` renders a post from the live map. Each post is its own file, `scripts/social/posts/<post>.mjs`, with what it makes and its options in the comment at the top; `node scripts/social.mjs` alone lists them.

```sh
npm ci
node scripts/social.mjs storm     # forecast reel (9:16 MP4), cover (4:5) and story (9:16)
node scripts/social.mjs storm --above 2000 --where "On the main ridge"   # the typical amount above a height, the area in our words
node scripts/social.mjs intro     # the carousel that says what the map shows
node scripts/social.mjs sources   # the carousel that says where the data comes from, one source a slide
node scripts/social.mjs stations  # Facts: the stations on the map, how high they stand, what they measure, the dots
node scripts/social.mjs island    # South Tyrol with the snow the satellite saw last
node scripts/social.mjs fallen    # after a storm: the stations with the most new snow in 72 h
node scripts/social.mjs fallen --where "On the main ridge"     # the area in our words instead of the region names
node scripts/social.mjs weekend   # Friday: snow on the ground by height, new snow to Sunday (reel and story)
node scripts/social.mjs track --gpx ridge.gpx --kind Hike   # Tour: a flight along our own GPX track (reel)
node scripts/social.mjs track --gpx ridge.gpx --depth       # the same, with the snow depth along the way
node scripts/social.mjs track --gpx ridge.gpx --sun         # the same, with the sun and shade of the day (slow)
node scripts/social.mjs overnight --gpx day1.gpx --gpx2 day2.gpx   # Tour: two days with a night at a bivouac, with sun and shade (reel)
node scripts/social.mjs sun --mode day --place dolomites       # Map trick: sun and shade from sunrise to sunset (reel)
node scripts/social.mjs sun --mode sunset                      # the last light on the summits; also --mode sunrise
node scripts/social.mjs sun --mode year --place gardena        # true noon from 21 June to 21 December (reel)
node scripts/social.mjs lifts --out social/posts/<date>-lifts  # Map trick: lifts and slopes in 3D over a few ski areas (reel)
node scripts/social.mjs place --place dolomites               # Place: a turn around each mountain group, with the snow now (reel)
node scripts/social.mjs place --place sella --turn 360        # a full orbit around one group
node scripts/social.mjs share     # the share picture's release post: pictures made by the app's own share sheet (carousel and story)
node scripts/social.mjs share --gpx ridge.gpx --tourday       # the same, with a track picture of our own GPX file
```

| Post | Makes | Data | Takes |
| --- | --- | --- | --- |
| `storm` | `reel-9x16.mp4`, `cover-4x5.jpg`, `story-9x16.jpg` | `forecast.json`, and Open-Meteo again for the amounts behind the colours | a few minutes |
| `intro` | `1-cover.jpg` to `6-open.jpg` | the current layers | a minute |
| `sources` | `1-cover.jpg` to `7-together.jpg` | `satellite.json`, `stations.json`, `forecast.json` | a minute |
| `stations` | `1-cover.jpg` to `6-open.jpg` | `stations.json` | two minutes |
| `island` | `island-4x5.jpg` | the last satellite day | a minute |
| `fallen` | `fallen-4x5.jpg`, `story-9x16.jpg` | `stations.json` | a minute |
| `weekend` | `reel-9x16.mp4`, `story-9x16.jpg` | `stations.json`, `forecast.json` | about 12 minutes |
| `track` | `reel-9x16.mp4` | the GPX file, the snow of its day | about 15 minutes |
| `overnight` | `reel-9x16.mp4` | both GPX files, the snow of day 1, the sun and shade the app draws | 1 to 2 hours: every frame waits for the shade |
| `sun` | `reel-9x16.mp4` | the sun and shade the app draws | 30 to 100 minutes: every frame waits for the shade |
| `lifts` | `reel-9x16.mp4` | `areas.json` in the folder, the snow and the winter sports layer | about 40 minutes for five areas |
| `place` | `reel-9x16.mp4` | `stations.json`, the snow from space (`snow.json`) | about 15 minutes for two stops |
| `share` | `1-cover.jpg` to `<n>-how.jpg` (3:4), `story-9x16.jpg` | the share sheet of the live site, with its data | a few minutes |

Every post writes into `social/posts/<date>-<post>/` (`--out` for another folder; `track --depth` into `<date>-track-depth`, `place` into `<date>-place-<place>`, `sun` with a mode other than `day` into `<date>-sun-<mode>`). A reel also leaves `reel-end.jpg` (the last frame, the cover) and `reel-sheet.jpg` (a few frames to check). `data.json` keeps the numbers the post shows and when the data was made, so the caption can be checked against it; the pictures are not kept in git. `caption.md` is written by hand or by the session next to them and is kept, so the folder is the log of what was posted.

Options for every post:

- `--quick` renders a few frames only, to check the camera and the text in a minute.
- `--site URL` renders from another copy of the map, for example `http://localhost:5173/` (`npm run dev`) or the dev preview at `https://cimamap.com/dev/`, to show a change before it is live.
- On a Mac, point `CHROMIUM_PATH` at Chrome (`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`). The reels need `ffmpeg`.
- A flight renders about 2 s a frame, at 30 frames a second. Start a long render with `caffeinate -is` in front, or a Mac that goes to sleep stalls it.

It opens the site in Chromium, captures the bare map canvas as the share picture mock-ups do (`docs/design/share-snapshot.md`) and frames it in the app's font. Numbers and times come from the site's data files, so a post shows the data of the moment it was made. The reels are silent: music is added in the Instagram app, because licensed music cannot be added through the API.

A new post is a new file in `scripts/social/posts/`, named after the post: `node scripts/social.mjs <name>` finds it, so two sessions can each add a post without touching the same file. It exports `usage` (the name and its options, for the list), `run({ outDir })`, which makes the files, and where needed `needs` (options it cannot run without, like `--gpx`) and `variant()` (a suffix for the default folder, like `-depth`). What the posts share is in `scripts/social/core.mjs`: the options, the browser, `capture` and `fly` for the map, `frame` for a picture in the app's font, `brand`, `legend` and `credit`, and the island views. Start from the post that is closest, add a line to the commands and the table above, and render it `--quick`.

### How a flight works

A flight renders every frame of the video at fixed zoom and tilt (only turning and drifting), so the terrain does not pop between detail levels; blended in-between frames read as stutter. It shows the mountain groups, the valleys in German and Italian and the towns over about 13,000 people, larger than on screen.

The weekend reel gives the snow on the ground as the median depth of the stations within 250 m of 1,500, 2,000 and 2,500 m (at least four each), and the new snow as the most anywhere in the forecast to the end of Sunday.

### The track reel

The track reel flies along a GPX track on the snow the satellite saw on the day of the tour (the day slider), over the land cover, so forest, meadows and snow read as a real place. The labels are the groups, the valleys, the summits and the villages near the way.

- **On the way**: the line draws itself behind a dot while the height and the distance count up over an elevation profile coloured by what the satellite saw along the way (snow, bare, not seen).
- **At the end**: the last three seconds hold on the tour's distance, climb, highest point and the share of the way on snow, and the camera eases back so the dot stays in view.
- **The camera** looks along the way the track goes over a long stretch, so switchbacks do not swing it.
- **Privacy**: the first and the last 400 m are cut, and only the line, the heights and the day are read from the file: no times of day, no heart rate. The file stays outside the post folder, and `.gitignore` keeps every `*.gpx` but the test fixtures out of git. The distance, climb and highest point are those of the whole recording.

Options:

| Option | What | Default |
| --- | --- | --- |
| `--gpx FILE` | The track (required) | |
| `--title TEXT` | The title; "A-B" or "A → B" becomes "A to B" | the track's name |
| `--kind TEXT` | Hike, Ski tour, Trail run, Bike ride, Tour | from the file's `<type>` |
| `--date YYYY-MM-DD` | The day, and so the snow, shown | the first timestamp |
| `--trim M` | Metres cut from the start and the end | 400 |
| `--seconds S` | Length of the reel | 14 |
| `--depth` | Add the estimated snow depth (below) | off |
| `--sun` | Add the app's sun and shade and the clock (below); needs a file with times. Seconds default to 18 | off |

`--depth` adds the estimated snow depth of that day: a third number next to the height and the distance, with a thin bar under it that fills to the depth at the dot (smoothed over about 200 m, so it moves rather than jumps between the 250 m cells), the profile gets a white snow cap as thick as the snow along the way, and the end adds the deepest snow. The script reads the depth from the day's data picture on the site, as the app does for a tap, at the same points as the app's snow along the track.

`--sun` adds the app's sun and shade for the time you were at each point, as in the overnight reel: a big clock at the dot from the file's times, the height and the distance next to it, and over them the sunset over a flat horizon (after it "dusk", then "After dark"). The shade goes above the snow cells in the reel's own page, and every frame waits for it, so the render takes about an hour; render `--quick` first and, in a cloud session, the full one in the background. The camera moves evenly along the way, so a long break makes the clock jump. The reel shows the times of day; `data.json` keeps the start, the end, sunrise and sunset. It goes into `<date>-track-sun`.

### The overnight reel

The overnight reel is a Tour reel over two days with a night at a bivouac: the track reel and the sun reel in one. Day 1 flies along the way to the hut on the snow of that day, with the app's sun and shade for the time the file says you were at each point. At the hut the line stops and the camera turns from the way in to the way out while the night goes by. Day 2 goes on from the hut, and the last 3 seconds hold on both days' numbers.

- **The clock** is the time at the dot, from the files' timestamps, and the shade in every frame is the app's own for that minute, set on its sun controls as in the sun reel. The camera moves evenly along the way, so a long break makes the clock jump ahead.
- **The night**: the evening light and the first light get most of the night's frames. The dark hours, while every summit is without the sun and the shade does not change, pass in about a second under the app's night overlay.
- **The hut** is the app's bivouac nearest the end of day 1 (within 500 m), and the only one on the map: its icon and name, drawn above the night overlay so it stays lit. The 3D cabin is a few pixels at the reel's zoom, so the icon is used. `--hut-kind` overrides how the app draws it, for a hut OpenStreetMap does not tag as wood.
- **The shade goes above the snow**: the app draws it under the snow cells, which are 95 % white, so on snow it would hardly show. The reel moves it above them in its own page; the app is not changed.
- **At the bottom**: the day ("Day 1, Sat 28 Nov", then "Night at Biwak Mintl, 2,144 m", then "Day 2"), the big clock, and next to it a label and a number a row: the height and the distance of that day, and at night the hut's last sun and first sun. Under them one profile over both days: day 1, a band for the night in the colours of the sky at the times shown, with the hut on it, and day 2. The profile is coloured by what the satellite saw along the way, as in the track reel.
- **Last sun and first sun** are the app's own for the hut, from its skyline, as its Place tab gives them ("Sunrise, sunset and shade here"): the script opens the hut's panel in a page of its own with a tap on the hut, on day 1 and on day 2. Behind the ridges they can be far from sunset and sunrise over a flat horizon (Biwak Mintl: 16:06 and 09:43 against 16:29 and 07:36). If the panel cannot be read, the night shows the flat-horizon times as Sunset and Sunrise.
- **`--depth`** adds the estimated snow depth as a white cap on the profile, as thick as the snow along the way, as in the track reel, but no number: wind drifts the snow, so on the way it can be far deeper or shallower than the estimate (on the Biwak Mintl overnighter up to a metre against an estimate of 43 cm). The cap shows where there was more and less.
- **At the end**: each day's distance and climb, the highest point, the hut's height and the share of the way on snow, as the satellite saw it.
- **Privacy**: as in the track reel, the first 400 m of day 1 and the last 400 m of day 2 are cut, and nothing at the hut. The reel shows the clock, so it reads the times of day, but no heart rate or anything else, and `data.json` keeps no positions. The distance, climb and highest point are those of the whole recordings.
- **Slow**: every frame waits for the shade as in the sun reel, and the camera moves on, so the finer shade is worked out again for each new place. Render `--quick` first (3 frames a second) and look at `reel-sheet.jpg`: day 1, the evening, the dark, the first light, day 2 and the end. In a cloud session, run the full render in the background.

Options:

| Option | What | Default |
| --- | --- | --- |
| `--gpx FILE` | Day 1, ending at the bivouac (required) | |
| `--gpx2 FILE` | Day 2, starting from it (required) | |
| `--title TEXT` | The title | "<bivouac> Overnighter" |
| `--kind TEXT` | Hike, Ski tour, Tour | from day 1's `<type>`, else Hike. A Coros file says `running` for a hike too, so give `--kind Hike` |
| `--hut-kind KIND` | `wood` or `metal`: how the hut is drawn | as the app draws it |
| `--trim M` | Metres cut from the start of day 1 and the end of day 2 | 400 |
| `--seconds S` | Length of the reel, the end included | 20 |
| `--depth` | Add the estimated snow depth as a cap on the profile, without a number | off |
| `--date`, `--start`, `--start2` | Only for files without times (planned routes): day 1's date and when each day starts, `HH:MM`; the times on the way come from the usual hiking-time rule (DIN 33466) | today, 08:00 |

### The sun reel

The sun reel shows the app's sun and shade on the real terrain: the light moves over one place while a clock runs. It belongs to the Map trick series, and the 21 December Days post is the same reel. Each frame is the shade the app itself draws for that minute: the script moves the app's own sun slider and date, as a person would, and takes the shot once the finer shade is on the map.

The four modes:

| Mode | Shows | Time | Bottom of the frame | Folder |
| --- | --- | --- | --- | --- |
| `day` | The shade sweeping across the ridges | 15 min before sunrise to 20 min after sunset, at an even pace | Clock, the sun's height and direction, a day bar from sunrise to sunset | `<date>-sun` |
| `sunrise` | The first light on the summits, then the slopes | 35 min before to 45 min after sunrise, slowing in the middle | Clock, the sun, sunrise over a flat horizon | `<date>-sun-sunrise` |
| `sunset` | The last light on the summits | 45 min before to 30 min after sunset, slowing in the middle | Clock, the sun, sunset over a flat horizon | `<date>-sun-sunset` |
| `year` | The shade growing towards winter | True noon, 21 June to 21 December of the date's year | Date, the sun's height, a bar from the longest to the shortest day | `<date>-sun-year` |

- **True noon** in `year`: the sun is due south in every frame and only its height changes. A fixed clock time would jump when the clocks change in October.
- **Flat horizon**: sunrise and sunset are those over a flat horizon at the place. The summits see the sun before and after, which is the point of the two slow modes.
- **The camera** holds a place about 15 km across, at a fixed zoom and tilt, and only turns and drifts a little (`How a flight works`). It shows the land cover, the hillshade and the summits, not the snow: the app draws the shade under the snow cells, so a snow layer would hide it.
- **The end**: the last 2.5 s hold on "Any day, any time" ("Any day of the year" in `year`), "The real ridges cast the shade. Try it on your mountain." and the address.
- **The credit** says what the shade leaves out: clear sky, and no trees or buildings in the terrain.

Places (`--place`), each a start and an end camera in `SUN_PLACES` in `scripts/social/posts/sun.mjs`:

| Place | Where | Looks |
| --- | --- | --- |
| `dolomites` | Sella and Langkofel | South-east to south, Marmolada behind |
| `gardena` | Val Gardena / Gröden | South-east, along the valley to Langkofel |
| `ortler` | Ortler, Vinschgau | South, at the Ortler's north side |
| `meran` | Meran / Merano | South-east to south, down the Etsch valley, the Ifinger on the side |

A new place is one more line there: a name and two cameras `[zoom, lat, lon, bearing, pitch]`, zoom as in the other posts (one more than on screen). Keep the zoom at 12 or more, so the app draws its finer shade, and render it `--quick` first. Morning light falls on east faces: a camera that looks west shows a sunrise best.

Options:

| Option | What | Default |
| --- | --- | --- |
| `--mode MODE` | `day`, `sunrise`, `sunset` or `year` | `day` |
| `--place NAME` | `dolomites`, `gardena`, `ortler` or `meran` | `dolomites` |
| `--date YYYY-MM-DD` | The day; for `year`, only its year counts | today |
| `--seconds S` | Length of the reel, the end included | 12 |
| `--layers LIST` | The app's layers, as in a share link | `sun,basemap,hillshade,relief,labels` |

How it waits for the shade, and what to look for in the log:

- **Every frame waits** until the finer shade has been drawn and the page has been quiet for a moment, so a frame never shows the quick, coarser shade of a slider being dragged. When the sun has not moved enough for the app to redraw (the same minute and the same tenth of a degree), or every summit has lost the sun and the app shows the plain night shade, the frame does not wait.
- **The app's 8 s watchdog** turns the shade off for good when the worker is slow. A software-rendered browser, as in a cloud session, can be that slow while it renders, so for the render only the watchdog waits a minute. A shade that still fails stops the render with an error, rather than make a reel without shade.
- **"frame N: no shade drawn"** in the log means a frame waited a minute and nothing came. A few in a row are worth a look at those frames in the reel.
- **It is slow**: about 8 to 18 s a frame in a cloud session, so 30 to 100 minutes for a 12 s reel, depending on how many renders run at once. Render `--quick --seconds 4` first (12 frames, about 3 minutes) and look at `reel-sheet.jpg`, then the full reel. In a cloud session, run the full render in the background.

Asking a session, for example:

- "Make a sunset reel over the Dolomites for today." (`sun --mode sunset`)
- "Make the sun reel for the shortest day in Val Gardena." (`sun --mode day --place gardena --date 2026-12-21`)
- "Show how the shade grows towards winter." (`sun --mode year --place gardena`)
- "Add a place for the Rosengarten at sunset." (a new line in `SUN_PLACES`, rendered `--quick` first)

### The lifts reel

The lifts reel flies over a few ski areas, one after the other, with the app's winter sports layer on the snow (the white `snow` layer): the lifts in 3D, the slopes in their colours. Over each area the camera turns while it zooms in to a lift, so its cabins or chairs show, or out from one to the whole area, tilted up to 74°. Each area gets about 3.4 s and a line at the bottom; the last one holds 2.6 s longer on "Every lift and slope in 3D" and the address. It belongs to the Map trick series, and it is the post for the start of the ski season or a long weekend.

The app does not know which lifts run, so what each area's line says comes from the ski areas themselves and goes in `areas.json` in the post's folder. Without the file, the script writes an example there and stops. The fields:

| Field | What |
| --- | --- |
| `title`, `sub` | The top of every frame (`<br>` breaks a line) |
| `areas` | In order: `place` (a key of `LIFT_PLACES`), `name` (small, above), `head` (large: "Open", "Sat 5 Dec"), `line` (below) |
| `source` | Where the dates come from and when, in the credit: "Opening dates from the ski areas, as of 1 Dec. Check before you go." |
| `seconds` | Seconds per area, optional, 3.4 |
| `layers` | The app's layers, as in a share link, optional; `snow,winter,hillshade,relief,labels,basemap` |

Places, each a start and an end camera in `LIFT_PLACES` in `scripts/social/posts/lifts.mjs`: `obereggen`, `meran2000`, `carezza`, `seiseralm` and `ritten` (Rittner Horn). A new one is one more line: the app builds the lifts in 3D from map zoom 13.3, which is 14.3 here, with the finer cables and the carriers from 16.3; the zoom goes towards the camera's centre, so put it on a lift's middle. Find the lifts' ends in `web/src/data/winter.json` and render `--quick` first (about 5 minutes). The camera turns straight from one bearing to the other, so write a turn across north as -15 to 10, not 345 to 10, or it swings the long way round. Where the map does not settle (the 3D lifts are built again and again), a frame is taken after 20 s anyway and the log says "map not idle after 20 s"; a few are fine, many make the render slow, and a wider, flatter camera helps (Meran 2000 at zoom 15.1 and tilt 66 never settled).

Dates are the ski areas' plans and change with the snow, so check their sites on the day of the post, and say in the caption that they are the areas' own dates.

### The place reel

The place reel is the Place series, and the orbit around a summit: the camera turns around one or more stops of a place, a mountain group, a summit or a valley, on the snow the satellite saw last (the white `snow` layer), with the hillshade, the land cover and the summit names. Each stop gets about 5 s: its names in German, Italian and English, its highest summit, and the snow at the nearest station with a reading of the last day (within 8 km). The last stop holds 2.6 s longer on "Your mountain, with the snow now" and the address.

- **The turn** goes around a point at a fixed zoom and tilt, so the terrain does not pop (How a flight works), and the point sits in the open band between the title and the text, not in the middle of the frame.
- **No snow line and no average**: one station is one measured number at its height, said with its name. The station can be far from the summit's own snow, so the line says "the nearest station".
- **`--turn 360`** is a full orbit, the idea of an orbit around a summit; with one stop, give it `--seconds 10` or more so it does not spin.

Places (`--place`) and their stops are in `PLACES` and `STOPS` in `scripts/social/posts/place.mjs`: `dolomites` (the Sella, then the Geisler), `sella` and `geisler`. A new stop is one more entry in `STOPS`: the names, the highest summit and its height, the point to turn around, the zoom, the starting bearing, the tilt and how far it turns. The bearing is where the camera looks, so a turn from 150 to 210 goes round the north side looking south. Keep the zoom at 13.4 or more for the summits' detail, and render `--quick` first (about 3 minutes, `reel-sheet.jpg` has the start, the middle and the end of each stop).

### The share post

The release post of the share picture uses the feature itself: it opens a view on the live site, taps the share button, picks the format and saves the picture the sheet made, so the post shows what people get. Three views (`dolomites`, `ortler` and `island`, in `VIEWS` in `scripts/social/posts/share.mjs`, `--views` picks them) give the 3:4 slides; the first view also gives the story in the sheet's Story format, whose texts already keep out of the zones Instagram covers. The cover puts two of the pictures side by side, the last slide says how. A carousel takes the shape of its first slide, so a square picture is put on a 3:4 slide rather than cut.

- **The views are hashes for the 1440 × 1000 window** the posts use; the picture keeps the window's ground width. A summit label can land under the number or the legend: move the camera a little.
- **`--gpx`** adds a track picture from "Picture of this track" as the second slide (our own tracks only, Tours), `--title` its title, `--tourday` the snow on the day of the tour when that day is in the timeline, `--hide-ends` the sheet's "Hide start and end" for a track that starts at a home, and `--no-labels` the picture without map labels when a summit name lands under its texts.

### What goes with a post

`caption.md` holds everything that is set in the app besides the pictures, so posting from the phone is copying, not deciding. Everything that is pasted (the caption, each alt text, a sticker's text) sits in its own code block, so it copies with one tap on a phone; the rest is a short list. What it covers:

| Setting | For | What to put |
| --- | --- | --- |
| **Caption** | All | The text, ready to paste: first line what it shows, the German and Italian lines, the avalanche line on snow posts, at most five hashtags |
| **Alt text** | Pictures, carousels; reels where the app offers it | One line per picture, what it shows (Advanced settings, Write alt text). The app does not offer it for reels everywhere |
| **Location** | All | The valley, the group or South Tyrol (Südtirol) |
| **Music** | Reels, optionally carousels | A mood and search words for the app's library (calm, instrumental, no lyrics over text), at low volume so the map is the point, where the editor has a volume slider. Instagram's suggestions change daily, so the name of a track is picked in the app: one marked trending (an arrow) helps reach. Not on posts with sad or tense news. Weekend snow keeps its own track (Series) |
| **Cover** | Reels | Which frame, usually the last one with the number and the address; checked in the 3:4 grid crop |
| **Topics** | Reels, where the app offers it | Up to three in Advanced settings, for example Skiing, Weather, Travel; not in every app version or region |
| **Share to feed** | Reels | On, so the reel is on the grid |
| **Pin** | When it matters | The intro carousel always; a storm post until the storm is over |
| **Story** | When it brings the link | Which picture (or the reel itself, as for Weekend snow), the link sticker (`cimamap.com/?ref=ig-story`) with its own text set in the app ("Customize sticker text"; without it the sticker shows the bare address), and a poll or quiz if one fits. Where they go: the poll or quiz over the map in the middle, never in the top band where Instagram shows the account and the progress bar; the link sticker under the credits, above the reply bar |
| **After posting** | All | Answer comments the same day; note under Posted in `caption.md` when it went out |

## From by hand to automatic

The account moves in three steps. Each needs the one before to have run without surprises for a few weeks.

1. **By hand.** Posts are rendered and written in a session, sent to the owner and posted from the phone, with music added there. This is where the look, the captions and the rhythm are found.
2. **Approved, then automatic.** A workflow renders the post from fresh data, a session writes its caption, and the post goes out at its planned time once the owner approves it in GitHub (below).
3. **Automatic.** The workflow posts on its own when the data says so, for example when the forecast has more than 30 cm in 72 hours, and only when `status.json` reports every step healthy. A wrong map in public costs more than a missed post.

### Music

The API cannot add a sound from Instagram's library, but it keeps the sound in the video file. So a reel with a calm track goes through the API with the track mixed in, and a reel that wants a trending sound stays by hand, since a library sound cannot be added to a reel once it is posted.

- `node scripts/social.mjs <post> --music social/music/<track>.mp3 [--music-start <s>]` mixes the track under the reel (`scripts/social/music.mjs`): it starts at `--music-start` seconds of the track, fades in and out, and is levelled to about -16 LUFS. The silent reel stays as `reel-9x16-silent.mp4` for posting by hand. The render workflow takes the same options.
- The tracks live in `social/music/`, each with its source and licence in its README: only music we may use on Instagram (Meta's Sound Collection, Pixabay Music and the like), never a popular song, which gets the reel muted.
- The reel's sound shows as "Original audio" unless the post's `audio` names it (`## Publish`, below), like `Cima Map – first snow`. A track that asks for credit gets it in the caption.

## Publishing through the API

Step 2 uses the Instagram API with Instagram Login (Meta's [content publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing/)), from GitHub Actions only: the app never calls Instagram.

1. **Render.** Actions, *Instagram: render a post* (`.github/workflows/social-render.yml`), on `dev`, with the post's name and options as for `scripts/social.mjs`. If the live site's data is more than two hours old, it first starts *Update data and deploy* and waits for the new data, so a post never shows old snow. It then renders the post, keeps the files as an artifact of the run, and puts the pictures and videos on the `social-media` branch. The run's summary shows them.
2. **Write the caption.** A session writes `social/posts/<folder>/caption.md` as for a post by hand, with a `## Publish` section, and pushes it to `dev`:

   ````
   ## Publish

   ```json
   { "type": "reel", "files": ["reel-9x16.mp4"], "cover": "cover-4x5.jpg", "at": "2026-12-10T18:30+01:00" }
   ```
   ````

   `type` is `picture`, `carousel` (2 to 10 files), `reel` or `story`; `files` are in the post's folder, in the order shown, pictures JPEG and videos MP4; `cover` (a JPEG) and `audio` (the name of the reel's sound) are only for reels; `at` is the planned time with its offset, at most five hours after the approval (left out: as soon as approved). The caption is the first code block under `## Caption` (stories have none), the alt text the code blocks under `## Alt text`, one per picture. `scripts/social/publish.mjs` checks all of it before anything goes out.
3. **Approve.** Actions, *Instagram: publish a post* (`.github/workflows/social-publish.yml`), with the folder name. Its first job shows what would go out: the pictures, the caption and the time. The second runs in the `instagram` environment and waits until the owner approves it (*Review deployments*). Nothing reaches Instagram before that, whoever started the run, and a session never approves.
4. **Publish.** After the approval, the job waits for the planned time, makes sure the site serves the files (the site serves the `social-media` branch at `cimamap.com/social/<folder>/`, and the job starts a deploy when it does not yet), checks the account's daily limit (`content_publishing_limit`), publishes, and adds the post's link under `## Posted` in its `caption.md` on `dev`, so `social/posts/` stays the log. If a run fails after the post went out, the next run finds it by its caption and only records it.

The `social-media` branch is one commit without history, the posts of the last 45 days: the rendered files stay out of `dev` and `main`, as before.

The access token lasts 60 days. *Instagram: refresh the token* (`.github/workflows/social-token.yml`) swaps it for a new one every Monday and opens an issue when that fails.

### Setting up publishing

Done once, by the owner:

1. **Meta app.** At developers.facebook.com, *Create app*, use case *Manage messaging & content on Instagram*. Under *API setup with Instagram login*, add the account @cimamap (it must be a professional account, Creator or Business) and generate its access token, with the permissions `instagram_business_basic` and `instagram_business_content_publish`. The app can stay in development mode: it only posts to an account added to it.
2. **Secrets** (Settings, Secrets and variables, Actions): `IG_ACCESS_TOKEN`, the token from step 1; `IG_USER_ID`, the account's id shown next to it; `SECRETS_TOKEN`, a fine-grained personal access token for this repository with *Secrets: read and write*, so the weekly refresh can store the new token.
3. **Environment** (Settings, Environments, *New environment*): `instagram`, with the owner as *Required reviewer* and the branches `main` and `dev` allowed.
4. The workflows run from `main` once `dev` is merged there: GitHub only offers *Run workflow* for workflows on the default branch.

## Setting up the account

Done once, by the owner, in the Instagram app:

- **Professional account, type Creator.** Creator accounts get the full music library for reels; Business accounts only the commercial one. Both work with the API. Category: *App page* or *Science, technology & engineering*.
- **Name** (searchable, unlike the bio): `Cima Map – South Tyrol snow map`.
- **Bio** (150 characters at most):

  ```
  Where is the snow in South Tyrol?
  3D map: snow from space, 330 stations, forecast.
  Free, no account.
  Not for avalanche decisions.
  ```

- **Link**: `https://cimamap.com/ig` (opens the map, counted as from the bio).
- **Picture**: [`docs/design/logo/cima-avatar-1080.png`](design/logo/cima-avatar-1080.png).
- **Contact e-mail**: hello@cimamap.com.
- **Two-factor login** on, with the backup codes kept outside the phone.
- **Before the account is shared**, it has the intro carousel and one current post, both pinned.
