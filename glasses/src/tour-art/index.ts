// The tour's pictures, bundled inline as data URLs and turned into bytes once, when this module loads.
// The sprites are 192 x 80, facing the text, with no twig; their bottom row is the ground.
const FILES = import.meta.glob<string>('./*.png', { query: '?inline', import: 'default', eager: true });

export type SpriteName = 'stand' | 'bound' | 'point' | 'talk' | 'raise';

function bytes(url: string): Uint8Array {
  const raw = atob(url.slice(url.indexOf(',') + 1));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const files = new Map<string, Uint8Array>();
for (const [path, url] of Object.entries(FILES)) {
  const found = /\/([a-z0-9-]+)\.png$/.exec(path);
  if (found) files.set(found[1], bytes(url));
}

function file(name: string): Uint8Array {
  const png = files.get(name);
  if (!png) throw new Error(`fidget:tour-art no picture ${name}`);
  return png;
}

export const tourArt = {
  /** How many frames a sprite has. */
  frames(sprite: SpriteName): number {
    let n = 0;
    while (files.has(`${sprite}-${n}`)) n++;
    if (n === 0) throw new Error(`fidget:tour-art no sprite ${sprite}`);
    return n;
  },
  /** A sprite's frame as its PNG file; the frame wraps around. */
  sprite(sprite: SpriteName, frame: number): Uint8Array {
    const n = tourArt.frames(sprite);
    return file(`${sprite}-${((Math.trunc(frame) % n) + n) % n}`);
  },
  /** The twig he sits on at home, 192 x 4, drawn under a sprite there. */
  twig(): Uint8Array {
    return file('twig');
  },
  /** The splash's two pictures: Fidget on his twig at four times size (160 x 134), and his name (212 x 110). */
  splash(part: 'fidget' | 'name'): Uint8Array {
    return file(`splash-${part}`);
  },
};
