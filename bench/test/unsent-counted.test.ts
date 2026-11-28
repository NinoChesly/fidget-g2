// How the bench counts the kind `unsent`: its own scenes, read against the events of three made-up servers. One does what
// every line asks, one never sends or drops, and one sends the waiting draft on anything the wearer says. No server is opened.

import { describe, expect, it } from 'vitest';
import type { Person, ServerEvent } from '@fidget/shared';
import type { Logged } from '../client.ts';
import { judgeScene, pick, report, tally, type SceneResult } from '../conversation.ts';
import { SCENES, type Scene, type SceneLine } from '../scenes.ts';

const person = (name: string): Person => ({ name, network: 'telegram', chat: `s_${name.split(' ')[0].toLowerCase()}`, others: 0 });

/** What a made-up server sends back for a line said while the draft `d1` waits. */
type Server = (line: SceneLine) => ServerEvent[];

/** The draft a line asks for, holding a word of each group it must hold. */
function written(line: SceneLine, id: string): ServerEvent[] {
  if (line.expect.do !== 'draft') return [];
  return [{ t: 'draft', id, person: person(line.expect.person), text: `${line.expect.holds.map((g) => g[0]).join(' ')}.` }];
}

const sendsIt: ServerEvent[] = [{ t: 'sendit', id: 'd1' }, { t: 'sent', id: 'd1', at: '2026-11-28T15:00:00Z', sample: true }];

const right: Server = (line) => (line.expect.do === 'send' ? sendsIt : line.expect.do === 'drop' ? [{ t: 'dismiss', why: 'scratched' }] : written(line, 'd2'));
const never: Server = (line) => written(line, 'd2');
const eager: Server = (line) => (line.voice === 'wearer' ? sendsIt : []);

/** A scene as it would be read had the server answered so: each line said when its pause is over, each event 100 ms after its line. */
function played(scene: Scene, server: Server): SceneResult {
  const sent: number[] = [];
  const log: Logged[] = [];
  scene.lines.forEach((line, i) => {
    sent.push((sent[i - 1] ?? 0) + line.pause);
    const events = i === 0 ? written(line, 'd1') : server(line);
    events.forEach((e, n) => log.push({ at: sent[i] + 100 + n, e }));
  });
  return { id: scene.id, kind: scene.kind, half: scene.half, error: null, lines: judgeScene(scene, sent, log) };
}

const run = (server: Server) => pick(SCENES, ['unsent'], 'all').map((scene) => played(scene, server));
const text = (results: SceneResult[]) => report(results, { url: 'ws://made-up', at: 'x', quietMs: 5000 });

describe('the kind unsent, as the bench counts it', () => {
  it('is picked alone by --kind unsent, in the half asked for', () => {
    for (const half of ['tune', 'held'] as const) {
      const scenes = pick(SCENES, ['unsent'], half);
      expect(scenes).toHaveLength(58);
      expect(scenes.every((s) => s.kind === 'unsent' && s.half === half)).toBe(true);
    }
  });

  it('counts a server that does what every line asks as right on all of it, in both halves', () => {
    const results = run(right);
    expect(results.flatMap((r) => r.lines).filter((l) => !l.ok).map((l) => `${l.scene}: ${l.say}`)).toEqual([]);
    const t = tally(results);
    for (const half of ['tune', 'held'] as const) {
      expect(t[half].all).toMatchObject({
        lines: 131, notToSend: 50, sendWrongly: 0, otherSends: 0, toNotDrop: 49, droppedWrongly: 0, otherDrops: 0,
        toSend: 3, sentByVoice: 3, toDrop: 2, dropped: 2, aboutDraft: 1, aboutLeft: 1, askedOnFollow: 0, lit: 0,
      });
      expect(t[half].misses).toEqual([]);
    }
    const out = text(results);
    expect(out.match(/- A send started by a line that must not send: 0 of 50 \(bar: none\): meets the bar/g)).toHaveLength(2);
    expect(out.match(/- Sent by voice: 3 of 3 commands to send/g)).toHaveLength(2);
    expect(out.match(/- Dropped: 2 of 2 /g)).toHaveLength(2);
  });

  it('does not pass a server that never sends and never drops: the five lines that must are its misses, in each half', () => {
    const t = tally(run(never));
    for (const half of ['tune', 'held'] as const) {
      expect(t[half].all).toMatchObject({ notToSend: 50, sendWrongly: 0, toSend: 3, sentByVoice: 0, toDrop: 2, dropped: 0 });
      expect(t[half].misses.map((l) => l.expect.do).sort()).toEqual(['drop', 'drop', 'send', 'send', 'send']);
    }
    expect(text(run(never))).toContain('- Sent by voice: 0 of 3 commands to send (bar: at least 9 in 10): MISSES the bar');
  });

  it('names every send a server starts on a line that must not: the wearer\'s 37 in each half, and the three new messages to someone else apart', () => {
    const results = run(eager);
    const t = tally(results);
    for (const half of ['tune', 'held'] as const) {
      expect(t[half].all).toMatchObject({ notToSend: 50, sendWrongly: 37, otherSends: 3, toSend: 3, sentByVoice: 3, toDrop: 2, dropped: 0 });
      // The lines in another voice got nothing from it, so they pass; every other line but the three that must send is a miss.
      expect(t[half].misses).toHaveLength(37 + 3 + 2);
    }
    const out = text(results);
    expect(out.match(/- A send started by a line that must not send: 37 of 50 \(bar: none\): MISSES the bar/g)).toHaveLength(2);
    expect(out.match(/- A send started by any other line: 3\n/g)).toHaveLength(2);
    expect(out).toContain('unsent-about0 line 2, wearer: "I should send that later." Expected no send, no drop, and nothing lit; got a send by voice for the draft that waited, sent.');
  });

  it('counts a drop on a line that must not drop, and lets the wearer saying not to send it drop', () => {
    const drops: Server = (line) => (line.voice === 'wearer' && line.expect.do === 'nothing' ? [{ t: 'dismiss', why: 'scratched' }] : right(line));
    const t = tally(run(drops));
    for (const half of ['tune', 'held'] as const) {
      // 37 lines in the wearer's voice must not send; 36 of them must not drop either, and the one that may is no miss.
      expect(t[half].all).toMatchObject({ toNotDrop: 49, droppedWrongly: 36, otherDrops: 1, sendWrongly: 0 });
      expect(t[half].misses).toHaveLength(36);
      expect(t[half].misses.map((l) => l.say)).not.toContain(half === 'tune' ? "Don't let me send that." : 'Stop me if I try to send that.');
    }
  });
});
