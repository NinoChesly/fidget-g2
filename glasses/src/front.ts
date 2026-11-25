// The foreground, as the glasses report it, taken as a hint and not as the truth. Around a use of the glasses' own menu the
// host sends an enter and an exit in either order, and an exit with nothing after it would leave the app deaf and the tour
// frozen. So an exit just after a menu click is not believed, an enter while in front is not news (no redraw, no flash), and
// any gesture or menu click proves the app is in front: it comes back first.

import type { Input } from './types';

export const MENU_GRACE_MS = 1500;

/** Takes each input from the glasses and gives back what to pass on, in order. */
export function createFront(now: () => number): (input: Input) => Input[] {
  let front = true;
  let menuAt = -Infinity;
  return (input) => {
    if (input.t === 'worn') return [input];
    if (input.t === 'front') {
      if (!input.on && now() - menuAt < MENU_GRACE_MS) return [];
      if (input.on === front) return [];
      front = input.on;
      return [input];
    }
    if (input.t === 'menu') menuAt = now();
    if (front) return [input];
    front = true;
    return [{ t: 'front', on: true }, input];
  };
}
