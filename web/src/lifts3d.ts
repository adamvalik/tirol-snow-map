// Lifts in 3D, built from fill-extrusion blocks like the bivouac cabins (cabins.ts): a station at
// each end, a pylon with a cross-arm at every mapped pylon (or evenly spaced where OSM maps none),
// two cables between the cross-arms, and the carriers hanging from them: cabins on gondolas and
// cable cars, chairs on chairlifts, both in turn on mixed lifts. Drag lifts (T-bars, J-bars,
// platters) are the same, smaller (DRAG_3D), with their hangers: pulled down to the snow on the
// way up, folded up on the way down.
//
// A fill-extrusion stands on the terrain the map draws (exaggerated with "Terrain height"), and
// its base and height are metres above that ground. So the cables are cut into short pieces, and
// each piece's base is the straight line between the two cross-arms minus the drawn ground under
// it, read with `groundAt` (the drawn terrain, see `preferOwnGround`). The cables then run straight
// between the pylons at any terrain height.

import type { Feature, Polygon } from 'geojson';
import { distanceM } from '../../shared/geo.ts';

/**
 * Sizes in metres. Pylons and cables are close to life; cabins and stations are drawn about twice
 * as large, so they show from a few hundred metres away (the bivouac cabins are 8 times life).
 */
export const LIFT_3D = {
  pylonHeight: 22,
  pylonWidth: 3.2,
  /** Distance of each cable from the line's centre. */
  track: 5,
  armThickness: 1.6,
  cableWidth: 1.1,
  cableThickness: 0.7,
  /**
   * Longest straight piece of cable, and the most a piece may rise: steep spans get more, shorter
   * pieces. Close up ("fine") the pieces are small so the cable looks smooth; further out a few
   * metres of steps do not show, and the cables are most of the blocks.
   */
  piece: { fine: 12, medium: 20, coarse: 30 },
  pieceRise: { fine: 0.6, medium: 1.2, coarse: 2.5 },
  /** The ground under a cable is read this often and interpolated in between. */
  groundStep: 20,
  /** Sag in the middle of a span, as a share of its length. */
  sag: 0.015,
  /** Lowest a cable may come to the drawn ground. */
  clearance: 3,
  station: { width: 20, length: 28, height: 10, cable: 9 },
  cabin: { size: 6, height: 5.5, hanger: 2.5, spacing: 120 },
  /**
   * Chairs, about 3.5 times life so they read as chairs from a few hundred metres: width per seat,
   * seat depth and thickness, hanger, backrest, bar thickness; closer together than cabins, as on a real lift.
   */
  chair: { seat: 1.9, depth: 2.8, thickness: 0.8, hanger: 6, back: 3.6, bar: 0.6, spacing: 55, defaultSeats: 4 },
  /** Pylons where none are mapped: spans of at most this length. */
  span: 220,
  /**
   * An inner vertex is an angle station where the line turns by at least this many degrees; a
   * smaller kink is a pylon. Drawing a real small-angle station as a pylon still looks right.
   */
  angleStation: 10,
} as const;

/**
 * Drag lifts: low pylons and a small station, the cable loop close to the line, and hangers on it.
 * Pylons, stations and hangers are drawn about twice life, so they show from a few hundred metres.
 */
export const DRAG_3D = {
  ...LIFT_3D,
  pylonHeight: 10,
  pylonWidth: 2,
  track: 2.2,
  armThickness: 1,
  cableWidth: 0.8,
  cableThickness: 0.5,
  sag: 0.01,
  station: { width: 9, length: 12, height: 5, cable: 6 },
  span: 120,
  /**
   * A hanger: its rope, the bar (or the platter's disc) and how thick it is, its height above the
   * snow on the way up, its length folded up on the way down, and the spacing along the cable.
   */
  hanger: { rope: 0.6, bar: 3.6, disc: 2, thickness: 0.7, ride: 1, folded: 2.5, spacing: 25 },
} as const;

export const LIFT_3D_COLORS = {
  pylon: '#868e96',
  arm: '#495057',
  cable: '#212529',
  station: '#dee2e6',
  roof: '#495057',
  cabin: '#d6336c',
  cabinRoof: '#343a40',
  chair: '#1c7ed6',
  hood: '#f59f00',
  hanger: '#e8590c',
} as const;

export type Ground = (lon: number, lat: number) => number | null;
/** Ground as drawn from a tile's own terrain data, or undefined while a coarser tile stands in for it. */
export type OwnGround = (lon: number, lat: number) => number | undefined;

/**
 * The drawn ground, preferring each tile's own terrain data. Where a tile's own data has not loaded,
 * MapLibre draws a coarser tile in its place: `drawn` reads that, and `rough()` then says so, and
 * the lift should be built again once the tile arrives (on steep slopes the coarse ground is tens of
 * metres off, and the cables clip the hill).
 */
export function preferOwnGround(own: OwnGround, drawn: Ground): { ground: Ground; rough: () => boolean } {
  let rough = false;
  return {
    ground: (lon, lat) => {
      const g = own(lon, lat);
      if (g !== undefined) return g;
      rough = true;
      return drawn(lon, lat);
    },
    rough: () => rough,
  };
}

type Pos = readonly number[];
export type Block = Feature<Polygon, { id: string; base: number; height: number; color: string }>;

/** What hangs on the cable: from the OSM aerialway type, seats per chair and a weather hood. */
export interface Carriers {
  /** Aerial lifts: cabin, chair, mixed. Drag lifts: the hanger's T-bar, J-bar or platter. */
  kind: 'cabin' | 'chair' | 'mixed' | 'tbar' | 'jbar' | 'platter';
  seats?: number | null;
  bubble?: boolean;
}

/**
 * How much of a lift is built, by how close it is seen: "coarse" from afar (rough cables, no chairs,
 * half the cabins), "medium" (cables in 1.2 m steps, every carrier), "fine" close up (smooth cables).
 */
export type Detail = 'coarse' | 'medium' | 'fine';

const CARRIERS: Record<string, Carriers['kind']> = {
  chair_lift: 'chair',
  mixed_lift: 'mixed',
  't-bar': 'tbar',
  drag_lift: 'tbar',
  'j-bar': 'jbar',
  platter: 'platter',
};

/** Chairs for chairlifts, both for mixed lifts, the hanger for drag lifts, cabins for the rest. */
export const carriersFor = (lift: string | null, seats: number | null = null, bubble = false): Carriers => ({
  kind: CARRIERS[lift ?? ''] ?? 'cabin',
  seats,
  bubble,
});

/** Drag lifts are drawn smaller, with hangers instead of cabins or chairs. */
export const isDrag = (c: Carriers) => c.kind === 'tbar' || c.kind === 'jbar' || c.kind === 'platter';

/** Local metres east and north of `origin`, and back. */
function frame(origin: Pos) {
  const mPerLat = 110_540;
  const mPerLon = 111_320 * Math.cos((origin[1] * Math.PI) / 180);
  return {
    toXY: (p: Pos): [number, number] => [(p[0] - origin[0]) * mPerLon, (p[1] - origin[1]) * mPerLat],
    toLonLat: (x: number, y: number): [number, number] => [origin[0] + x / mPerLon, origin[1] + y / mPerLat],
  };
}

/** How far the line turns at `b`, in degrees (0 for a straight line). */
function turnDeg(a: Pos, b: Pos, c: Pos): number {
  const f = frame(b);
  const [ax, ay] = f.toXY(a);
  const [cx, cy] = f.toXY(c);
  const d = Math.abs(Math.atan2(cy, cx) - Math.atan2(-ay, -ax));
  return ((d > Math.PI ? 2 * Math.PI - d : d) * 180) / Math.PI;
}

/**
 * Supports along the line, bottom to top: the stations, the angle stations and the pylons, spaced
 * at most `span` metres apart where OSM maps no pylons.
 */
export function supports(
  line: readonly Pos[],
  pylons: readonly Pos[] | null,
  span: number = LIFT_3D.span,
): { at: [number, number]; d: number; station: boolean }[] {
  // Distance along the line of each vertex.
  const dist = [0];
  for (let i = 1; i < line.length; i++) dist.push(dist[i - 1] + distanceM(line[i - 1], line[i]));
  const length = dist.at(-1)!;
  const pointAt = (d: number): [number, number] => {
    let i = 1;
    while (i < line.length - 1 && dist[i] < d) i++;
    const t = (d - dist[i - 1]) / (dist[i] - dist[i - 1] || 1);
    return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t];
  };
  /** Distance along the line of the point nearest to `p` (pylons sit on the line in OSM). */
  const along = (p: Pos) => {
    const f = frame(p);
    let best = { d: 0, gap: Infinity };
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = f.toXY(line[i - 1]);
      const [bx, by] = f.toXY(line[i]);
      const len2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
      const t = Math.min(1, Math.max(0, -(ax * (bx - ax) + ay * (by - ay)) / len2));
      const gap = Math.hypot(ax + (bx - ax) * t, ay + (by - ay) * t);
      if (gap < best.gap) best = { d: dist[i - 1] + (dist[i] - dist[i - 1]) * t, gap };
    }
    return best.d;
  };
  const out = [
    { at: [line[0][0], line[0][1]] as [number, number], d: 0, station: true },
    { at: [line.at(-1)![0], line.at(-1)![1]] as [number, number], d: length, station: true },
  ];
  // Inner vertices: an angle station where the line really bends, a pylon where it only kinks. OSM
  // lines often kink by a few metres at pylons, which the 4 m simplify of the pipeline keeps.
  for (let i = 1; i < line.length - 1; i++) {
    const station = turnDeg(line[i - 1], line[i], line[i + 1]) >= LIFT_3D.angleStation;
    out.push({ at: [line[i][0], line[i][1]], d: dist[i], station });
  }
  if (pylons?.length) {
    for (const p of pylons) out.push({ at: [p[0], p[1]], d: along(p), station: false });
  } else {
    // Evenly spaced between the stations, so no span is longer than `span`.
    const ends = out.filter((s) => s.station).map((s) => s.d).sort((a, b) => a - b);
    for (let j = 1; j < ends.length; j++) {
      const [d0, d1] = [ends[j - 1], ends[j]];
      const n = Math.ceil((d1 - d0) / span);
      for (let k = 1; k < n; k++) {
        const d = d0 + ((d1 - d0) * k) / n;
        out.push({ at: pointAt(d), d, station: false });
      }
    }
  }
  // A pylon at a station (OSM sometimes maps both) is left to the station; a pylon mapped twice is one.
  const stations = out.filter((s) => s.station);
  return out
    .filter((s) => s.station || stations.every((t) => Math.abs(t.d - s.d) > 10))
    .sort((a, b) => a.d - b.d)
    .filter((s, i, all) => i === 0 || s.station || all[i - 1].station || s.d - all[i - 1].d > 5);
}

/**
 * The blocks of one lift, or null while the ground under it is not known (terrain tiles still
 * loading). `line` is [lon, lat, ...] bottom to top. `detail` sets how finely the cables are cut.
 */
export function liftBlocks(
  id: string,
  line: readonly Pos[],
  pylons: readonly Pos[] | null,
  groundAt: Ground,
  carriers: Carriers = { kind: 'cabin' },
  detail: Detail = 'fine',
): Block[] | null {
  if (line.length < 2) return null;
  const drag = isDrag(carriers);
  const s = drag ? DRAG_3D : LIFT_3D;
  const blocks: Block[] = [];
  const f = frame(line[0]);
  /** A box around a centre point, turned along `dir` (unit vector east, north): `len` along, `wid` across. */
  const box = (cx: number, cy: number, dir: [number, number], len: number, wid: number, base: number, height: number, color: string) => {
    const [ux, uy] = dir;
    const [vx, vy] = [-uy, ux];
    const corner = (a: number, b: number) => f.toLonLat(cx + ux * a + vx * b, cy + uy * a + vy * b);
    const ring = [corner(-len / 2, -wid / 2), corner(len / 2, -wid / 2), corner(len / 2, wid / 2), corner(-len / 2, wid / 2)];
    blocks.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] }, properties: { id, base, height, color } });
  };

  const seats = Math.min(Math.max(carriers.seats ?? s.chair.defaultSeats, 1), 8);
  const chairWidth = seats * s.chair.seat;
  // Wide chairs need the cables further apart, so the chairs on the two cables pass each other.
  const track = carriers.kind === 'chair' || carriers.kind === 'mixed' ? Math.max(s.track, chairWidth / 2 + 1.5) : s.track;

  const sup = supports(line, pylons, s.span);
  const ground: number[] = [];
  for (const p of sup) {
    const g = groundAt(p.at[0], p.at[1]);
    if (g === null) return null;
    ground.push(g);
  }
  const xy = sup.map((p) => f.toXY(p.at));
  const unit = (dx: number, dy: number): [number, number] => {
    const l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  };
  // Direction at each support: along the span arriving, or leaving at the bottom.
  const dirAt = (i: number) => (i === 0 ? unit(xy[1][0] - xy[0][0], xy[1][1] - xy[0][1]) : unit(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
  /** Cable height above the drawn ground at a support, in metres of the drawn map. */
  const top = sup.map((p, i) => ground[i] + (p.station ? s.station.cable : s.pylonHeight));

  sup.forEach((p, i) => {
    const [x, y] = xy[i];
    const dir = dirAt(i);
    if (p.station) {
      box(x, y, dir, s.station.length, s.station.width, 0, s.station.height, LIFT_3D_COLORS.station);
      box(x, y, dir, s.station.length + 1.5, s.station.width + 1.5, s.station.height, s.station.height + 1.2, LIFT_3D_COLORS.roof);
    } else {
      box(x, y, dir, s.pylonWidth, s.pylonWidth, 0, s.pylonHeight, LIFT_3D_COLORS.pylon);
      box(x, y, dir, s.armThickness * 1.5, track * 2 + 2, s.pylonHeight - s.armThickness, s.pylonHeight, LIFT_3D_COLORS.arm);
    }
  });

  /** A cabin hanging from the cable at `cable` metres above the ground. */
  const cabin = (cx: number, cy: number, dir: [number, number], cable: number) => {
    const bottom = cable - s.cabin.hanger - s.cabin.height;
    if (bottom < 0.5) return;
    box(cx, cy, dir, 0.4, 0.4, cable - s.cabin.hanger, cable, LIFT_3D_COLORS.arm);
    box(cx, cy, dir, s.cabin.size, s.cabin.size, bottom, cable - s.cabin.hanger - 0.6, LIFT_3D_COLORS.cabin);
    box(cx, cy, dir, s.cabin.size + 0.3, s.cabin.size + 0.3, cable - s.cabin.hanger - 0.6, cable - s.cabin.hanger, LIFT_3D_COLORS.cabinRoof);
  };
  /**
   * A chair: a hanger, a bar across, the seat, and the backrest behind the riders, who face
   * `travel` (up on one track, down on the other). A weather hood where OSM maps one.
   */
  const chair = (cx: number, cy: number, travel: [number, number], cable: number) => {
    const c = s.chair;
    const seatBase = cable - c.hanger - c.bar;
    if (seatBase < 0.5) return;
    const at = (shift: number): [number, number] => [cx + travel[0] * shift, cy + travel[1] * shift];
    box(cx, cy, travel, c.bar, c.bar, seatBase + c.thickness, cable, LIFT_3D_COLORS.arm);
    box(cx, cy, travel, c.bar, chairWidth, seatBase + c.thickness, seatBase + c.thickness + c.bar, LIFT_3D_COLORS.arm);
    box(...at(0.3), travel, c.depth, chairWidth, seatBase, seatBase + c.thickness, LIFT_3D_COLORS.chair);
    box(...at(-c.depth / 2), travel, c.bar, chairWidth, seatBase, seatBase + c.back, LIFT_3D_COLORS.chair);
    if (carriers.bubble) box(...at(-0.3), travel, c.depth + 1, chairWidth + 0.6, seatBase + c.back, seatBase + c.back + c.bar, LIFT_3D_COLORS.hood);
  };
  /**
   * A drag lift's hanger: on the way up (`up`) pulled down to the snow with its bar across the
   * track (half of it for a J-bar, a disc for a platter), on the way down folded up under the cable.
   */
  const hanger = (cx: number, cy: number, travel: [number, number], cable: number, up: boolean) => {
    const h = DRAG_3D.hanger;
    const bottom = up ? h.ride : cable - h.folded;
    if (bottom < 0.5 || cable - bottom < 1) return;
    box(cx, cy, travel, h.rope, h.rope, bottom + h.thickness, cable, LIFT_3D_COLORS.arm);
    if (carriers.kind === 'platter') {
      box(cx, cy, travel, h.disc, h.disc, bottom, bottom + h.thickness, LIFT_3D_COLORS.hanger);
    } else {
      // A J-bar is the half of a T on the rider's side.
      const half = carriers.kind === 'jbar';
      const [ax, ay] = [-travel[1], travel[0]];
      const shift = half ? h.bar / 4 : 0;
      box(cx + ax * shift, cy + ay * shift, travel, h.thickness, half ? h.bar / 2 : h.bar, bottom, bottom + h.thickness, LIFT_3D_COLORS.hanger);
    }
  };
  // Further out ("coarse") chairs and hangers are a pixel or two and are left out, and cabins hang half as often.
  const coarse = detail === 'coarse';
  const showChairs = !coarse;
  const spacing = drag
    ? DRAG_3D.hanger.spacing
    : (carriers.kind === 'chair' ? s.chair.spacing : carriers.kind === 'mixed' ? s.cabin.spacing / 2 : s.cabin.spacing) * (coarse ? 2 : 1);

  // Cables in short pieces, with carriers every so often on each track (staggered between the two).
  for (let i = 1; i < sup.length; i++) {
    const [ax, ay] = xy[i - 1];
    const [bx, by] = xy[i];
    const span = Math.hypot(bx - ax, by - ay);
    if (span < 1) continue;
    const dir = unit(bx - ax, by - ay);
    const across: [number, number] = [-dir[1], dir[0]];
    // The drawn ground under the span, every groundStep metres; terrain lookups are the slow part.
    const m = Math.max(1, Math.ceil(span / s.groundStep));
    const samples: number[] = [];
    for (let j = 0; j <= m; j++) {
      const g = j === 0 ? ground[i - 1] : j === m ? ground[i] : groundAt(...f.toLonLat(ax + ((bx - ax) * j) / m, ay + ((by - ay) * j) / m));
      if (g === null) return null;
      samples.push(g);
    }
    const groundAlong = (t: number) => {
      const x = t * m;
      const j = Math.min(Math.floor(x), m - 1);
      return samples[j] + (samples[j + 1] - samples[j]) * (x - j);
    };
    // Each piece is flat, so it is as thick as the cable rises over it: the pieces then join into
    // one line instead of a staircase.
    const n = Math.max(1, Math.round(span / s.piece[detail]), Math.ceil(Math.abs(top[i] - top[i - 1]) / s.pieceRise[detail]));
    const rise = Math.abs(top[i] - top[i - 1]) / n;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const [cx, cy] = [ax + (bx - ax) * t, ay + (by - ay) * t];
      const g = groundAlong(t);
      const cable = top[i - 1] + (top[i] - top[i - 1]) * t - 4 * s.sag * span * t * (1 - t);
      const base = Math.max(s.clearance, cable - g - rise / 2);
      for (const side of [-1, 1]) {
        const ox = cx + across[0] * track * side;
        const oy = cy + across[1] * track * side;
        box(ox, oy, dir, span / n + 0.3, s.cableWidth, base, base + s.cableThickness + rise, LIFT_3D_COLORS.cable);
      }
    }
    // Carriers, placed by distance from the bottom station so spacing runs on across pylons. The
    // track on the left of the line goes up, the other comes down.
    const d0 = sup[i - 1].d;
    const d1 = sup[i].d;
    if ((carriers.kind === 'chair' || drag) && !showChairs) continue;
    for (const side of [-1, 1]) {
      const phase = side === 1 ? 0 : spacing / 2;
      const travel: [number, number] = side === 1 ? dir : [-dir[0], -dir[1]];
      for (let d = Math.ceil((d0 - phase) / spacing) * spacing + phase; d < d1; d += spacing) {
        const t = (d - d0) / (d1 - d0);
        // Keep clear of the stations and pylons.
        const keep = drag ? 6 : 15;
        if (t * span < keep || (1 - t) * span < keep) continue;
        const [cx, cy] = [ax + (bx - ax) * t + across[0] * track * side, ay + (by - ay) * t + across[1] * track * side];
        const cable = Math.max(s.clearance, top[i - 1] + (top[i] - top[i - 1]) * t - 4 * s.sag * span * t * (1 - t) - groundAlong(t));
        if (drag) {
          hanger(cx, cy, travel, cable, side === 1);
          continue;
        }
        // A mixed lift alternates: a cabin, then chairs, by its place on the cable.
        const isChair = carriers.kind === 'chair' || (carriers.kind === 'mixed' && Math.round((d - phase) / spacing) % 2 === 1);
        if (isChair) {
          if (showChairs) chair(cx, cy, travel, cable);
        } else cabin(cx, cy, dir, cable);
      }
    }
  }
  return blocks;
}
