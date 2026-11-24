// Writes the lens pictures that are drawn by code, not by hand, into glasses/src/art:
//   meter/<l2><l1><l0>.png  the meter while the wearer holds: 125 pictures, one for each three levels
//   blank/meter.png         the meter's box all black, written once at the release
//   blank/mark.png          the mark's box all black, for a card with no mark on a page that had one
// Run it once after a change here: node scripts/lens-art.mjs

import { mkdir, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';

const ART = new URL('../glasses/src/art/', import.meta.url);

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/** An 8-bit greyscale PNG of `w` x `h`, from grey(x, y). */
function png(w, h, grey) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w, 0);
  header.writeUInt32BE(h, 4);
  header[8] = 8;    // bit depth
  header[9] = 0;    // greyscale
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w + 1)] = 0;   // no filter
    for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = grey(x, y);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// The meter: 40 x 20, five bars 4 px wide at columns 4, 12, 20, 28 and 36. A bar at level n (1 to 5) is 4n px tall,
// centred on rows 8 to 11, so level 1 is a 4 x 4 dot and level 5 fills the height. The middle bar is the newest tenth
// of a second and the level moves outward: the bars are [l2, l1, l0, l1, l2].
const COLUMNS = [4, 12, 20, 28, 36];

function meter(l2, l1, l0) {
  const levels = [l2, l1, l0, l1, l2];
  return png(40, 20, (x, y) => {
    const bar = COLUMNS.findIndex((c) => x >= c && x < c + 4);
    if (bar < 0) return 0;
    const half = 2 * levels[bar];
    return y >= 10 - half && y < 10 + half ? 255 : 0;
  });
}

await mkdir(new URL('meter/', ART), { recursive: true });
await mkdir(new URL('blank/', ART), { recursive: true });
for (let l2 = 1; l2 <= 5; l2++) {
  for (let l1 = 1; l1 <= 5; l1++) {
    for (let l0 = 1; l0 <= 5; l0++) await writeFile(new URL(`meter/${l2}${l1}${l0}.png`, ART), meter(l2, l1, l0));
  }
}
await writeFile(new URL('blank/meter.png', ART), png(40, 20, () => 0));
await writeFile(new URL('blank/mark.png', ART), png(20, 20, () => 0));
