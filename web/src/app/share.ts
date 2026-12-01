// Keeps the address bar on the current view, and the share button: it opens the share picture
// sheet (picture/sheet.ts), loaded on first use, whose "Copy link" shares the view link as the
// button did before.
import type * as maplibregl from 'maplibre-gl';
import { DEFAULT_EXAGGERATION, LAYER_KEYS, toHash, type ViewState } from '../viewState.ts';
import { track } from './analytics.ts';
import { $ } from './dom.ts';
import { icon } from './icons.ts';
import { isOn } from './switches.ts';
import { toast } from './toast.ts';

let viewNow: () => ViewState = () => {
  throw new Error('setupShare has not run');
};

/** The view as a link would carry it: camera, layers, day, forecast frame and sun time. */
export const currentView = (): ViewState => viewNow();

/**
 * Wires the address bar to the map and the layer switches. `parts` adds what the layers and the
 * day slider keep in a link (exaggeration, day, forecast frame, sun time); `selected` is the place
 * whose panel is open, for the share picture's pin. Returns `syncHash`, which updates the address
 * shortly after the last change.
 */
export function setupShare(map: maplibregl.Map, parts: () => Partial<ViewState>[], selected: () => [number, number] | null): () => void {
  viewNow = (): ViewState => {
    const c = map.getCenter();
    return Object.assign(
      {
        center: [c.lng, c.lat] as [number, number],
        zoom: map.getZoom(),
        pitch: map.getPitch(),
        bearing: map.getBearing(),
        exaggeration: DEFAULT_EXAGGERATION,
        layers: LAYER_KEYS.filter(isOn),
        day: null,
        frame: null,
        sun: null,
      },
      ...parts(),
    );
  };

  let hashTimer: number | undefined;
  const syncHash = () => {
    window.clearTimeout(hashTimer);
    hashTimer = window.setTimeout(() => window.history.replaceState(null, '', toHash(currentView())), 300);
  };
  map.on('moveend', syncHash);
  $('panel').addEventListener('change', syncHash);

  const openSheet = async (opener: HTMLElement, kind?: 'track') => {
    try {
      const { openPictureSheet } = await import('../picture/sheet.ts');
      openPictureSheet({ map, selected, opener, kind });
    } catch (e) {
      // The picture code did not load (offline, a deploy in between): share the link instead.
      console.warn('Share picture:', e);
      void shareViewLink();
    }
  };
  document.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    const share = target?.closest?.<HTMLElement>('[data-share]');
    const picture = target?.closest?.<HTMLElement>('[data-picture]');
    if (share) void openSheet(share);
    else if (picture) void openSheet(picture, 'track');
  });

  return syncHash;
}

/** Shares the link to the view: the system share sheet on phones, the clipboard elsewhere. */
export async function shareViewLink() {
  window.history.replaceState(null, '', toHash(currentView()));
  const url = window.location.href;
  track('share');
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      // The app's name, not the page title, which also carries search words.
      await navigator.share({ title: 'Cima Map', url });
      return;
    }
    await navigator.clipboard.writeText(url);
    toast('Link to this view copied.', { icon: icon('check-circle', 18), tone: 'ok' });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return;
    toast('Copy the address from the address bar to share this view.');
  }
}
