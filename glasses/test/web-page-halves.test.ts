// @vitest-environment happy-dom
/// <reference types="node" />
// On a wide screen the two halves are named quietly, in the grey of the line on the keys: "On the lens" over the lens and
// "On your phone" over the phone page, which stands in a thin rounded outline, as a phone. On a phone's screen the
// names go, and the phone page fills the width as before.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { mountDemo } from '../src/web/page';

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'web', 'web.css'), 'utf8');
const narrow = css.slice(css.indexOf('@media (max-width: 900px)'));
const rule = (sheet: string, selector: string): string => {
  const at = sheet.indexOf(`${selector} {`);
  return at < 0 ? '' : sheet.slice(at, sheet.indexOf('}', at) + 1);
};

describe('the two halves', () => {
  it('are named over the lens and over the phone page', () => {
    const root = document.createElement('div');
    const page = mountDemo(root);
    const stage = root.querySelector('.w-stage');
    const side = root.querySelector('.w-side');
    const lensLabel = stage?.querySelector('.w-label');
    const phoneLabel = side?.querySelector('.w-label');
    expect([lensLabel?.textContent, phoneLabel?.textContent]).toEqual(['On the lens', 'On your phone']);
    expect(lensLabel?.compareDocumentPosition(page.lens)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(phoneLabel?.compareDocumentPosition(page.phone)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('are named in the small grey of the line on the keys', () => {
    const label = rule(css, '.w-label');
    expect(label).toContain('color: var(--w-stage-quiet);');
    expect(label).toContain('font-size: 14px;');
    expect(label).toContain('line-height: 20px;');
  });

  it('show the phone page in a thin rounded outline, on the stage', () => {
    const phone = rule(css, '.w-phone');
    expect(phone).toMatch(/border-radius: \d+px;/);
    expect(phone).toMatch(/outline: 1px solid /);
    expect(rule(css, '.w-side')).toContain('background: var(--w-stage);');
  });

  it('hold the tour\'s phone screens where the phone page stands, in the same outline', () => {
    const tour = rule(css, '.w-tour .tp');
    expect(tour).toContain('right: var(--w-side-gap);');
    expect(tour).toContain('width: var(--w-col);');
    expect(tour).toMatch(/outline: 1px solid /);
    expect(rule(narrow, '  .w-tour .tp')).toContain('outline: 0;');
  });

  it('on a phone\'s screen drop the names and the outline', () => {
    expect(rule(narrow, '  .w-label')).toContain('display: none;');
    expect(rule(narrow, '  .w-phone')).toContain('outline: 0;');
    expect(rule(narrow, '  .w-phone')).toContain('border-radius: 0;');
  });
});
