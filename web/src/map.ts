import * as maplibregl from 'maplibre-gl';
import type { StyleSpecification } from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import { basemapLayers, basemapSources, glyphsUrl, spriteUrl } from './basemap.ts';
import { type EdgeStyle, elevationTiles, FLOOR_COLOR, FLOOR_M, OUTSIDE_SOURCE, outsideMaskLayer, outsideSource, registerIslandProtocol, withinArea } from './island.ts';
import { watchZoom } from './nearFirst.ts';
import { counted } from './tileCount.ts';
import { DEFAULT_SKY, hillshadePaint } from './sun.ts';
import { DEFAULT_EXAGGERATION } from './viewState.ts';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre 6 locates its worker relative to its own module URL, which a bundler cannot follow;
// let Vite bundle the worker and hand MapLibre the resulting URL.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

maplibregl.setWorkerUrl(workerUrl);
// The OSM basemap is a single PMTiles file read with HTTP range requests; each tile is counted for
// the loading note (tileCount.ts).
const pmtiles = new Protocol({ metadata: true });
maplibregl.addProtocol('pmtiles', (params, abort) => counted(pmtiles.tile(params, abort)));
// Elevation tiles cut to the covered area, so the map is an island (island.ts).
registerIslandProtocol();

export const MAPTERHORN_TILES = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';
/** The two elevation sources: the 3D mesh, and the one hillshade and relief are drawn from. */
export const DEM_SOURCES = ['terrain', 'dem'];
/** Mapterhorn serves tiles up to z15; z16 returns 404. */
const DEM_MAX_ZOOM = 15;

/** Opening view: Bolzano, tilted, looking north-north-east up the Eisack valley towards the Dolomites. */
export const DEFAULT_VIEW = { center: [11.354, 46.498] as [number, number], zoom: 10.4, pitch: 60, bearing: 0 };
/** South Tyrol with a margin; keeps tile requests to the region. */
export const MAX_BOUNDS: [[number, number], [number, number]] = [
  [9.4, 45.6],
  [13.4, 47.75],
];

/** Phones and tablets: coarser terrain mesh and shading, and a capped pixel ratio, keep tilting smooth. */
export const isLowPowerDevice = (): boolean =>
  matchMedia('(max-width: 700px), (pointer: coarse)').matches;

function createStyle(lowPower: boolean, edge: EdgeStyle): StyleSpecification {
  const dem = (maxzoom: number, tileSize = 512) =>
    ({
      type: 'raster-dem',
      tiles: [elevationTiles(MAPTERHORN_TILES, edge)] as string[],
      tileSize,
      encoding: 'terrarium',
      maxzoom,
      attribution: '<a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">© Mapterhorn</a>',
    }) as const;
  const basemap = basemapLayers();
  return {
    version: 8,
    glyphs: glyphsUrl(),
    sprite: spriteUrl(),
    // Separate sources for the 3D mesh and the drawn layers, as MapLibre recommends; the tiles are shared via HTTP cache.
    // On phones the shading's 512 px tiles each cover twice the size, so it uses the tiles the mesh
    // loads anyway (MapLibre loads the mesh one zoom level coarser): the opening view downloads
    // 15 elevation tiles instead of 26, about 1.9 MB less, for a slightly softer shading (#112).
    sources: {
      terrain: dem(lowPower ? 13 : 14),
      dem: dem(DEM_MAX_ZOOM, lowPower ? 1024 : 512),
      ...basemapSources(),
      [OUTSIDE_SOURCE]: outsideSource(),
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': FLOOR_COLOR } },
      {
        id: 'relief',
        type: 'color-relief',
        source: 'dem',
        paint: {
          'color-relief-opacity': 0.75,
          'color-relief-color': [
            'interpolate',
            ['linear'],
            ['elevation'],
            // The floor around the island stays untinted.
            FLOOR_M, 'rgba(185, 201, 163, 0)',
            0, '#b9c9a3',
            400, '#cfd8b0',
            1000, '#e1ddb4',
            1600, '#dacaa3',
            2100, '#cbb595',
            2600, '#bfb2a6',
            3100, '#d9d6d2',
            3600, '#f4f4f4',
          ],
        },
      },
      ...basemap.fills,
      {
        id: 'hillshade',
        type: 'hillshade',
        source: 'dem',
        // The light is swapped for the sun's when the time-of-day light is on (sun.ts).
        paint: hillshadePaint(null, false),
      },
      ...basemap.lines,
      outsideMaskLayer(edge),
      basemap.buildings,
      ...basemap.labels.map((l) => (l.type === 'symbol' ? { ...l, filter: withinArea(l.filter) } : l)),
    ],
    terrain: { source: 'terrain', exaggeration: DEFAULT_EXAGGERATION },
    sky: DEFAULT_SKY,
    // No fades between paint values. With 3D terrain, MapLibre draws the flat layers into cached
    // textures and redraws them when the style changes, not on every frame of a fade, so a fade
    // froze at its first frame: the sun light then showed the previous time of day until the map moved.
    transition: { duration: 0, delay: 0 },
  };
}

export function createMap(container: string, view = DEFAULT_VIEW, edge: EdgeStyle = 'faded'): maplibregl.Map {
  const lowPower = isLowPowerDevice();
  const map = new maplibregl.Map({
    container,
    style: createStyle(lowPower, edge),
    ...view,
    maxPitch: 75,
    minZoom: 7.5,
    maxZoom: 16,
    maxBounds: MAX_BOUNDS,
    pixelRatio: Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2),
    attributionControl: false,
    maxTileCacheSize: lowPower ? 100 : null,
    cancelPendingTileRequestsWhileZooming: true,
  });
  // The first view's near elevation tiles load before the far ones (nearFirst.ts).
  watchZoom(map);
  return map;
}
