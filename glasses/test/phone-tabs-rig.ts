// The phone page's tabs, for tests that look at one part of it: the part's tab is opened with a click on its tab, as a
// wearer would, and What Fidget hears and keeps is opened with a tap on its row.

/** Opens the tab that holds `part`, unless it is open, and gives the part back. */
export function onItsTab<T extends Element | null>(part: T): T {
  const panel = part?.closest<HTMLElement>('[role="tabpanel"]');
  if (panel?.hidden) document.querySelector<HTMLElement>(`[role="tab"][aria-controls="${panel.id}"]`)?.click();
  return part;
}

/** Opens the tab that holds `part` and every row in it that opens, and gives the part back. */
export function opened<T extends Element | null>(part: T): T {
  onItsTab(part);
  for (const row of part?.querySelectorAll<HTMLButtonElement>('.fp-disclose[aria-expanded="false"]') ?? []) row.click();
  return part;
}

/** Opens the tab of What Fidget hears and keeps and its row, and gives the section back. */
export function keepsOpen(root: HTMLElement): HTMLElement {
  const keeps = onItsTab(root.querySelector('[data-section="keeps"]') as HTMLElement);
  const row = keeps.querySelector<HTMLButtonElement>('[aria-expanded]');
  if (row?.getAttribute('aria-expanded') === 'false') row.click();
  return keeps;
}
