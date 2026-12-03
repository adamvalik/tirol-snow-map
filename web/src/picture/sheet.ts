// The share picture sheet (docs/design/share-snapshot.md, "The sheet"): a live preview, the format,
// the title and a few switches, "Adjust view", and Share (phones), Download (computers) and Copy
// image where the browser can. Opened by the share button, and by "Picture of this track" in the
// track panel. It covers the whole screen, so the map can be resized behind it for the capture.

import type * as maplibregl from 'maplibre-gl';
import { track } from '../app/analytics.ts';
import { selectedDay } from '../app/day.ts';
import { icon } from '../app/icons.ts';
import { currentView, shareViewLink } from '../app/share.ts';
import { showTimelineDay, timelineDays } from '../app/timeline.ts';
import { toast } from '../app/toast.ts';
import { escapeHtml } from '../format.ts';
import { gpxTrack } from '../layers/gpx.ts';
import { pictureHash } from '../viewState.ts';
import { CaptureTimeout, RATIO } from './capture.ts';
import { type PictureChoices, type PictureRequest, trackPicture, viewPicture } from './content.ts';
import { toJpeg } from './frame.ts';
import { FORMATS, type PictureFormat } from './layout.ts';
import { type Picture, renderPicture } from './render.ts';
import { tourDay } from './texts.ts';

/** Once turned on, "Hide start and end" stays on for the next picture on this device. */
const HIDE_ENDS_KEY = 'picture-hide-ends';
/** Typing waits this long before the picture is made again. */
const TYPING_MS = 500;

interface Open {
  map: maplibregl.Map;
  selected: () => [number, number] | null;
  /** The button that opened the sheet, to give the focus back to. */
  opener?: HTMLElement;
  /** Open on the track picture; the default when a track is on the map anyway. */
  kind?: 'track';
}

const phone = () => matchMedia('(pointer: coarse)').matches;
const canShareFiles = () => {
  try {
    return phone() && !!navigator.canShare?.({ files: [new File([''], 'x.jpg', { type: 'image/jpeg' })] });
  } catch {
    return false;
  }
};
const canCopyImage = () => typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write && !phone();

function readHideEnds(): boolean {
  try {
    return localStorage.getItem(HIDE_ENDS_KEY) === '1';
  } catch {
    return false;
  }
}

function writeHideEnds(on: boolean) {
  try {
    if (on) localStorage.setItem(HIDE_ENDS_KEY, '1');
    else localStorage.removeItem(HIDE_ENDS_KEY);
  } catch {
    // Storage blocked: the switch is off again next time, which is all that is lost.
  }
}

let current: Sheet | null = null;

/** Opens the sheet, or brings the open one to the front. */
export function openPictureSheet(o: Open) {
  if (current) return;
  current = new Sheet(o);
}

class Sheet {
  private readonly el: HTMLElement;
  private readonly choices: PictureChoices;
  private request: PictureRequest | null = null;
  private picture: Picture | null = null;
  private jpeg: { blob: Blob; url: string } | null = null;
  private job: AbortController | null = null;
  private timer: number | undefined;
  private readonly tourDay: string | null;
  /** Leaves "Adjust view" as Cancel does, while it is open. */
  private leaveAdjust: (() => void) | null = null;

  constructor(private readonly o: Open) {
    const t = gpxTrack();
    this.tourDay = t ? tourDay(t.track.time) : null;
    const defaultFormat: PictureFormat = 'portrait';
    this.choices = {
      kind: t && (o.kind === 'track' || o.kind === undefined) ? 'track' : 'view',
      format: defaultFormat,
      title: null,
      numbers: true,
      qr: FORMATS[defaultFormat].qr,
      hideEnds: readHideEnds(),
      keepCamera: false,
    };
    this.el = document.createElement('section');
    this.el.className = 'picture-sheet';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'true');
    this.el.setAttribute('aria-labelledby', 'ps-title');
    this.el.innerHTML = this.html();
    document.body.append(this.el);
    document.body.classList.add('picture-open');
    this.wire();
    this.sync();
    this.el.querySelector<HTMLElement>('[data-ps-close]')!.focus();
    this.render(0);
  }

  private html(): string {
    const formats = (Object.keys(FORMATS) as PictureFormat[])
      .map((f) => `<button type="button" role="radio" class="ps-chip" data-format="${f}">${FORMATS[f].label}</button>`)
      .join('');
    const track = !!gpxTrack();
    const share = canShareFiles();
    return `
      <div class="ps-panel">
        <header class="ps-head">
          <h2 id="ps-title">Share a picture</h2>
          <button type="button" class="icon-btn" data-ps-close aria-label="Close">${icon('x', 20)}</button>
        </header>
        <div class="ps-body">
          <figure class="ps-preview" data-state="loading">
            <img alt="" />
            <figcaption class="ps-status" role="status" aria-live="polite">Making the picture…</figcaption>
          </figure>
          <div class="ps-controls">
            ${
              track
                ? `<div class="ps-chips" role="radiogroup" aria-label="Picture of">
                    <button type="button" role="radio" class="ps-chip" data-kind="track">${icon('route', 16)}Your track</button>
                    <button type="button" role="radio" class="ps-chip" data-kind="view">${icon('mountains', 16)}This view</button>
                  </div>
                  <label class="row ps-track-only"><span class="row-label">Hide start and end <span class="hint">300 m each</span></span><input type="checkbox" class="switch" data-choice="hideEnds" /></label>`
                : ''
            }
            <div class="ps-chips" role="radiogroup" aria-label="Format">${formats}</div>
            <label class="ps-field"><span>Title</span><input type="text" maxlength="60" autocomplete="off" data-ps-title /></label>
            <label class="row"><span class="row-label">Numbers</span><input type="checkbox" class="switch" data-choice="numbers" /></label>
            <label class="row"><span class="row-label">QR code <span class="hint">to scan from a screen</span></span><input type="checkbox" class="switch" data-choice="qr" /></label>
            ${
              // Only when the tour day is an earlier day of the timeline: today's snow is on the map already.
              track && this.tourDay && timelineDays().slice(0, -1).includes(this.tourDay)
                ? `<label class="row ps-track-only"><span class="row-label">Snow on the day of the tour</span><input type="checkbox" class="switch" data-ps-tourday /></label>`
                : ''
            }
            <button type="button" class="btn ps-adjust" data-ps-adjust>${icon('frame-corners', 16)}Adjust view</button>
            <p class="ps-note ps-track-only">The track stays on this device. The copied link opens the view without it.</p>
          </div>
        </div>
        <footer class="ps-foot">
          <button type="button" class="btn" data-ps-link>${icon('link-simple', 16)}${phone() ? 'Share link' : 'Copy link'}</button>
          ${canCopyImage() ? `<button type="button" class="btn" data-ps-copy disabled>${icon('copy', 16)}Copy image</button>` : ''}
          <button type="button" class="btn ps-primary" data-ps-save disabled>${share ? `${icon('share-network', 16)}Share` : `${icon('download-simple', 16)}Download`}</button>
        </footer>
      </div>`;
  }

  private q<T extends HTMLElement = HTMLElement>(sel: string): T | null {
    return this.el.querySelector<T>(sel);
  }

  /** Shows the choices in the controls. */
  private sync() {
    const c = this.choices;
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-format]')) b.setAttribute('aria-checked', String(b.dataset.format === c.format));
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-kind]')) b.setAttribute('aria-checked', String(b.dataset.kind === c.kind));
    for (const i of this.el.querySelectorAll<HTMLInputElement>('[data-choice]')) i.checked = !!c[i.dataset.choice as 'numbers' | 'qr' | 'hideEnds'];
    for (const e of this.el.querySelectorAll<HTMLElement>('.ps-track-only')) e.hidden = c.kind !== 'track';
    const day = this.q<HTMLInputElement>('[data-ps-tourday]');
    if (day) day.checked = selectedDay() === this.tourDay;
    const adjust = this.q('[data-ps-adjust]')!;
    adjust.innerHTML = `${icon('frame-corners', 16)}${c.keepCamera ? 'Adjust view again' : 'Adjust view'}`;
  }

  private wire() {
    this.el.addEventListener('click', (e) => {
      const t = e.target as Element;
      if (t === this.el || t.closest('[data-ps-close]')) return this.close();
      const format = t.closest<HTMLElement>('[data-format]')?.dataset.format as PictureFormat | undefined;
      if (format && format !== this.choices.format) {
        // A format brings its own QR default: on for Wide, where it can be scanned off a screen.
        this.choices.qr = FORMATS[format].qr;
        this.choices.format = format;
        // The outline set with "Adjust view" had the old format's shape.
        this.choices.keepCamera = false;
        this.choices.viewWidth = undefined;
        this.changed(0, true);
      }
      const kind = t.closest<HTMLElement>('[data-kind]')?.dataset.kind as 'track' | 'view' | undefined;
      if (kind && kind !== this.choices.kind) {
        this.choices.kind = kind;
        this.choices.title = null;
        this.choices.keepCamera = false;
        this.choices.viewWidth = undefined;
        this.changed(0, true);
      }
      if (t.closest('[data-ps-adjust]')) this.adjust();
      if (t.closest('[data-ps-save]')) this.save();
      if (t.closest('[data-ps-copy]')) this.copyImage();
      if (t.closest('[data-ps-link]')) void shareViewLink();
      if (t.closest('[data-ps-retry]')) this.render(0, true);
    });
    this.el.addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      const key = input.dataset.choice as 'numbers' | 'qr' | 'hideEnds' | undefined;
      if (key) {
        this.choices[key] = input.checked;
        if (key === 'hideEnds') writeHideEnds(input.checked);
        // Hiding the ends changes the track the camera fits.
        this.changed(0, key === 'hideEnds');
      }
      if (input.matches('[data-ps-tourday]')) void this.tourDaySnow(input.checked);
    });
    this.q<HTMLInputElement>('[data-ps-title]')!.addEventListener('input', (e) => {
      const v = (e.target as HTMLInputElement).value.trim();
      this.choices.title = v && v !== this.request?.title ? v : null;
      this.changed(TYPING_MS);
    });
    this.el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
    });
  }

  /** The choices changed: make the picture again; `fresh` when the map or the camera changed too. */
  private changed(delay: number, fresh = false) {
    this.sync();
    this.render(delay, fresh);
  }

  /** Puts the tour day's snow on the map (or today's again) and makes the picture again. */
  private async tourDaySnow(on: boolean) {
    const day = on ? this.tourDay : timelineDays().at(-1);
    this.state('loading', 'Loading the snow of that day…');
    if (day) await showTimelineDay(day);
    this.changed(0, true);
  }

  private state(s: 'loading' | 'ready' | 'error', text = '') {
    const fig = this.q('.ps-preview')!;
    fig.dataset.state = s;
    const status = this.q('.ps-status')!;
    status.innerHTML = s === 'error' ? `${escapeHtml(text)} <button type="button" class="btn" data-ps-retry>Try again</button>` : escapeHtml(text);
    const ready = s === 'ready';
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('[data-ps-save], [data-ps-copy]')) b.disabled = !ready;
  }

  /** Makes the picture after `delay` ms; a newer call cancels an older one. */
  private render(delay: number, fresh = false) {
    window.clearTimeout(this.timer);
    this.job?.abort();
    if (fresh) this.picture = null;
    this.state('loading', 'Making the picture…');
    this.timer = window.setTimeout(() => void this.make(), delay);
  }

  private async make() {
    const job = (this.job = new AbortController());
    const c = this.choices;
    try {
      const request = c.kind === 'track' ? await trackPicture(c) : await viewPicture(c, this.o.map, this.o.selected());
      if (!request || job.signal.aborted) return;
      this.request = request;
      const title = this.q<HTMLInputElement>('[data-ps-title]')!;
      if (document.activeElement !== title) title.value = c.title ?? request.title;
      const base = currentView();
      const link = (cam: Picture['capture']['camera']) =>
        `${location.origin}${location.pathname}${pictureHash({ ...base, center: cam.center, zoom: cam.zoom, bearing: cam.bearing, pitch: cam.pitch })}`;
      const picture = await renderPicture(this.o.map, { ...request.spec, link, signal: job.signal }, this.picture);
      const blob = await toJpeg(picture.canvas);
      if (job.signal.aborted) return;
      this.picture = picture;
      if (this.jpeg) URL.revokeObjectURL(this.jpeg.url);
      this.jpeg = { blob, url: URL.createObjectURL(blob) };
      const img = this.q<HTMLImageElement>('.ps-preview img')!;
      img.src = this.jpeg.url;
      img.alt = `Picture: ${c.title ?? request.title}`;
      this.state('ready');
    } catch (e) {
      if (job.signal.aborted || (e instanceof DOMException && e.name === 'AbortError')) return;
      console.warn('Share picture:', e);
      this.state('error', e instanceof CaptureTimeout ? 'The map did not finish loading.' : 'The picture could not be made.');
    }
  }

  /** The picture as a file, and the toast's words for the link that goes with it. */
  private file(): File | null {
    if (!this.jpeg || !this.request) return null;
    return new File([this.jpeg.blob], this.request.fileName, { type: 'image/jpeg' });
  }

  private counted() {
    track(`share-picture/${this.choices.format}-${this.choices.kind}`);
  }

  /**
   * Share or download. Share must be called within the tap, before anything else is awaited: the
   * picture is ready when the button is enabled, and the link goes to the clipboard first.
   */
  private save() {
    const file = this.file();
    if (!file) return;
    const link = this.picture?.link ?? null;
    const copied = link && navigator.clipboard?.writeText ? navigator.clipboard.writeText(link).then(() => true, () => false) : Promise.resolve(false);
    const done = async (what: string) => {
      const ok = await copied;
      toast(ok ? `${what} Link copied: paste it in the activity description or as a link sticker.` : what, { icon: icon('check-circle', 18), tone: 'ok' });
    };
    const title = this.choices.title ?? this.request?.title ?? 'Cima Map';
    this.counted();
    if (canShareFiles()) {
      navigator
        // The text goes along as the message or caption in chats (Messenger, WhatsApp); apps that
        // only take a picture (Instagram, Strava, Photos) leave it out, and the link is copied too.
        .share({ files: [file], text: link ? `${title}\n${link}` : title })
        .then(() => done('Picture shared.'))
        .catch((e: unknown) => {
          if (e instanceof DOMException && e.name === 'AbortError') return;
          this.download(file);
          void done('Picture saved.');
        });
      return;
    }
    this.download(file);
    void done('Picture saved.');
  }

  private download(file: File) {
    const a = Object.assign(document.createElement('a'), { href: this.jpeg!.url, download: file.name });
    document.body.append(a);
    a.click();
    a.remove();
  }

  /** Copies the picture as a PNG, the image type clipboards take. */
  private copyImage() {
    const canvas = this.picture?.canvas;
    if (!canvas) return;
    const png = new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no PNG'))), 'image/png'));
    this.counted();
    navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]).then(
      () => toast('Picture copied.', { icon: icon('check-circle', 18), tone: 'ok' }),
      () => toast('This browser could not copy the picture. Use Download instead.'),
    );
  }

  /**
   * "Adjust view": the sheet steps aside and the map itself takes the picture's shape, at the
   * picture's camera, so what it shows is what the picture shows (with a tilted camera the view
   * depends on the map's shape, so an outline over the full map would only come close). Pan, zoom
   * and turn; Done keeps that camera for the picture, Cancel puts the map back.
   */
  private adjust() {
    this.job?.abort();
    window.clearTimeout(this.timer);
    const map = this.o.map;
    const el = map.getContainer();
    const { w, h } = FORMATS[this.choices.format];
    // The largest of the picture's shape that fits the screen, with room for the bar below.
    const width = Math.round(Math.min(window.innerWidth - 32, ((window.innerHeight - 140) * w) / h));
    const height = Math.round((width * h) / w);
    const left = Math.round((window.innerWidth - width) / 2);
    const top = Math.max(16, Math.round((window.innerHeight - 110 - height) / 2));
    const before = {
      style: el.getAttribute('style'),
      minZoom: map.getMinZoom(),
      camera: { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() },
    };
    this.el.hidden = true;
    document.body.classList.add('picture-adjusting');
    Object.assign(el.style, { inset: 'auto', left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    // A picture of the whole island lies under the app's own minimum zoom.
    map.setMinZoom(Math.min(before.minZoom, 5));
    map.resize();
    const pic = this.picture?.capture.pictureCamera;
    if (pic) map.jumpTo({ center: pic.center, bearing: pic.bearing, pitch: pic.pitch, zoom: pic.zoom - Math.log2(w / RATIO / width) });
    const outline = document.createElement('div');
    outline.className = 'ps-outline';
    Object.assign(outline.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    const bar = document.createElement('div');
    bar.className = 'ps-adjust-bar';
    bar.innerHTML = `<span>Move the map to frame the picture.</span>
      <button type="button" class="btn" data-adjust="cancel">Cancel</button>
      <button type="button" class="btn ps-primary" data-adjust="done">Done</button>`;
    document.body.append(outline, bar);
    const finish = (which: 'done' | 'cancel') => {
      if (before.style === null) el.removeAttribute('style');
      else el.setAttribute('style', before.style);
      map.resize();
      if (which === 'done') {
        // The map is back at full size with the same camera; the capture shows the part that
        // was in the outline.
        this.choices.keepCamera = true;
        this.choices.viewWidth = width;
      } else map.jumpTo(before.camera);
      map.setMinZoom(before.minZoom);
      outline.remove();
      bar.remove();
      this.leaveAdjust = null;
      document.body.classList.remove('picture-adjusting');
      this.el.hidden = false;
      this.q<HTMLElement>('[data-ps-adjust]')!.focus();
      this.changed(0, which === 'done');
    };
    this.leaveAdjust = () => finish('cancel');
    bar.querySelector<HTMLElement>('[data-adjust="done"]')!.focus();
    bar.addEventListener('click', (e) => {
      const which = (e.target as Element).closest<HTMLElement>('[data-adjust]')?.dataset.adjust;
      if (which === 'done' || which === 'cancel') finish(which);
    });
  }

  private close() {
    this.job?.abort();
    window.clearTimeout(this.timer);
    if (this.jpeg) URL.revokeObjectURL(this.jpeg.url);
    this.leaveAdjust?.();
    this.el.remove();
    document.body.classList.remove('picture-open', 'picture-adjusting');
    current = null;
    this.o.opener?.focus();
  }
}
