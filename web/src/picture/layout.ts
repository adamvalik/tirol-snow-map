// Where everything goes on a share picture (docs/design/share-snapshot.md, "The frame"). A pure
// function of the format and the texts: it measures text with the function it is given (canvas
// `measureText` in the app, an estimate in the tests), so it can be tested and reused for the
// link preview. Sizes are in pixels of the exported picture.
//
// Poster (portrait, story, square): the map edge to edge, a white sky band with the title at the
// top, a dark scrim with the numbers, the profile, the brand row and the credits at the bottom.
// Card (wide): a white card in the bottom left corner, the credits outside it.
// The camera's free box is the space the frame leaves for the track.

import type { PictureNumber } from './texts.ts';

export type PictureFormat = 'portrait' | 'story' | 'square' | 'wide';
export type FrameStyle = 'poster' | 'card';

export interface FormatSpec {
  w: number;
  h: number;
  frame: FrameStyle;
  /** Whether the QR code is on until the person turns it off. */
  qr: boolean;
  /** The chip's name in the sheet. */
  label: string;
}

export const FORMATS: Record<PictureFormat, FormatSpec> = {
  portrait: { w: 1080, h: 1440, frame: 'poster', qr: false, label: '3:4' },
  story: { w: 1080, h: 1920, frame: 'poster', qr: false, label: 'Story' },
  square: { w: 1080, h: 1080, frame: 'poster', qr: false, label: 'Square' },
  wide: { w: 1920, h: 1080, frame: 'card', qr: true, label: 'Wide' },
};

/** Instagram covers this much of a story with its own bar (top) and the reply field (bottom). */
export const STORY_COVERED = { top: 250, bottom: 340 };

export type Weight = 400 | 500 | 600 | 700;
export interface Font {
  size: number;
  weight: Weight;
}
/** Width in pixels of `text` set in Barlow at `font`. */
export type Measure = (text: string, font: Font) => number;

/** The colours the frame draws text in: dark on the sky and the card, light on the scrim. */
export type Tone = 'ink' | 'ink-2' | 'white' | 'dim';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Text broken into lines that fit `w`; `y` is the top of the first line. */
export interface TextBox extends Box {
  lines: string[];
  font: Font;
  lineHeight: number;
  tone: Tone;
}

export interface NumbersRow extends Box {
  items: (PictureNumber & { x: number })[];
  value: Font;
  label: Font;
  /** Gap between a value and its label. */
  gap: number;
}

export interface PictureContent {
  kind: 'track' | 'view';
  title: string;
  subline: string | null;
  /** A track's numbers, or a view's one hero number; empty when "numbers" is off or there are none. */
  numbers: PictureNumber[];
  /** Track pictures: the elevation profile with the snow along it. */
  profile: boolean;
  /** The pass line under the profile's legend ("29% of the track seen on …"). */
  passLine: string | null;
  /** View pictures: the legend of the hero's layer. */
  legend: boolean;
  credits: string;
  qr: boolean;
}

export interface PictureLayout {
  format: PictureFormat;
  w: number;
  h: number;
  frame: FrameStyle;
  /** Poster: heights of the white sky band and the dark scrim, from the top and the bottom edge. */
  sky: number;
  scrim: number;
  /** Card: the white card. */
  card: Box | null;
  title: TextBox;
  subline: TextBox | null;
  numbers: NumbersRow | null;
  profile: Box | null;
  /** The profile's legend row ("snow, bare, not seen"), one line. */
  profileKey: TextBox | null;
  passLine: TextBox | null;
  legend: Box | null;
  /** The app icon, the name and the address; `h` is the icon's size. */
  brand: Box & { name: Font; address: Font; tone: Tone };
  credits: TextBox;
  qr: Box | null;
  /** Where the camera puts the track: clear of the title, the numbers and Instagram's zones. */
  free: Box;
}

/** `text` cut with "…" to fit `w`: whole words while there are several, letters from a single long word. */
function cut(text: string, w: number, font: Font, measure: Measure): string {
  let t = text;
  while (t.length > 1 && measure(`${t}…`, font) > w) t = t.includes(' ') ? t.slice(0, t.lastIndexOf(' ')) : t.slice(0, -1);
  return `${t}…`;
}

/**
 * Breaks `text` into lines of at most `w` at spaces. Past `max` lines the last one is cut with "…",
 * and so is a single word wider than `w`.
 */
export function wrap(text: string, w: number, font: Font, measure: Measure, max = Infinity): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (!line || measure(next, font) <= w) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  const kept = lines.slice(0, max).map((l) => (measure(l, font) > w ? cut(l, w, font, measure) : l));
  if (lines.length > max) kept[max - 1] = cut(`${lines[max - 1]} ${lines.slice(max).join(' ')}`, w, font, measure);
  return kept;
}

const textBox = (text: string, x: number, y: number, w: number, font: Font, tone: Tone, measure: Measure, max: number, lh = 1.2): TextBox => {
  const lines = wrap(text, w, font, measure, max);
  const lineHeight = Math.round(font.size * lh);
  return { x, y, w, h: lines.length * lineHeight, lines, font, lineHeight, tone };
};

/**
 * The title at `size`, made smaller (down to three quarters) to stay on one line, then on up to two
 * lines: bilingual names are long ("Wilde Kreuzspitze / Picco della Croce").
 */
function titleBox(title: string, x: number, y: number, w: number, size: number, tone: Tone, measure: Measure): TextBox {
  let s = size;
  while (s - 2 >= size * 0.75 && measure(title, { size: s, weight: 700 }) > w) s -= 2;
  return textBox(title, x, y, w, { size: s, weight: 700 }, tone, measure, 2, 1.05);
}

/** Sizes per poster format (the design's frame section, measured on the mock-ups). */
const POSTER = {
  portrait: { top: 64, bottom: 56, title: 78, sub: 32, value: 66, hero: 92, label: 22, profile: 120, key: 21, brand: 1, credit: 17 },
  story: { top: 290, bottom: 370, title: 96, sub: 36, value: 72, hero: 118, label: 24, profile: 130, key: 21, brand: 1.1, credit: 18 },
  square: { top: 56, bottom: 44, title: 64, sub: 28, value: 52, hero: 92, label: 21, profile: 72, key: 19, brand: 0.95, credit: 16 },
};

const MARGIN = 72;
/** A scannable code: about 3.5 px per module of a version 6 code, with its quiet zone. */
const QR_SIZE = 180;
/** Room above the track for the highest point's pin, and at the sides of the free box. */
const PIN_ROOM = 70;
const SIDE = 140;

function poster(format: Exclude<PictureFormat, 'wide'>, c: PictureContent, measure: Measure): PictureLayout {
  const { w, h } = FORMATS[format];
  const L = POSTER[format];
  const inner = w - 2 * MARGIN;

  // Top, downwards: the title and the subline on the sky band.
  const title = titleBox(c.title, MARGIN, L.top, inner, L.title, 'ink', measure);
  const subline = c.subline
    ? textBox(c.subline, MARGIN, title.y + title.h + 14, inner, { size: L.sub, weight: 500 }, 'ink-2', measure, 3, 1.25)
    : null;
  const textBottom = (subline ?? title).y + (subline ?? title).h;

  // Bottom, upwards: credits, brand row (with the QR beside them), then the snow, then the numbers.
  const u = L.brand;
  const qr = c.qr ? QR_SIZE : 0;
  const creditW = inner - (qr ? qr + 32 : 0);
  let y = h - L.bottom;
  const creditFont: Font = { size: L.credit, weight: 400 };
  const creditLines = wrap(c.credits, creditW, creditFont, measure, 3);
  const creditLh = Math.round(L.credit * 1.3);
  y -= creditLines.length * creditLh;
  const credits: TextBox = { x: MARGIN, y, w: creditW, h: creditLines.length * creditLh, lines: creditLines, font: creditFont, lineHeight: creditLh, tone: 'dim' };
  y -= 18;
  const icon = Math.round(46 * u);
  y -= icon;
  const brand = { x: MARGIN, y, w: creditW, h: icon, name: { size: Math.round(28 * u), weight: 600 as Weight }, address: { size: Math.round(22 * u), weight: 500 as Weight }, tone: 'white' as Tone };
  const qrBox = qr ? { x: w - MARGIN - qr, y: Math.min(brand.y, h - L.bottom - qr), w: qr, h: qr } : null;
  y = Math.min(y, qrBox ? qrBox.y : y) - 28;

  let passLine: TextBox | null = null;
  let profileKey: TextBox | null = null;
  let profile: Box | null = null;
  let legend: Box | null = null;
  if (c.kind === 'track' && c.profile) {
    if (c.passLine) {
      const pl = wrap(c.passLine, inner, { size: L.key + 1, weight: 500 }, measure, 2);
      const lh = Math.round((L.key + 1) * 1.3);
      y -= pl.length * lh;
      passLine = { x: MARGIN, y, w: inner, h: pl.length * lh, lines: pl, font: { size: L.key + 1, weight: 500 }, lineHeight: lh, tone: 'white' };
      y -= 8;
    }
    const kh = Math.round(L.key * 1.3);
    y -= kh;
    profileKey = { x: MARGIN, y, w: inner, h: kh, lines: [], font: { size: L.key, weight: 500 }, lineHeight: kh, tone: 'dim' };
    y -= 12 + L.profile;
    profile = { x: MARGIN, y, w: inner, h: L.profile };
    y -= 30;
  } else if (c.legend) {
    const lh = Math.round(L.label * 1.3) * 2 + 16;
    y -= lh;
    legend = { x: MARGIN, y, w: Math.min(inner, 560), h: lh };
    y -= 34;
  }

  let numbers: NumbersRow | null = null;
  if (c.numbers.length) {
    const hero = c.kind === 'view';
    const value: Font = { size: hero ? L.hero : L.value, weight: 700 };
    const label: Font = { size: L.label, weight: 500 };
    const nh = value.size + 8 + label.size;
    y -= nh;
    const col = inner / c.numbers.length;
    numbers = { x: MARGIN, y, w: inner, h: nh, value, label, gap: 8, items: c.numbers.map((n, i) => ({ ...n, x: MARGIN + i * col })) };
  }
  const bottomTop = y;

  // The scrim starts well above the numbers so they sit on its dark part; the sky band ends
  // well below the subline.
  const scrim = Math.min(h, h - bottomTop + (format === 'story' ? 260 : 170));
  const sky = Math.max(format === 'story' ? 640 : 330, textBottom + 110);

  const freeTop = textBottom + PIN_ROOM;
  const freeBottom = bottomTop - 40;
  const free = { x: SIDE, y: freeTop, w: w - 2 * SIDE, h: Math.max(0, freeBottom - freeTop) };
  return { format, w, h, frame: 'poster', sky, scrim, card: null, title, subline, numbers, profile, profileKey, passLine, legend, brand, credits, qr: qrBox, free };
}

function card(c: PictureContent, measure: Measure): PictureLayout {
  const { w, h } = FORMATS.wide;
  const out = 56;
  const pad = 34;
  const textW = 640;
  const qr = c.qr ? 190 : 0;
  const x = out + pad;
  let y = 0;
  const title = titleBox(c.title, x, y, textW, 52, 'ink', measure);
  y += title.h;
  const subline = c.subline ? textBox(c.subline, x, y + 8, textW, { size: 26, weight: 500 }, 'ink-2', measure, 3, 1.25) : null;
  if (subline) y = subline.y + subline.h;

  let numbers: NumbersRow | null = null;
  if (c.numbers.length) {
    y += 20;
    const value: Font = { size: c.kind === 'view' ? 56 : 44, weight: 700 };
    const label: Font = { size: 18, weight: 500 };
    const nh = value.size + 6 + label.size;
    const col = textW / Math.max(c.numbers.length, 2);
    numbers = { x, y, w: textW, h: nh, value, label, gap: 6, items: c.numbers.map((n, i) => ({ ...n, x: x + i * col })) };
    y += nh;
  }
  let profile: Box | null = null;
  let profileKey: TextBox | null = null;
  let passLine: TextBox | null = null;
  let legend: Box | null = null;
  if (c.kind === 'track' && c.profile) {
    profile = { x, y: y + 20, w: textW, h: 90 };
    y = profile.y + profile.h + 10;
    profileKey = { x, y, w: textW, h: 24, lines: [], font: { size: 18, weight: 500 }, lineHeight: 24, tone: 'ink-2' };
    y += 24;
    if (c.passLine) {
      passLine = textBox(c.passLine, x, y + 6, textW, { size: 19, weight: 500 }, 'ink', measure, 2, 1.3);
      y = passLine.y + passLine.h;
    }
  } else if (c.legend) {
    legend = { x, y: y + 20, w: 420, h: 62 };
    y = legend.y + legend.h;
  }
  const brand = { x, y: y + 18, w: textW, h: 30, name: { size: 21, weight: 600 as Weight }, address: { size: 21, weight: 500 as Weight }, tone: 'ink-2' as Tone };
  y = brand.y + brand.h;

  // The card's contents were laid out from y = 0; move them down so the card sits on the bottom edge.
  const contentH = Math.max(y, qr);
  const cardBox = { x: out, y: h - out - contentH - 2 * pad, w: 2 * pad + textW + (qr ? 34 + qr : 0), h: contentH + 2 * pad };
  const dy = cardBox.y + pad;
  const shift = <T extends Box | null>(b: T): T => (b ? { ...b, y: b.y + dy } : b);
  const qrBox = qr ? { x: cardBox.x + pad + textW + 34, y: cardBox.y + pad + (contentH - qr) / 2, w: qr, h: qr } : null;
  if (numbers) numbers = { ...numbers, y: numbers.y + dy };

  const creditFont: Font = { size: 17, weight: 400 };
  const creditX = cardBox.x + cardBox.w + 40;
  const credits = textBox(c.credits, creditX, 0, w - 40 - creditX, creditFont, 'white', measure, 3, 1.3);
  credits.y = h - 22 - credits.h;

  // The track goes beside the card or above it, whichever leaves more room.
  const beside = { x: cardBox.x + cardBox.w + 80, y: 80, w: w - (cardBox.x + cardBox.w + 80) - 80, h: credits.y - 40 - 80 };
  const above = { x: SIDE, y: 80 + PIN_ROOM, w: w - 2 * SIDE, h: cardBox.y - 40 - (80 + PIN_ROOM) };
  const free = beside.w * beside.h >= above.w * above.h ? { ...beside, y: beside.y + PIN_ROOM, h: beside.h - PIN_ROOM } : above;

  return {
    format: 'wide',
    w,
    h,
    frame: 'card',
    sky: 0,
    scrim: 0,
    card: cardBox,
    title: shift(title),
    subline: shift(subline),
    numbers,
    profile: shift(profile),
    profileKey: shift(profileKey),
    passLine: shift(passLine),
    legend: shift(legend),
    brand: shift(brand),
    credits,
    qr: qrBox,
    free,
  };
}

/** Room kept clear of summit labels around each part of the frame, in picture pixels. */
const CLEAR = 16;

/** Gap between two numbers and the rule between them, as `frame.ts` draws them on a poster. */
const NUMBER_PAD = 30;

/**
 * Where the frame draws over the map, each part with `CLEAR` around it: the texts, the numbers, the
 * profile, the legend, the brand row, the credits and the QR code, or the whole card. The numbers
 * end where their last value or label ends, so a view's one number keeps the labels beside it. The
 * capture leaves out the summit labels that touch these boxes (#144).
 */
export function drawnBoxes(l: PictureLayout, measure: Measure): Box[] {
  let numbers: Box | null = null;
  if (l.numbers) {
    const n = l.numbers;
    const last = n.items[n.items.length - 1];
    // Labels are drawn in capitals with 0.06 of the size between letters.
    const label = measure(last.label.toUpperCase(), n.label) + last.label.length * n.label.size * 0.06;
    const end = last.x + (n.items.length > 1 ? NUMBER_PAD : 0) + Math.max(measure(last.value, n.value), label);
    numbers = { x: n.x, y: n.y, w: Math.min(n.w, end - n.x), h: n.h };
  }
  const parts = l.card ? [l.card, l.credits] : [l.title, l.subline, numbers, l.profile, l.profileKey, l.passLine, l.legend, l.brand, l.credits, l.qr];
  return parts.filter((b): b is Box => b !== null).map((b) => ({ x: b.x - CLEAR, y: b.y - CLEAR, w: b.w + 2 * CLEAR, h: b.h + 2 * CLEAR }));
}

/** The frame's layout for a format and its texts. */
export function pictureLayout(format: PictureFormat, content: PictureContent, measure: Measure): PictureLayout {
  return format === 'wide' ? card(content, measure) : poster(format, content, measure);
}
