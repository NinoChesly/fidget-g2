/// <reference types="node" />
// The scripts' recordings stand at /fixtures/ in the assets, so a script that plays recorded speech (`knows`) plays in the hosted
// browser demo too; a bench's own recordings in a folder below are not served.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { assemble, filesUnder } from '../scripts/assets';

const made: string[] = [];
afterEach(() => { for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true }); });

function repo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'fidget-fixtures-'));
  made.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

describe('the scripts\' recordings in the assets', () => {
  it('stand at fixtures/, each as it is, and the bench\'s own folders below do not', () => {
    const root = repo({
      'glasses/dist-web/index.html': '<app>', 'bench/fixtures/knows-leo-hi.wav': 'RIFF1', 'bench/fixtures/tell-mia-late.wav': 'RIFF2',
      'bench/fixtures/voices/leo-1.wav': 'RIFF3', 'bench/fixtures/notes.txt': 'x',
    });
    const out = join(root, 'server', 'assets');
    expect(assemble(root, out)).toEqual({ app: 1, site: 0, fixtures: 2 });
    expect(filesUnder(out).sort()).toEqual(['app/index.html', 'fixtures/knows-leo-hi.wav', 'fixtures/tell-mia-late.wav']);
    expect(readFileSync(join(out, 'fixtures', 'knows-leo-hi.wav'), 'utf8')).toBe('RIFF1');
  });
});
