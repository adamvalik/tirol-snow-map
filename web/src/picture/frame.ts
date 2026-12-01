// Paints a share picture: the captured map, then the frame from `pictureLayout` (docs/design/
// share-snapshot.md, "The frame"). Poster: a white sky band behind the title, a dark scrim behind the
// numbers, the profile, the brand row and the credits. Wide: a white card in the corner. Text is
// canvas text in Barlow, so the fonts must be loaded first (`loadFrameAssets`).

import { ADDRESS, APP_NAME } from './texts.ts';
import type { Box, Font, Measure, PictureLayout, TextBox, Tone } from './layout.ts';
import type { PictureLegend, ProfileShape, Swatch } from './parts.ts';
import { EARLIER_PASS } from './parts.ts';

/** A place pinned on the picture: the highest point with its height, or the selected point. */
export interface Pin {
  x: number;
  y: number;
  /** The text on a summit pin ("2,501 m"); null for the selected point's dot. */
  label: string | null;
}

/** What the frame draws besides the layout's texts. */
export interface FrameArt {
  /** The captured map, the picture's size. */
  map: CanvasImageSource;
  icon: CanvasImageSource;
  profile: ProfileShape | null;
  profileKey: { swatch: Swatch; label: string }[];
  legend: PictureLegend | null;
  pins: Pin[];
  /** The QR code's modules, true for dark; null without a code. */
  qr: boolean[][] | null;
}

const INK = '#16202a';
const INK_2 = '#3a4550';
const ACCENT = '#2563c9';
/** The scrim's ink (`--ink` darkened), as in the mock-ups. */
const SCRIM = '12, 22, 34';
const TONES: Record<Tone, string> = { ink: INK, 'ink-2': INK_2, white: '#ffffff', dim: 'rgba(255, 255, 255, 0.78)' };

const css = (f: Font) => `${f.weight} ${f.size}px Barlow, system-ui, sans-serif`;

/** Measures text as the frame draws it. Call after `loadFrameAssets`. */
export function canvasMeasure(): Measure {
  const ctx = document.createElement('canvas').getContext('2d')!;
  return (text, f) => {
    ctx.font = css(f);
    return ctx.measureText(text).width;
  };
}

let assets: Promise<{ icon: HTMLImageElement }> | null = null;

/** Barlow in the four weights the frame uses, and the app icon; loaded once. */
export function loadFrameAssets(): Promise<{ icon: HTMLImageElement }> {
  assets ??= (async () => {
    await Promise.all([400, 500, 600, 700].map((w) => document.fonts.load(`${w} 32px Barlow`)));
    const icon = new Image();
    icon.src = `${import.meta.env.BASE_URL}icons/icon.svg`;
    await icon.decode();
    return { icon };
  })();
  assets.catch(() => (assets = null));
  return assets;
}

/** The modules of a QR code for `text` at error correction level M, with no border. */
export async function qrModules(text: string): Promise<boolean[][]> {
  const { encode } = await import('uqr');
  return encode(text, { ecc: 'M', border: 0 }).data;
}

/** The picture as a JPEG at quality 0.9: every platform recompresses anyway, a PNG of terrain is several MB. */
export function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be encoded.'))), 'image/jpeg', 0.9));
}

/** A new canvas with the map and the frame painted on it. */
export function framedCanvas(layout: PictureLayout, art: FrameArt): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), { width: layout.w, height: layout.h });
  drawFrame(canvas.getContext('2d')!, layout, art);
  return canvas;
}

export function drawFrame(ctx: CanvasRenderingContext2D, l: PictureLayout, art: FrameArt) {
  ctx.drawImage(art.map, 0, 0, l.w, l.h);
  const card = l.frame === 'card';
  if (card && l.card) drawCard(ctx, l.card);
  else drawBands(ctx, l);

  for (const pin of art.pins) drawPin(ctx, pin);
  text(ctx, l.title);
  if (l.subline) text(ctx, l.subline);
  if (l.numbers) drawNumbers(ctx, l, card);
  if (l.profile && art.profile) drawProfile(ctx, art.profile, card);
  if (l.profileKey && art.profileKey.length) keyRow(ctx, art.profileKey, l.profileKey.x, l.profileKey.y + l.profileKey.h / 2, l.profileKey.font, card);
  if (l.passLine) text(ctx, l.passLine);
  if (l.legend && art.legend) drawLegend(ctx, art.legend, l.legend, card);
  drawBrand(ctx, l, art.icon, card);
  if (card) {
    // The credits sit on the map: white with a dark halo, drawn twice so they stay readable on
    // bright snow and pale rock.
    ctx.save();
    Object.assign(ctx, { shadowColor: 'rgba(0, 0, 0, 0.85)', shadowBlur: 6, shadowOffsetY: 1 });
    text(ctx, l.credits);
    text(ctx, l.credits);
    ctx.restore();
  } else text(ctx, l.credits);
  if (l.qr && art.qr) drawQr(ctx, art.qr, l.qr, card);
}

/** Lines of a text box, each centred on its line height. */
function text(ctx: CanvasRenderingContext2D, b: TextBox, color = TONES[b.tone]) {
  ctx.font = css(b.font);
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  b.lines.forEach((line, i) => ctx.fillText(line, b.x, b.y + i * b.lineHeight + b.lineHeight / 2));
}

/** The sky band behind the title and the scrim behind the numbers; a story's scrim lightens under the reply bar. */
function drawBands(ctx: CanvasRenderingContext2D, l: PictureLayout) {
  const sky = ctx.createLinearGradient(0, 0, 0, l.sky);
  sky.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  sky.addColorStop(0.55, 'rgba(255, 255, 255, 0.55)');
  sky.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, l.w, l.sky);

  const top = l.h - l.scrim;
  const scrim = ctx.createLinearGradient(0, top, 0, l.h);
  const stops: [number, number][] = l.format === 'story' ? [[0, 0], [0.3, 0.7], [0.62, 0.84], [1, 0.4]] : [[0, 0], [0.32, 0.62], [1, 0.86]];
  for (const [at, a] of stops) scrim.addColorStop(at, `rgba(${SCRIM}, ${a})`);
  ctx.fillStyle = scrim;
  ctx.fillRect(0, top, l.w, l.scrim);
}

function drawCard(ctx: CanvasRenderingContext2D, b: Box) {
  ctx.save();
  Object.assign(ctx, { shadowColor: 'rgba(15, 23, 42, 0.18)', shadowBlur: 24, shadowOffsetY: 4, fillStyle: 'rgba(255, 255, 255, 0.94)' });
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 20);
  ctx.fill();
  ctx.restore();
}

/** Values big, labels small and in capitals, a thin rule between them. */
function drawNumbers(ctx: CanvasRenderingContext2D, l: PictureLayout, card: boolean) {
  const n = l.numbers!;
  const pad = card ? 22 : 30;
  ctx.textBaseline = 'alphabetic';
  n.items.forEach((item, i) => {
    const x = item.x + (i ? pad : 0);
    if (i) {
      ctx.fillStyle = card ? 'rgba(22, 32, 42, 0.15)' : 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(item.x, n.y, 2, n.h);
    }
    ctx.font = css(n.value);
    ctx.fillStyle = card ? INK : '#ffffff';
    // Barlow's figures stand about 0.7 of the size above the baseline.
    ctx.fillText(item.value, x, n.y + n.value.size * 0.86);
    ctx.font = css(n.label);
    ctx.fillStyle = card ? INK_2 : 'rgba(255, 255, 255, 0.75)';
    withSpacing(ctx, `${n.label.size * 0.06}px`, () => ctx.fillText(item.label.toUpperCase(), x, n.y + n.value.size + n.gap + n.label.size * 0.8));
  });
}

/** Letter spacing where the browser draws it (Chrome, Safari 18, Firefox 115); plain text elsewhere. */
function withSpacing(ctx: CanvasRenderingContext2D, spacing: string, draw: () => void) {
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if (!('letterSpacing' in c)) return draw();
  const before = c.letterSpacing!;
  c.letterSpacing = spacing;
  draw();
  c.letterSpacing = before;
}

const PROFILE_COLORS = {
  poster: { snow: '#ffffff', bare: '#a08c72', unseen: 'rgba(255, 255, 255, 0.45)', line: '#ffffff', hatchBack: 'rgba(255, 255, 255, 0.12)' },
  // On the white card, white snow would vanish: the map's light snow blue instead.
  card: { snow: '#6fb1ea', bare: '#a08c72', unseen: 'rgba(58, 69, 80, 0.45)', line: INK, hatchBack: 'rgba(58, 69, 80, 0.08)' },
};

/** Diagonal stripes for "not seen": clouds on every pass. */
function hatch(ctx: CanvasRenderingContext2D, card: boolean): CanvasPattern {
  const c = PROFILE_COLORS[card ? 'card' : 'poster'];
  const tile = Object.assign(document.createElement('canvas'), { width: 8, height: 8 });
  const t = tile.getContext('2d')!;
  t.fillStyle = c.hatchBack;
  t.fillRect(0, 0, 8, 8);
  t.strokeStyle = c.unseen;
  t.lineWidth = 3;
  // A line from corner to corner, and the two corner pieces, tile seamlessly.
  for (const [x0, y0, x1, y1] of [[0, 8, 8, 0], [-2, 2, 2, -2], [6, 10, 10, 6]]) {
    t.beginPath();
    t.moveTo(x0, y0);
    t.lineTo(x1, y1);
    t.stroke();
  }
  return ctx.createPattern(tile, 'repeat')!;
}

function drawProfile(ctx: CanvasRenderingContext2D, p: ProfileShape, card: boolean) {
  const c = PROFILE_COLORS[card ? 'card' : 'poster'];
  const stripes = hatch(ctx, card);
  for (const run of p.runs) {
    ctx.save();
    ctx.globalAlpha = (run.state === 'snow' ? 0.92 : 0.75) * (run.earlier ? EARLIER_PASS : 1);
    ctx.fillStyle = run.state === 'unseen' ? stripes : c[run.state];
    ctx.beginPath();
    run.polygon.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  Object.assign(ctx, { strokeStyle: c.line, lineWidth: card ? 2.5 : 3, lineJoin: 'round', lineCap: 'round' });
  ctx.beginPath();
  p.line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.restore();
}

/** A row of swatches with their labels, left to right from `x`, centred on `cy`. */
function keyRow(ctx: CanvasRenderingContext2D, keys: { swatch: Swatch; label: string }[], x: number, cy: number, font: Font, card: boolean) {
  const c = PROFILE_COLORS[card ? 'card' : 'poster'];
  const sw = Math.round(font.size * 1.25);
  const sh = Math.round(font.size * 0.45);
  ctx.font = css(font);
  ctx.textBaseline = 'middle';
  for (const k of keys) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, cy - sh / 2, sw, sh, sh / 2);
    if (k.swatch === 'unseen') {
      ctx.fillStyle = hatch(ctx, card);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = k.swatch === 'bare' ? c.bare : c.snow;
      ctx.globalAlpha = k.swatch === 'earlier' ? 0.92 * EARLIER_PASS : 0.92;
    }
    ctx.fill();
    ctx.restore();
    x += sw + 8;
    ctx.fillStyle = card ? INK_2 : TONES.dim;
    ctx.fillText(k.label, x, cy);
    x += ctx.measureText(k.label).width + font.size * 1.2;
  }
}

/** A view's legend: its title, then a colour bar with a tick at the start of each class, or a key. */
function drawLegend(ctx: CanvasRenderingContext2D, legend: PictureLegend, b: Box, card: boolean) {
  const size = Math.round((b.h - 16) / 2.6);
  const font: Font = { size, weight: 500 };
  const tone = card ? INK_2 : 'rgba(255, 255, 255, 0.85)';
  ctx.font = css(font);
  ctx.fillStyle = tone;
  ctx.textBaseline = 'middle';
  const lh = Math.round(size * 1.3);
  ctx.fillText(legend.title, b.x, b.y + lh / 2);
  if (legend.kind === 'keys') {
    keyRow(ctx, legend.keys, b.x, b.y + lh + 8 + lh / 2, font, card);
    return;
  }
  const barY = b.y + lh + 4;
  const barH = card ? 12 : 16;
  const cell = b.w / legend.colors.length;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(b.x, barY, b.w, barH, barH / 2);
  ctx.clip();
  legend.colors.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(b.x + i * cell, barY, cell + 0.5, barH);
  });
  ctx.restore();
  ctx.fillStyle = tone;
  legend.ticks.forEach((t, i) => ctx.fillText(t, b.x + i * cell, barY + barH + 4 + lh / 2));
}

/** The app icon, the name and the address; on the card the icon and the address. */
function drawBrand(ctx: CanvasRenderingContext2D, l: PictureLayout, icon: CanvasImageSource, card: boolean) {
  const b = l.brand;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.h, b.h, (b.h * 11) / 46);
  ctx.clip();
  ctx.drawImage(icon, b.x, b.y, b.h, b.h);
  ctx.restore();
  const x = b.x + b.h + Math.round(b.h * 0.3);
  ctx.textBaseline = 'middle';
  if (card) {
    ctx.font = css(b.address);
    ctx.fillStyle = TONES[b.tone];
    ctx.fillText(ADDRESS, x, b.y + b.h / 2);
    return;
  }
  ctx.font = css(b.name);
  ctx.fillStyle = TONES[b.tone];
  ctx.fillText(APP_NAME, x, b.y + b.h * 0.27);
  ctx.font = css(b.address);
  ctx.globalAlpha = 0.78;
  ctx.fillText(ADDRESS, x, b.y + b.h * 0.8);
  ctx.globalAlpha = 1;
}

/** The highest point's height in a dark pill pointing down at it, or the selected point's dot as on the map. */
function drawPin(ctx: CanvasRenderingContext2D, pin: Pin) {
  ctx.save();
  if (pin.label === null) {
    ctx.fillStyle = 'rgba(37, 99, 201, 0.18)';
    ctx.beginPath();
    ctx.arc(pin.x, pin.y, 30, 0, Math.PI * 2);
    ctx.fill();
    Object.assign(ctx, { fillStyle: '#ffffff', strokeStyle: ACCENT, lineWidth: 6 });
    ctx.beginPath();
    ctx.arc(pin.x, pin.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }
  const font: Font = { size: 26, weight: 700 };
  ctx.font = css(font);
  const w = ctx.measureText(pin.label).width + 32;
  const h = 26 + 16;
  const tip = pin.y - 8;
  const top = tip - 12 - h;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(pin.x - w / 2, top, w, h, h / 2);
  ctx.moveTo(pin.x - 9, top + h - 1);
  ctx.lineTo(pin.x, tip);
  ctx.lineTo(pin.x + 9, top + h - 1);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(pin.label, pin.x, top + h / 2 + 1);
  ctx.restore();
}

/** Dark modules on white, whole pixels each so the code stays sharp; the poster's code gets a white tile. */
function drawQr(ctx: CanvasRenderingContext2D, modules: boolean[][], b: Box, card: boolean) {
  const pad = card ? 0 : 12;
  const n = modules.length;
  const m = Math.floor((b.w - 2 * pad) / n);
  const size = m * n;
  const x0 = Math.round(b.x + (b.w - size) / 2);
  const y0 = Math.round(b.y + (b.h - size) / 2);
  if (!card) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 10);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  modules.forEach((row, y) => row.forEach((on, x) => on && ctx.fillRect(x0 + x * m, y0 + y * m, m, m)));
}
