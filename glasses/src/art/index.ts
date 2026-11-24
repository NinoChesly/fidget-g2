import type { Art, Dim, Level, PoseName } from '../types';

// Every picture is bundled inline as a data URL and turned into bytes once, when this module loads.
const POSE_FILES = import.meta.glob<string>('./poses/*.png', { query: '?inline', import: 'default', eager: true });
const MARK_FILES = import.meta.glob<string>('./marks/*.png', { query: '?inline', import: 'default', eager: true });
// The meter's frames and the blank boxes are drawn by scripts/lens-art.mjs.
const METER_FILES = import.meta.glob<string>('./meter/*.png', { query: '?inline', import: 'default', eager: true });
const BLANK_FILES = import.meta.glob<string>('./blank/*.png', { query: '?inline', import: 'default', eager: true });

type MarkName = 'bubble' | 'sent' | 'bulb';

function bytes(url: string): Uint8Array {
  const base64 = url.slice(url.indexOf(',') + 1);
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

// A pose's pictures by frame, then by dim: ./poses/<pose>-<frame>-<dim>.png
const poses = new Map<string, Uint8Array[][]>();
for (const [path, url] of Object.entries(POSE_FILES)) {
  const found = /\/([a-z]+)-(\d+)-([0-3])\.png$/.exec(path);
  if (!found) continue;
  const [, name, frame, dim] = found;
  const frames = poses.get(name) ?? [];
  (frames[Number(frame)] ??= [])[Number(dim)] = bytes(url);
  poses.set(name, frames);
}

// A mark's pictures by level: ./marks/<mark>-<level>.png
const marks = new Map<string, Uint8Array[]>();
for (const [path, url] of Object.entries(MARK_FILES)) {
  const found = /\/([a-z]+)-([0-4])\.png$/.exec(path);
  if (!found) continue;
  const [, name, level] = found;
  const levels = marks.get(name) ?? [];
  levels[Number(level)] = bytes(url);
  marks.set(name, levels);
}

/** Pictures by the name of their file: ./<folder>/<name>.png */
function byName(files: Record<string, string>): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  for (const [path, url] of Object.entries(files)) {
    const found = /\/([a-z0-9]+)\.png$/.exec(path);
    if (found) out.set(found[1], bytes(url));
  }
  return out;
}
const meters = byName(METER_FILES);
const blanks = byName(BLANK_FILES);

function framesOf(pose: PoseName): Uint8Array[][] {
  const frames = poses.get(pose);
  if (!frames || frames.length === 0) throw new Error(`fidget:art no pose ${pose}`);
  return frames;
}

export const art: Art = {
  frames(pose: PoseName): number {
    return framesOf(pose).length;
  },

  pose(pose: PoseName, frame: number, dim: Dim): Uint8Array {
    const frames = framesOf(pose);
    const at = ((Math.trunc(frame) % frames.length) + frames.length) % frames.length;
    const png = frames[at]?.[dim];
    if (!png) throw new Error(`fidget:art no picture ${pose} ${at} ${dim}`);
    return png;
  },

  mark(mark: MarkName, level: Level): Uint8Array {
    const png = marks.get(mark)?.[level];
    if (!png) throw new Error(`fidget:art no mark ${mark} ${level}`);
    return png;
  },

  meter(frame: string): Uint8Array {
    const png = meters.get(frame);
    if (!png) throw new Error(`fidget:art no meter ${frame}`);
    return png;
  },

  blank(box: 'mark' | 'meter'): Uint8Array {
    const png = blanks.get(box);
    if (!png) throw new Error(`fidget:art no blank ${box}`);
    return png;
  },
};
