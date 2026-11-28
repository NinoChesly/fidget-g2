// @vitest-environment happy-dom
/// <reference types="node" />
// The phone page in its three hosts: the Even app's page, where the tab bar stays at the foot over the safe area; the demo
// on a wide screen, in a phone frame of a fixed height; the demo on a phone, under the lens. The tour covers all of it.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = fileURLToPath(import.meta.url);
const phoneCss = readFileSync(here.replace(/test\/phone-hosts\.test\.ts$/, 'src/phone.css'), 'utf8');
const webCss = readFileSync(here.replace(/test\/phone-hosts\.test\.ts$/, 'src/web/web.css'), 'utf8');
const tourCss = readFileSync(here.replace(/test\/phone-hosts\.test\.ts$/, 'src/tour-phone.css'), 'utf8');

describe('the hosts', () => {
  it('frames the phone page in the demo at a fixed height that fits the window, scrolling inside it', () => {
    expect(webCss).toMatch(/--w-frame:\s*min\(900px, calc\(100dvh - var\(--w-bar\)/);
    expect(webCss).toMatch(/\.w-phone\s*\{[^}]*height:\s*var\(--w-frame\);[^}]*overflow-y:\s*auto;/);
    expect(webCss).toMatch(/\.w-phone \.fp-app\s*\{\s*min-height:\s*100%;/);
    // On a phone the app fills the screen under the lens held at the top.
    const narrow = webCss.slice(webCss.indexOf('@media (max-width: 900px)'));
    expect(narrow).toMatch(/\.w-phone \.fp-app\s*\{[^}]*min-height:\s*calc\(100dvh - var\(--w-cover, 0px\)\);[^}]*scroll-margin-top:\s*var\(--w-cover, 0px\);/);
  });

  it('lets the tour cover the whole app, bar and all: over it in the app, and the same box as the frame in the demo', () => {
    const z = (css: string, sel: string) => Number(new RegExp(`${sel.replace('.', '\\.')}\\s*\\{[^}]*z-index:\\s*(\\d+)`).exec(css)?.[1]);
    expect(z(tourCss, '.tp')).toBeGreaterThan(z(phoneCss, '.fp-tabbar'));
    expect(tourCss).toMatch(/\.tp\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*0;/);
    expect(webCss).toMatch(/\.w-tour \.tp\s*\{[^}]*top:\s*calc\(var\(--w-bar\) \+ var\(--w-side-gap\) \+ var\(--w-label\)\);[^}]*height:\s*var\(--w-frame\);/);
  });
});
