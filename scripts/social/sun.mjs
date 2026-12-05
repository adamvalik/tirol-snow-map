// Sun and shade for the reels that show the app's shade at the time of a GPX track (track --sun):
// local times in South Tyrol, and the wait for the app's shade, as in the sun reel.

import { TZ } from './core.mjs';

/** The parts of a time in South Tyrol, as strings: year, month, day, hour, minute, second. */
export const parts = (ms) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
/** "16:39" in South Tyrol. */
export const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

/**
 * Before the page loads: count the shade worker's requests and answers, so a frame is shot once
 * the last shade asked for is drawn (the camera moves on, so the finer shade is asked again for
 * each new place), and let the app's 8 s watchdog wait a minute. In the page, `__setSun(day,
 * minute, first)` sets the app's own sun date and slider as a person would and waits for the shade.
 */
export async function watchShade(page) {
  await page.addInitScript(() => {
    const st = window.setTimeout;
    window.setTimeout = (fn, ms, ...rest) => st(fn, ms === 8000 ? 60_000 : ms, ...rest);
    const shade = { asked: 0, drawn: 0 };
    const Base = window.Worker;
    window.Worker = class extends Base {
      constructor(...a) {
        super(...a);
        this.addEventListener('message', (e) => {
          if (e.data && typeof e.data.id === 'number' && 'coarse' in e.data) shade.drawn = Math.max(shade.drawn, e.data.id);
        });
      }
      postMessage(m, ...rest) {
        if (m && m.type === 'sun') shade.asked = Math.max(shade.asked, m.id);
        return super.postMessage(m, ...rest);
      }
    };
    window.__setSun = async (day, minute, first) => {
      const dateIn = document.getElementById('sun-date');
      const slider = document.getElementById('sun-time');
      slider.step = '0.01';
      if (dateIn.value !== day) {
        dateIn.value = day;
        dateIn.dispatchEvent(new Event('change'));
      }
      slider.value = String(minute);
      slider.dispatchEvent(new Event('input'));
      slider.dispatchEvent(new Event('change'));
      const start = performance.now();
      while (performance.now() - start < (first ? 120_000 : 70_000)) {
        await new Promise((r) => setTimeout(r, 30));
        if (shade.drawn >= shade.asked && (!first || document.body.dataset.shadowMs !== undefined)) break;
      }
      return { ms: Math.round(performance.now() - start), waiting: shade.asked - shade.drawn, label: document.getElementById('sun-label').textContent };
    };
  });
  page.on('console', (m) => {
    if (m.text().startsWith('Shadows:')) throw new Error(`The shade failed in the page: ${m.text()}`);
  });
}
