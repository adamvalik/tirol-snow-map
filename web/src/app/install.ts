// Phones in the browser: a hint to add the app to the home screen, where it opens full screen
// without the browser bars (#60). One line in the card of the first visit (whatsNew.ts) and one in
// the About tab until it is closed there. iOS has no install prompt, so the line says where to tap;
// on Android it is a button for the browser's own prompt where the browser offers one (Chrome), and
// says where to look otherwise. In an app's own browser (Instagram, Facebook) a page cannot be added,
// so the line says to open it in the real browser first. Only "closed" is kept, in localStorage.
import { track } from './analytics.ts';
import { icon } from './icons.ts';

const CLOSED_KEY = 'snowmap-install-hint';

export type InstallPlatform = 'ios' | 'android' | 'ios-inapp' | 'android-inapp';

/** The browser's install prompt (Chrome's `beforeinstallprompt`), not in the DOM types. */
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPrompt | null = null;

/** Which hint a browser gets, or null: none on a computer or a tablet, nor in the home screen app itself. */
export function installPlatform(ua: string, standalone: boolean, phone: boolean): InstallPlatform | null {
  if (standalone || !phone) return null;
  const inApp = /Instagram|FBAN|FBAV|FB_IAB|Line\/|LinkedInApp|Snapchat|TikTok|musical_ly/.test(ua);
  if (/iPhone|iPod/.test(ua)) return inApp ? 'ios-inapp' : 'ios';
  if (/Android/.test(ua)) return inApp || /; wv\)/.test(ua) ? 'android-inapp' : 'android';
  return null;
}

/** The hint's words for a platform; `prompt` when the browser offered its install prompt (the button follows). */
export function installText(platform: InstallPlatform, prompt: boolean): string {
  const why = 'Use it as a full screen app:';
  switch (platform) {
    case 'ios':
      return `${why} tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.`;
    case 'ios-inapp':
      return `${why} open this page in Safari (<strong>⋯</strong> menu), then tap <strong>Share</strong> and <strong>Add to Home Screen</strong>.`;
    case 'android':
      return prompt ? why : `${why} in the browser menu <strong>⋮</strong>, tap <strong>Add to Home screen</strong>.`;
    case 'android-inapp':
      return `${why} open this page in your browser (<strong>⋮</strong> menu), then add it to the home screen there.`;
  }
}

function standalone(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function closed(): boolean {
  try {
    return window.localStorage.getItem(CLOSED_KEY) === 'closed';
  } catch {
    return false;
  }
}

function markClosed() {
  try {
    window.localStorage.setItem(CLOSED_KEY, 'closed');
  } catch {
    // Storage blocked: the line comes back next time, which is all that is lost.
  }
}

function platform(): InstallPlatform | null {
  // The same width as layout.ts's isPhone, asked here so the tests can load this module without a window.
  return closed() ? null : installPlatform(navigator.userAgent, standalone(), matchMedia('(max-width: 700px)').matches);
}

function inner(p: InstallPlatform, where: 'card' | 'about'): string {
  const button = p === 'android' && deferred ? ' <button type="button" class="link-btn" data-install>Add to home screen</button>' : '';
  const close = where === 'about' ? `<button type="button" class="icon-btn" data-install-close aria-label="Hide this hint">${icon('x', 16)}</button>` : '';
  return `<span class="install-icon" aria-hidden="true">${icon('download-simple', 18)}</span><span class="install-text">${installText(p, !!deferred)}${button}</span>${close}`;
}

/** The hint for the welcome card or the About tab, or '' where none is due. */
export function installHintHtml(where: 'card' | 'about'): string {
  const p = platform();
  return p ? `<p class="install-hint install-${where}" data-install-hint="${where}">${inner(p, where)}</p>` : '';
}

function redraw() {
  const p = platform();
  for (const el of document.querySelectorAll<HTMLElement>('[data-install-hint]')) {
    if (p) el.innerHTML = inner(p, el.dataset.installHint === 'about' ? 'about' : 'card');
    else el.remove();
  }
}

/** Listens for the browser's install prompt, the hint's buttons and an install. Call once at start. */
export function setupInstall() {
  addEventListener('beforeinstallprompt', (e) => {
    // Keep the browser's prompt for the hint's button instead of its own mini bar.
    e.preventDefault();
    deferred = e as InstallPrompt;
    redraw();
  });
  addEventListener('appinstalled', () => {
    deferred = null;
    markClosed();
    redraw();
    track('install/added');
  });
  document.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    if (target?.closest?.('[data-install-close]')) {
      markClosed();
      redraw();
      track('install/closed');
    } else if (target?.closest?.('[data-install]') && deferred) {
      const prompt = deferred;
      deferred = null;
      track('install/prompt');
      void prompt.prompt().then(() => redraw());
    }
  });
}
