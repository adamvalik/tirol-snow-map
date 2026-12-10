// A typical amount of new snow and where it falls, for the headlines of the storm and fallen
// posts. The rule (docs/social.md, The idea): a headline says where the snow falls and a typical
// amount there, never the extreme; the most anywhere goes in the caption with its place and height.
//
// "Where" is the avalanche warning micro-regions (web/src/data/regions.json) with the most new
// snow; "typical" is the middle half (25th to 75th percentile) of the values there.

/** Value at fraction q (0..1) of a sorted list, interpolated. */
export function quantile(sorted, q) {
  if (!sorted.length) return null;
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

/** Rounded the way a headline says it: whole cm under 10, else to 5 cm. */
export const roundCm = (v) => (v < 10 ? Math.round(v) : Math.round(v / 5) * 5);

/** The middle half of the values as a headline range: "30 to 40 cm", or "about 35 cm". */
export function typicalRange(values) {
  const s = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!s.length) return null;
  const low = roundCm(quantile(s, 0.25));
  const high = roundCm(quantile(s, 0.75));
  const median = roundCm(quantile(s, 0.5));
  const text = high > low ? `${low} to ${high} cm` : `about ${median} cm`;
  return { low, high, median, n: s.length, text };
}

/** Even-odd test of a point in one polygon (outer ring and holes), [lon, lat] rings. */
function inPolygon(rings, lon, lat) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

/** The micro-region a point lies in, or null. Regions as in regions.json (bbox, polygons). */
export function regionAt(regions, lon, lat) {
  for (const r of regions) {
    const [w, s, e, n] = r.bbox;
    if (lon < w || lon > e || lat < s || lat > n) continue;
    if (r.polygons.some((p) => inPolygon(p, lon, lat))) return r;
  }
  return null;
}

/** The English name as a headline says it; the local names stay in the caption. */
export const regionName = (r) => r.name;

/** "A", "A and B", "A, B and C". */
export const joinNames = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/**
 * Picks where the snow falls from values grouped by region: the regions whose median is at least
 * `share` of the snowiest region's median (at most `max` of them, each with at least `minCount`
 * values), and the typical range over their values together.
 *
 * groups: Map of region → number[]. Returns null when no region has `minCm` or more in its median.
 */
export function whereAndTypical(groups, { share = 0.6, max = 3, minCount = 1, minCm = 1 } = {}) {
  const ranked = [...groups.entries()]
    .filter(([, v]) => v.length >= minCount)
    .map(([region, v]) => ({ region, values: v, median: quantile([...v].sort((a, b) => a - b), 0.5) }))
    .sort((a, b) => b.median - a.median);
  if (!ranked.length || ranked[0].median < minCm) return null;
  const picked = ranked.filter((g) => g.median >= ranked[0].median * share).slice(0, max);
  const range = typicalRange(picked.flatMap((g) => g.values));
  return { regions: picked.map((g) => g.region), where: joinNames(picked.map((g) => regionName(g.region))), ...range };
}
