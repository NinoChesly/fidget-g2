// What arrives from the glasses on a page whose timers may have stalled (a hidden or throttled page): the clock catches up on
// what fell due, then the input is read. While the two seconds before a send are up, the input is read first, so a stop the
// wearer made while the lens still offered it is read before a send that fell due meanwhile.

export function catchUp(clock: { poke(): void }, windowOpen: () => boolean, take: () => void): void {
  if (windowOpen()) {
    take();
    clock.poke();
    return;
  }
  clock.poke();
  take();
}
