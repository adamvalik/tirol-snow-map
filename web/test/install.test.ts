import { describe, expect, it } from 'vitest';
import { installPlatform, installText } from '../src/app/install.ts';
import { introHtml } from '../src/app/whatsNew.ts';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPHONE_IG = `${IPHONE.replace(' Safari/604.1', '')} Instagram 356.0.0.0 (iPhone15,2; iOS 18_1; en_US)`;
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const ANDROID_WEBVIEW = 'Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';

describe('home screen hint', () => {
  it('picks the hint for phones in the browser', () => {
    expect(installPlatform(IPHONE, false, true)).toBe('ios');
    expect(installPlatform(IPHONE_IG, false, true)).toBe('ios-inapp');
    expect(installPlatform(ANDROID, false, true)).toBe('android');
    expect(installPlatform(ANDROID_WEBVIEW, false, true)).toBe('android-inapp');
  });

  it('gives none in the home screen app, on a computer or on a wide screen', () => {
    expect(installPlatform(IPHONE, true, true)).toBeNull();
    expect(installPlatform(ANDROID, true, true)).toBeNull();
    expect(installPlatform(DESKTOP, false, true)).toBeNull();
    expect(installPlatform(ANDROID, false, false)).toBeNull();
  });

  it('says where to tap, unless the browser offers its own prompt', () => {
    expect(installText('ios', false)).toContain('<strong>Add to Home Screen</strong>');
    expect(installText('ios-inapp', false)).toContain('in Safari');
    expect(installText('android', false)).toContain('browser menu');
    expect(installText('android', true)).not.toContain('menu');
    expect(installText('android', true)).toContain('full screen');
  });

  it('goes into the card when one is due', () => {
    expect(introHtml('welcome', '1.1.0', [], '<p class="install-hint">x</p>')).toContain('install-hint');
    expect(introHtml('welcome', '1.1.0', [])).not.toContain('install-hint');
  });
});
