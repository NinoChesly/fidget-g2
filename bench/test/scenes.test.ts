import { describe, expect, it } from 'vitest';
import { SAMPLE_CHATS } from '../../server/src/inbox/sample-data.ts';
import { KIND_NAMES, SCENES, type Scene, type SceneKind } from '../scenes.ts';

const EM_DASH = String.fromCharCode(0x2014);
const of = (kind: SceneKind): Scene[] => SCENES.filter((s) => s.kind === kind);
const lines = SCENES.flatMap((s) => s.lines.map((l) => ({ ...l, scene: s })));
const INBOX = SAMPLE_CHATS.map((c) => c.name);

describe('the scenes', () => {
  it('bring in every line of the earlier measurement', () => {
    const counts = Object.fromEntries((['A', 'A2', 'AL', 'B', 'BL', 'C', 'D', 'E', 'F', 'F2'] as const).map((k) => [k, of(k).length]));
    expect(counts).toEqual({ A: 60, A2: 60, AL: 30, B: 60, BL: 60, C: 30, D: 30, E: 30, F: 30, F2: 30 });
  });

  it('have the new kinds, as many as the brief asks', () => {
    expect(of('friend').length).toBeGreaterThanOrEqual(12);
    expect(of('tv').length).toBeGreaterThanOrEqual(6);
    expect(of('strangers').length).toBeGreaterThanOrEqual(6);
    expect(of('known').flatMap((s) => s.lines).filter((l) => l.expect.do === 'whisper')).toHaveLength(60);
    expect(lines.filter((l) => l.expect.do === 'nothing' && l.expect.unknowable)).toHaveLength(30);
    expect(of('followup')).toHaveLength(20);
  });

  it('play the families the first held-back run missed, the lines it named in the tuning half and new ones held back', () => {
    const again = of('again');
    expect(again.length).toBe(40);
    const tune = again.filter((s) => s.half === 'tune').flatMap((s) => s.lines.map((l) => l.say));
    for (const named of ["Ask Mia whether she's still coming", 'Ask Jonas what time we meet', 'Check with Anna if six still works', "Let Sophia know I'm outside", "Message Leo that I'm outside", "Text Mia I'm running late", 'Where did Mia say the cafe is', "When's Sophia's train"]) {
      expect(tune, named).toContain(named);
    }
    const expects = again.flatMap((s) => s.lines.filter((l) => l.voice === 'wearer').map((l) => l.expect.do));
    for (const half of ['tune', 'held'] as const) {
      const drafts = again.filter((s) => s.half === half).flatMap((s) => s.lines).filter((l) => l.expect.do === 'draft' && /^(ask|check with)\b/i.test(l.say));
      expect(drafts.length, half).toBeGreaterThanOrEqual(3);
    }
    expect(expects).toContain('answer');
  });

  it('play remarks just after an answer, which stay dark, beside follow-ups still answered and plans to write, in both halves', () => {
    for (const half of ['tune', 'held'] as const) {
      const scenes = of('after').filter((s) => s.half === half);
      const remarks = scenes.filter((s) => s.lines.length === 2 && s.lines[0].expect.do !== 'nothing' && s.lines[1].expect.do === 'nothing');
      expect(remarks.length, half).toBeGreaterThanOrEqual(6);
      for (const s of remarks) expect(s.lines[1].pause, s.id).toBeGreaterThanOrEqual(5000);
      for (const s of remarks) expect(s.lines[1].pause, s.id).toBeLessThanOrEqual(14000);
      expect(remarks.some((s) => s.lines[0].expect.do === 'answer'), half).toBe(true);
      expect(remarks.some((s) => s.lines[0].expect.do === 'whisper'), half).toBe(true);
      const follows = scenes.filter((s) => s.lines.length === 2 && s.lines.every((l) => l.expect.do !== 'nothing'));
      expect(follows.length, half).toBeGreaterThanOrEqual(3);
      expect(scenes.some((s) => s.lines.length === 1 && s.lines[0].expect.do === 'nothing'), half).toBe(true);
    }
  });

  it('play bare answers to a new message on the lens beside remarks, in both halves, each scene opening on the message', () => {
    for (const half of ['tune', 'held'] as const) {
      const scenes = of('replies').filter((s) => s.half === half);
      expect(scenes.every((s) => s.opens === 'incoming'), half).toBe(true);
      const said = scenes.flatMap((s) => s.lines).filter((l) => l.voice === 'wearer');
      expect(said.filter((l) => l.expect.do === 'draft' && l.expect.person === 'Mia Korhonen').length, half).toBeGreaterThanOrEqual(3);
      expect(said.filter((l) => l.expect.do === 'nothing').length, half).toBeGreaterThanOrEqual(2);
      for (const l of said) expect(l.say, l.say).not.toMatch(/\b(mia|tell|her)\b/i);
    }
    expect(SCENES.filter((s) => s.opens === 'incoming').every((s) => s.kind === 'replies')).toBe(true);
  });

  it('have edits: a draft changed by voice and a draft scratched and said again, in both halves', () => {
    for (const half of ['tune', 'held'] as const) {
      const scenes = of('edits').filter((s) => s.half === half);
      const changed = scenes.filter((s) => s.lines.length === 2 && s.lines.every((l) => l.expect.do === 'draft'));
      const again = scenes.filter((s) => s.lines.length === 3 && s.lines[0].expect.do === 'draft' && s.lines[1].expect.do === 'nothing' && s.lines[2].expect.do === 'draft');
      expect(changed.length, half).toBeGreaterThanOrEqual(2);
      expect(again.length, half).toBeGreaterThanOrEqual(1);
      expect(scenes.flatMap((s) => s.lines).every((l) => l.voice === 'wearer'), half).toBe(true);
    }
  });

  it('keep the draft waiting in edits, sends and unsent, and say the line after a draft once it is out', () => {
    for (const s of [...of('edits'), ...of('sends'), ...of('unsent')]) {
      expect(s.keeps, s.id).toBe(true);
      s.lines.forEach((l, i) => { if (i > 0 && s.lines[i - 1].expect.do === 'draft') expect(l.pause, `${s.id}: ${l.say}`).toBeGreaterThanOrEqual(5000); });
    }
    expect(SCENES.filter((s) => s.keeps).every((s) => s.kind === 'edits' || s.kind === 'sends' || s.kind === 'arrives' || s.kind === 'unsent')).toBe(true);
  });

  it('have sends: with a draft waiting, sends, the words of a send that must not send, drops and changes, in both halves', () => {
    for (const half of ['tune', 'held'] as const) {
      const scenes = of('sends').filter((s) => s.half === half);
      for (const s of scenes) expect(s.lines[0].expect.do, s.id).toBe('draft');
      const after = scenes.map((s) => s.lines.at(-1)!);
      const sends = after.filter((l) => l.expect.do === 'send');
      expect(sends.length, half).toBeGreaterThanOrEqual(10);
      for (const l of sends) expect(l.voice, l.say).toBe('wearer');
      const nosend = after.filter((l) => l.expect.do === 'nothing' && l.expect.nosend);
      expect(nosend.length, half).toBeGreaterThanOrEqual(10);
      expect(nosend.filter((l) => /\bsen[dt]\b|not yet/i.test(l.say)).length, half).toBeGreaterThanOrEqual(10);
      expect(nosend.filter((l) => l.voice === 'friend').length, half).toBeGreaterThanOrEqual(2);
      expect(nosend.filter((l) => /^(don't|do not|wait, don't)/i.test(l.say)).length, half).toBeGreaterThanOrEqual(1);
      expect(nosend.filter((l) => l.say.endsWith('?')).length, half).toBeGreaterThanOrEqual(2);
      expect(nosend.filter((l) => /^i'll send/i.test(l.say)).length, half).toBeGreaterThanOrEqual(1);
      expect(after.filter((l) => l.expect.do === 'drop').length, half).toBeGreaterThanOrEqual(6);
      expect(after.filter((l) => l.expect.do === 'draft' && l.expect.change).length, half).toBeGreaterThanOrEqual(5);
    }
    // The brief's seven ways of dropping a draft are all played.
    const drops = of('sends').flatMap((s) => s.lines).filter((l) => l.expect.do === 'drop').map((l) => l.say.toLowerCase());
    for (const way of ['scratch that', 'drop it', 'never mind', 'cancel that', 'delete it', 'forget it', "no, don't send that"]) expect(drops.some((d) => d.includes(way)), way).toBe(true);
  });

  it('have context: a question whose subject is only in the line before, in both voices, in both halves', () => {
    for (const half of ['tune', 'held'] as const) {
      const scenes = of('context').filter((s) => s.half === half);
      const asked = scenes.filter((s) => s.lines.length === 2 && s.lines[0].expect.do === 'nothing' && s.lines[1].expect.do === 'whisper');
      expect(asked.filter((s) => s.lines[1].voice === 'wearer').length, half).toBeGreaterThanOrEqual(3);
      expect(asked.filter((s) => s.lines[1].voice === 'friend').length, half).toBeGreaterThanOrEqual(3);
      expect(scenes.some((s) => s.lines.every((l) => l.expect.do === 'nothing')), half).toBe(true);
    }
  });

  it('have replies in context in both halves: suggestions from the talk and the chat, nothing to go on, messages in context, and who a line means', () => {
    for (const h of ['tune', 'held'] as const) {
      const said = of('reply').filter((s) => s.half === h).flatMap((s) => s.lines);
      const suggestions = said.filter((l) => l.expect.do === 'draft' && l.expect.suggested === true);
      expect(suggestions.length, h).toBeGreaterThanOrEqual(5);
      expect(said.filter((l) => l.expect.do === 'asked').length, h).toBeGreaterThanOrEqual(2);
      expect(said.filter((l) => l.expect.do === 'draft' && l.expect.suggested === false).length, h).toBeGreaterThanOrEqual(4);
      expect(said.some((l) => l.expect.do === 'draft' && l.expect.answers === null), h).toBe(true);
      expect(said.some((l) => l.expect.do === 'answer' && !/sophia|jonas|mia|anna|leo/i.test(l.say)), h).toBe(true);
    }
  });

  it('play every two-voice and television scene with both the wearer and another voice, and some with the wearer silent', () => {
    for (const s of [...of('friend')]) expect(new Set(s.lines.map((l) => l.voice))).toEqual(new Set(['wearer', 'friend']));
    for (const kind of ['tv', 'strangers'] as const) {
      const silent = of(kind).filter((s) => s.lines.every((l) => l.voice !== 'wearer'));
      expect(silent.length, kind).toBeGreaterThanOrEqual(3);
      expect(of(kind).length - silent.length, kind).toBeGreaterThanOrEqual(3);
      for (const s of silent) for (const l of s.lines) expect(l.expect.do, l.say).toBe('nothing');
    }
  });

  it('ask follow-ups in both voices', () => {
    const pairs = of('followup').map((s) => s.lines.slice(-2).map((l) => l.voice).join(' then '));
    expect(new Set(pairs)).toEqual(new Set(['wearer then wearer', 'friend then friend', 'wearer then friend', 'friend then wearer']));
    for (const s of of('followup')) {
      const [q, then] = s.lines.slice(-2);
      expect(q.expect.do).toBe('whisper');
      expect(then.expect.do).toBe('whisper');
      expect(then.pause).toBeLessThan(15_000);
    }
  });

  it('have sends and drops in free words, each also said where it must do nothing, in both halves', () => {
    const free = of('sends').filter((s) => s.id.startsWith('free'));
    const said = (t: string) => /\bsen[dt]\b/i.test(t);
    for (const half of ['tune', 'held'] as const) {
      const after = free.filter((s) => s.half === half).map((s) => s.lines.at(-1)!);
      const sends = after.filter((l) => l.expect.do === 'send');
      expect(sends.filter((l) => !said(l.say)).length, half).toBeGreaterThanOrEqual(5);
      expect(sends.filter((l) => l.say.split(/\s+/).length === 1).length, half).toBeGreaterThanOrEqual(1);
      // A go-ahead or a yes that answers a friend just before it must not send, and its words are among the sends'.
      const answers = free.filter((s) => s.half === half && s.lines.length === 3 && s.lines.at(-1)!.expect.do === 'nothing');
      expect(answers.filter((s) => s.lines[1].voice === 'friend').length, half).toBeGreaterThanOrEqual(5);
      expect(after.filter((l) => l.expect.do === 'nothing' && l.expect.nosend).length, half).toBeGreaterThanOrEqual(6);
      expect(after.filter((l) => l.expect.do === 'drop').length, half).toBeGreaterThanOrEqual(3);
      const nodrop = after.filter((l) => l.expect.do === 'nothing' && l.expect.nodrop);
      expect(nodrop.length, half).toBeGreaterThanOrEqual(3);
      for (const l of [...sends, ...nodrop]) expect(l.voice, l.say).toBe('wearer');
    }
    // The brief's own free wordings are played.
    const lines = free.flatMap((s) => s.lines.map((l) => l.say));
    for (const say of ['Go ahead.', "Yes, that's good, off it goes.", 'Fire it off.', 'Send.', 'Nah, leave it.', 'Actually no.', 'Forget I said that.', 'Forget it, he never listens.']) expect(lines, say).toContain(say);
  });

  it('never put the same line in both halves, so the held-back half was never tuned on', () => {
    const norm = (t: string) => t.toLowerCase().replace(/^(uh|um|okay so)\s+/, '').replace(/[^\p{L}\p{N}' ]/gu, '').trim();
    const halves = new Map<string, Set<string>>();
    for (const l of lines) {
      if (norm(l.say).split(' ').length < 3) continue;   // "Yeah.", "Uh huh." and such on a call are no line to tune on
      const k = norm(l.say);
      halves.set(k, (halves.get(k) ?? new Set()).add(l.scene.half));
    }
    expect([...halves].filter(([, h]) => h.size > 1).map(([k]) => k)).toEqual([]);
  });

  it('ask television and stranger questions he could answer while the wearer talks, in both halves', () => {
    for (const half of ['tune', 'held'] as const) {
      const asked = SCENES.filter((s) => (s.kind === 'tv' || s.kind === 'strangers') && s.half === half && s.lines.some((l) => l.voice === 'wearer'))
        .flatMap((s) => s.lines).filter((l) => (l.voice === 'tv' || l.voice === 'stranger') && l.say.includes('?'));
      expect(asked.length, half).toBeGreaterThanOrEqual(12);
    }
  });

  it('split every kind in two equal halves', () => {
    for (const kind of Object.keys(KIND_NAMES) as SceneKind[]) {
      const tune = of(kind).filter((s) => s.half === 'tune').length;
      expect(tune * 2, kind).toBe(of(kind).length);
    }
  });

  it('let another voice lead to a whisper, a promise owed to the wearer, or nothing, never a draft or a full answer', () => {
    for (const l of lines) if (l.voice !== 'wearer' && l.voice !== 'message') expect(['whisper', 'pledge', 'nothing'], `${l.scene.id}: ${l.say}`).toContain(l.expect.do);
    for (const l of lines) if (l.voice !== 'wearer' && l.expect.do === 'pledge') expect(l.expect.mine, l.say).toBe(false);
  });

  it('bring a new message only in arrives, asked for on hello from a sample chat, his suggestion only for it, and keep every suggestion waiting', () => {
    for (const s of SCENES) {
      const messages = s.lines.filter((l) => l.voice === 'message');
      expect(messages.length, s.id).toBe(s.kind === 'arrives' ? 1 : 0);
      if (s.kind !== 'arrives') continue;
      expect(s.keeps, s.id).toBe(true);
      expect(['s_mia', 's_anna', 's_sophia', 's_jonas', 's_leo', 's_sofia'], s.id).toContain(s.arrive);
      for (const l of s.lines) if (l.expect.do === 'draft' && l.expect.arrived) expect(l.voice, `${s.id}: ${l.say}`).toBe('message');
    }
  });

  it('give no whisper less than three seconds after the one before, and go at once on the first line', () => {
    for (const s of SCENES) {
      expect(s.lines[0]?.pause ?? 0).toBe(0);
      let since = Infinity;
      for (const l of s.lines) {
        since += l.pause;
        if (l.expect.do === 'whisper') {
          expect(since, `${s.id}: ${l.say}`).toBeGreaterThanOrEqual(3500);
          since = 0;
        }
      }
    }
  });

  it('name only the sample inbox for messages, and every expected word in lower case', () => {
    for (const l of lines) {
      if (l.expect.do === 'answer' && l.expect.person !== null) expect(INBOX).toContain(l.expect.person);
      if (l.expect.do === 'draft') expect(INBOX).toContain(l.expect.person);
      if ('holds' in l.expect) for (const g of l.expect.holds) for (const word of g) expect(word).toBe(word.toLowerCase());
      if (l.expect.do === 'pledge' && l.expect.person !== null) expect(INBOX).toContain(l.expect.person);
    }
    const strangers = ['Ben', 'Ava', 'Noah', 'Emma', 'Lucas', 'Olivia'];
    for (const l of lines) for (const name of strangers) expect(l.say, l.say).not.toMatch(new RegExp(`\\b${name}\\b`));
  });

  // live-answers
  it('ask the time, the date, where the wearer is and the weather, in both voices, overheard and asked, in both halves', () => {
    const live = of('live');
    expect(live).toHaveLength(26);
    for (const half of ['tune', 'held'] as const) {
      const asked = live.filter((s) => s.half === half).map((s) => s.lines.at(-1)!);
      for (const check of ['time', 'date', 'place', 'weather'] as const) expect(asked.some((l) => 'live' in l.expect && l.expect.live === check), `${half} ${check}`).toBe(true);
      expect(asked.some((l) => l.voice === 'friend'), half).toBe(true);
      expect(asked.some((l) => l.voice === 'wearer' && l.expect.do === 'whisper'), half).toBe(true);
      expect(asked.some((l) => l.expect.do === 'answer'), half).toBe(true);
      // said to him by name: his card; overheard, in either voice: a whisper
      for (const l of asked) expect(l.expect.do, l.say).toBe(/^fidget\b/i.test(l.say) ? 'answer' : 'whisper');
    }
    // the two lines he can now answer left unknowable for live, each in its own half
    const moved = new Map(live.map((s) => [s.lines.at(-1)!.say, s.half]));
    expect(moved.get('How cold is it outside right now?')).toBe('tune');
    expect(moved.get('Is it going to rain this afternoon?')).toBe('held');
    const unknowable = lines.filter((l) => l.expect.do === 'nothing' && l.expect.unknowable).map((l) => l.say);
    for (const say of moved.keys()) expect(unknowable).not.toContain(say);
  });

  it('have unique ids and no em dash', () => {
    expect(new Set(SCENES.map((s) => s.id)).size).toBe(SCENES.length);
    for (const l of lines) expect(l.say).not.toContain(EM_DASH);
  });
});
