// Whether a line names someone the inbox does not have is the judge's reading, never the capital letters of its words: it decides the
// card that says whom he could not find, whether a line goes to the person on the lens, and whether the people named in the talk are
// offered.
import { describe, expect, it } from 'vitest';
import type { ServerEvent } from '@fidget/shared';
import { personFor } from '../src/engine/keep';
import { Turn, type Around, type TurnDeps, type TurnStart } from '../src/engine/turn';
import { decide, type Signals } from '../src/engine/world';
import { InboxError, type Inbox, type InboxPerson } from '../src/inbox/types';
import type { Jev } from '../src/jev/client';
import { SOMEONE_ELSE_BAR, UNLISTED_BAR, someoneElseQuestion, unlistedQuestion } from '../src/jev/questions';
import { quoted } from '../src/quote';
import { NAMES, NOW, ZONE, recorder, recordingInbox, samplePerson, scriptedJev, scriptedWriter, type InboxScript, type JevScript, type WriteScript } from './fakes';

type RigOptions = JevScript & InboxScript & { words?: string[]; writes?: WriteScript[]; jev?: (inner: Jev) => Jev };

function rig(opts: RigOptions) {
  const { events, emit } = recorder();
  const scripted = scriptedJev(opts);
  const jev = opts.jev ? opts.jev(scripted) : scripted;
  const writer = scriptedWriter(opts.writes ?? { words: opts.words });
  const inbox = recordingInbox(() => NOW, opts);
  let n = 0;
  const deps: TurnDeps = { inbox, jev, writer, emit, now: () => NOW, zone: ZONE, names: NAMES, newId: () => `d${++n}` };
  return { deps, events, writer, calls: scripted.calls, inbox };
}

const start = (over: Partial<TurnStart> = {}): TurnStart => ({ held: false, lens: null, ...over });
/** What the session knows around a line: an answer on the lens, and the talk before it, said this long ago. */
function around(shows: Around['shows'], talk: [TalkWho, string][] = []): () => Around {
  const lines = talk.map(([who, text], i) => ({ who, text, at: NOW.getTime() - (talk.length - i) * 2_000 }));
  return () => ({ talk: lines, shows, spokeAgoMs: lines.some((l) => l.who === 'self') ? 2_000 : null, hushed: false, busy: false, before: null, incoming: null });
}
type TalkWho = 'self' | 'other';
const drafts = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'draft' ? [e] : []));
const notfound = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'notfound' ? [e] : []));
/** The main judge call: the one that asks the verb. */
const main = (calls: { questions: Record<string, unknown> }[]) => calls.find((c) => 'verb' in c.questions)!;
/** The judge asked on its own which of the recent chats the line means. */
const recentAsked = (calls: { questions: Record<string, unknown> }[]) => calls.filter((c) => Object.keys(c.questions).length === 1 && 'person' in c.questions).length;

describe('a capital letter that names nobody', () => {
  it('typed "Who asked me about Sunday?", which the judge reads as naming nobody, never shows a card that says there is no Sunday', async () => {
    const { deps, events, calls } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none' }, words: ['Jonas and Leo both asked about Sunday.'] });
    await new Turn(deps, start({ held: true })).final('Who asked me about Sunday?');
    expect(notfound(events).some((e) => e.name !== undefined)).toBe(false);
    expect(recentAsked(calls)).toBe(0);   // nobody named, so the recent chats are not asked about
  });

  it('with Mia\'s card up, a heard "Tell her I\'ll be there on Friday." the judge reads as naming nobody is a draft to Mia', async () => {
    const mia = await samplePerson('s_mia');
    const { deps, events, writer, calls } = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none' }, words: ["I'll be there on Friday."] });
    const end = await new Turn(deps, start({ lens: mia, around: around('answer') })).final("Tell her I'll be there on Friday.");
    expect(end).toMatchObject({ kind: 'draft', person: { chat: 's_mia' }, text: "I'll be there on Friday." });
    expect(writer.jobs[0]).toMatchObject({ kind: 'tell', to: 'Mia Korhonen' });
    expect(drafts(events)).toHaveLength(1);
    expect(recentAsked(calls)).toBe(0);
  });

  it('typed, the same line is a draft to Mia too', async () => {
    const mia = await samplePerson('s_mia');
    const { deps, events } = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none' }, words: ["I'll be there on Friday."] });
    await new Turn(deps, start({ held: true, lens: mia })).final("Tell her I'll be there on Friday.");
    expect(drafts(events)).toEqual([expect.objectContaining({ person: expect.objectContaining({ chat: 's_mia' }) })]);
    expect(notfound(events)).toEqual([]);
  });
});

describe('a question about one thing that names nobody, asked of him with nobody on the lens', () => {
  it('"Who asked me about Sunday?" is asked of the whole inbox, and answered from it', async () => {
    const { deps, events, writer } = rig({
      judge: { for_fidget: 0.97, verb: 'ask', person: 'none', about: 'fact' },
      writes: [{ words: ['Jonas and Leo both asked about Sunday.'], steps: [{ head: ['from', '1'] }] }],
    });
    const end = await new Turn(deps, start({ held: true })).final('Who asked me about Sunday?');
    expect(writer.jobs.map((j) => j.kind)).toEqual(['inbox']);
    expect(writer.jobs[0]).toMatchObject({ question: 'Who asked me about Sunday?' });
    expect(end).toMatchObject({ kind: 'answer' });
    expect(events.at(-1)).toMatchObject({ t: 'answer', text: 'Jonas and Leo both asked about Sunday.' });
    expect(notfound(events)).toEqual([]);
  });

  it('spoken to him by name, too; overheard, it stays dark as before', async () => {
    const spoken = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none', about: 'fact', named: 0.95 }, writes: [{ words: ['Jonas and Leo both asked.'] }] });
    await new Turn(spoken.deps, start()).final('Fidget, who asked me about Sunday?');
    expect(spoken.writer.jobs.map((j) => j.kind)).toEqual(['inbox']);
    const heard = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none', about: 'fact' }, words: ['x'] });
    expect(await new Turn(heard.deps, start()).final('Who asked me about Sunday?')).toEqual({ kind: 'nothing' });
    expect(heard.events).toEqual([]);
    expect(heard.writer.jobs).toEqual([]);
  });

  it('a question about a stranger still gets the card that says so, and a message to nobody is still asked who', async () => {
    const stranger = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none', about: 'fact', unlisted: 0.95 }, words: ['x'] });
    await new Turn(stranger.deps, start({ held: true })).final('What did Kim say about the party?');
    expect(stranger.events.at(-1)).toEqual({ t: 'notfound', person: null, name: 'Kim' });
    expect(stranger.writer.jobs).toEqual([]);
    const tell = rig({ judge: { for_fidget: 0.97, verb: 'tell', person: 'none', named: 0.95 }, words: ['x'] });
    await new Turn(tell.deps, start()).final('Fidget, tell them I am on my way');
    expect(tell.events.at(-1)).toEqual({ t: 'notfound', person: null });
    expect(tell.writer.jobs).toEqual([]);
  });

  it('with someone on the lens, it is asked of their chat, as before', async () => {
    const sophia = await samplePerson('s_sophia');
    const { deps, writer } = rig({
      judge: { for_fidget: 0.97, verb: 'ask', person: 'none', about: 'fact' },
      scan: { "Dinner on Friday is at the little Thai place by the market, I booked a table for eight o'clock": 0.95 }, words: ['At eight.'],
    });
    await new Turn(deps, start({ held: true, lens: sophia })).final('What time is the Thai place booked for?');
    expect(writer.jobs.map((j) => j.kind)).toEqual(['ask']);
    expect(writer.jobs[0]).toMatchObject({ who: 'Sophia Lind' });
  });
});

describe('a stranger, as the judge reads one', () => {
  it('with Sophia\'s card up, a line the judge reads as naming someone else never goes to her: dark heard, a card naming them typed', async () => {
    const sophia = await samplePerson('s_sophia');
    const heard = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none', unlisted: 0.95 }, words: ["I'm running late."] });
    expect(await new Turn(heard.deps, start({ lens: sophia, around: around('answer') })).final("Tell Kim I'm running late.")).toEqual({ kind: 'nothing' });
    expect(heard.events).toEqual([]);
    expect(heard.writer.jobs).toEqual([]);
    expect(recentAsked(heard.calls)).toBe(1);   // the recent chats are asked whether Kim is one of them, misheard
    const typed = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none', unlisted: 0.95 }, words: ["I'm running late."] });
    await new Turn(typed.deps, start({ held: true, lens: sophia })).final("Tell Kim I'm running late.");
    expect(typed.events.at(-1)).toEqual({ t: 'notfound', person: null, name: 'Kim' });
    expect(typed.writer.jobs).toEqual([]);
  });

  it('a stranger typed in lower case is read as one too: no draft to the person on the lens, and a card with no name', async () => {
    const sophia = await samplePerson('s_sophia');
    const { deps, events, writer } = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none', unlisted: 0.95 }, words: ["I'm running late."] });
    expect(await new Turn(deps, start({ held: true, lens: sophia })).final("tell kim i'm running late")).toEqual({ kind: 'nothing' });
    expect(writer.jobs).toEqual([]);
    expect(events.at(-1)).toEqual({ t: 'notfound', person: null });
  });

  it('just under the bar, the line is no stranger: it goes to the person on the lens', async () => {
    const sophia = await samplePerson('s_sophia');
    const { deps } = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none', unlisted: UNLISTED_BAR - 0.01 }, words: ['Thanks!'] });
    expect(await new Turn(deps, start({ held: true, lens: sophia })).final('Tell her thanks.')).toMatchObject({ kind: 'draft', person: { chat: 's_sophia' } });
  });

  it('when the judge gives no reading of it, the person question decides alone: the line goes to the person on the lens', async () => {
    const mia = await samplePerson('s_mia');
    const drop = (inner: Jev): Jev => ({
      async ask(state, questions, t) {
        const out = await inner.ask(state, questions, t);
        const { unlisted: _, ...answers } = out.answers;
        return { ...out, answers };
      },
    });
    const { deps } = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none', unlisted: 0.95 }, words: ["I'm on my way."], jev: drop });
    expect(await new Turn(deps, start({ held: true, lens: mia })).final("Tell her I'm on my way.")).toMatchObject({ kind: 'draft', person: { chat: 's_mia' } });
  });
});

describe('the people named in the talk', () => {
  const LEO_TALK: [TalkWho, string][] = [['other', 'Leo said he moved game night.'], ['self', 'Oh really?']];

  it('are offered to a line whose capital word names nobody: "Fidget, what time did he say for Sunday?" is answered from Leo\'s chat', async () => {
    const { deps, events, calls } = rig({
      judge: { for_fidget: 0.97, verb: 'ask', person: 's_leo', named: 0.95 }, scan: { 'Game night moved to Sunday, my place at six': 0.95 }, words: ['At six, at his place.'],
    });
    await new Turn(deps, start({ around: around('nothing', LEO_TALK) })).final('Fidget, what time did he say for Sunday?');
    const person = main(calls).questions.person as { criteria: Record<string, string> };
    expect(Object.keys(person.criteria)).toEqual(['talk_Leo_Salminen', 'none']);
    expect(events.at(-1)).toMatchObject({ t: 'answer', person: { chat: 's_leo' }, source: { text: 'Game night moved to Sunday, my place at six' } });
  });

  it('a stranger named after the talk about someone is not taken for them: held, the card names the stranger', async () => {
    const { deps, events, writer } = rig({ judge: { for_fidget: 0.97, verb: 'ask', person: 'none', unlisted: 0.96 }, words: ['x'] });
    await new Turn(deps, start({ held: true, around: around('nothing', LEO_TALK) })).final('Fidget, what did Kim say about it?');
    expect(events.at(-1)).toEqual({ t: 'notfound', person: null, name: 'Kim' });
    expect(writer.jobs).toEqual([]);
  });
});

describe('the person a promise\'s who: line names, beyond the names the session holds', () => {
  const person = (name: string, chat: string): InboxPerson => ({ name, network: 'telegram', chat, lastAt: null, unread: 0 });
  const SOFIA = person('Sofia Marin', 'c_sofia');
  const SOPHIA = person('Sophia Lind', 'c_sophia');
  const MIA = person('Mia Korhonen', 'c_mia');
  /** An account's inbox holding more people than the session's names, the 50 most recent chats: here Sofia is not among them. */
  function account(fails = false) {
    const asked: string[] = [];
    const all = [MIA, SOPHIA, SOFIA];
    const inbox = {
      async people(q: string) {
        asked.push(q);
        if (fails && q === 'Sofia') throw new InboxError('down');
        return all.filter((p) => p.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q.toLowerCase())));
      },
    } as unknown as Inbox;
    return { inbox, asked, names: [MIA.name, SOPHIA.name] };
  }

  it('a name the session\'s names hold only by sound is searched for as written: "Sofia Marin" and "Sofia" find Sofia, not Sophia', async () => {
    for (const written of ['Sofia Marin', 'Sofia']) {
      const a = account();
      expect(await personFor(a.inbox, a.names, written), written).toBe(SOFIA);
    }
  });

  it('a last name written alone finds its person beyond the names too', async () => {
    const a = account();
    expect(await personFor(a.inbox, a.names, 'Marin')).toBe(SOFIA);
  });

  it('a name written as closely as it can be among the names is not searched for again', async () => {
    const one = account();
    expect(await personFor(one.inbox, one.names, 'Sophia')).toBe(SOPHIA);
    expect(one.asked).toEqual(['Sophia']);   // the known name's own lookup, and no search beside it
    const whole = account();
    expect(await personFor(whole.inbox, whole.names, 'Sophia Lind')).toBe(SOPHIA);
    expect(whole.asked).toEqual(['Sophia']);
  });

  it('only a person written more closely than every known name comes from the search: a sound-alike written name still finds its sound-alike', async () => {
    const a = account();
    expect(await personFor(a.inbox, a.names, 'Sophie')).toBe(SOPHIA);
  });

  it('with no known name written so or sounding like it, a person found who sounds like the name is it, as a known one would be', async () => {
    const a = account();
    expect(await personFor(a.inbox, [MIA.name], 'Sofi')).toBe(SOFIA);
    expect(await personFor(a.inbox, a.names, 'Sofi')).toBe(SOFIA);   // "Sofi" sounds like Sofia only, not Sophia
  });

  it('a search that fails leaves the names the session holds to decide, as before', async () => {
    const a = account(true);
    expect(await personFor(a.inbox, a.names, 'Sofia Marin')).toBe(SOPHIA);
  });

  it('a name the inbox does not have still has no person', async () => {
    const a = account();
    expect(await personFor(a.inbox, a.names, 'Alex')).toBeNull();
  });
});

describe('the question whether the line names someone else', () => {
  it('is asked only when the inbox matched nobody in the line, and lists the person on the lens and those named in the talk', async () => {
    const mia = await samplePerson('s_mia');
    const lens = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none' }, words: ["I'm on my way."] });
    await new Turn(lens.deps, start({ lens: mia })).final("Tell her I'm on my way.");
    expect(main(lens.calls).questions.unlisted).toEqual(unlistedQuestion(['Mia Korhonen']));
    const talk = rig({ judge: { for_fidget: 0.98, verb: 'ask', person: 'none' } });
    await new Turn(talk.deps, start({ around: around('nothing', [['other', 'Jonas is coming to the match too.']]) })).final('Where did he say to meet?');
    expect(main(talk.calls).questions.unlisted).toEqual(unlistedQuestion(['Jonas Berg']));
    const alone = rig({ judge: { for_fidget: 0.98, verb: 'ask', person: 'none' } });
    await new Turn(alone.deps, start({ held: true })).final('Who asked me about Sunday?');
    expect(main(alone.calls).questions.unlisted).toEqual(unlistedQuestion([]));
    const known = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 's_mia' }, words: ["I'm late."] });
    await new Turn(known.deps, start({ lens: mia })).final("Tell Mia I'm late.");
    expect(main(known.calls).questions).not.toHaveProperty('unlisted');
  });

  it('leaves the person question as it is', async () => {
    const mia = await samplePerson('s_mia');
    const { deps, calls } = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none' }, words: ["I'm on my way."] });
    await new Turn(deps, start({ lens: mia })).final("Tell her I'm on my way.");
    const person = main(calls).questions.person as { criteria: Record<string, string> };
    expect(person.criteria).toEqual({
      s_mia: 'The line means «Mia Korhonen», on telegram, or a name that sounds like it.',
      none: 'The line names nobody in this list, or it is not clear who it means.',
    });
  });

  it('quotes the names it lists, and tells the judge that his own name means nobody', () => {
    const q = unlistedQuestion(['Mia Korhonen', 'Leo Salminen']);
    expect(q.type).toBe('noul');
    expect(q.instructions).toContain(`Listed: ${quoted('Mia Korhonen')}, ${quoted('Leo Salminen')}.`);
    expect(q.instructions).toContain('The assistant is called Fidget: its name in the line never means a person.');
    expect(unlistedQuestion([]).instructions).not.toContain('Listed:');
    expect(UNLISTED_BAR).toBe(0.6);
  });
});

describe('a line that means someone other than the person on the lens, by a name or by who they are', () => {
  it('typed "Text my mom that I\'ll be home for Christmas." with Mia\'s card up is no draft to Mia: a card that could not tell who', async () => {
    const mia = await samplePerson('s_mia');
    const { deps, events, writer } = rig({ judge: { for_fidget: 0.99, verb: 'tell', person: 'none', someone_else: 0.97 }, words: ["I'll be home for Christmas."] });
    expect(await new Turn(deps, start({ held: true, lens: mia })).final("Text my mom that I'll be home for Christmas.")).toEqual({ kind: 'nothing' });
    expect(writer.jobs).toEqual([]);
    expect(drafts(events)).toEqual([]);
    expect(events.at(-1)).toEqual({ t: 'notfound', person: null });   // no word of the line is shown as a name
  });

  it('typed "Ask the doctor if Friday works for the checkup." with Anna\'s card up is no draft to Anna', async () => {
    const anna = await samplePerson('s_anna');
    const { deps, events, writer } = rig({ judge: { for_fidget: 0.9, verb: 'tell', person: 'none', someone_else: 0.96 }, words: ['Does Friday work for the checkup?'] });
    await new Turn(deps, start({ held: true, lens: anna })).final('Ask the doctor if Friday works for the checkup.');
    expect(writer.jobs).toEqual([]);
    expect(events.at(-1)).toEqual({ t: 'notfound', person: null });
  });

  it('heard, "Tell the Airbnb host we\'ll arrive on Saturday." with Sophia\'s card up stays dark, and the recent chats are not asked whose name it sounds like', async () => {
    const sophia = await samplePerson('s_sophia');
    const { deps, events, writer, calls } = rig({ judge: { for_fidget: 0.99, verb: 'tell', person: 'none', someone_else: 0.9 }, words: ["We'll arrive on Saturday."] });
    expect(await new Turn(deps, start({ lens: sophia, around: around('answer') })).final("Tell the Airbnb host we'll arrive on Saturday.")).toEqual({ kind: 'nothing' });
    expect(events).toEqual([]);
    expect(writer.jobs).toEqual([]);
    expect(recentAsked(calls)).toBe(0);
  });

  it('a question about someone else with Leo\'s card up is asked of the whole inbox, not of his chat', async () => {
    const leo = await samplePerson('s_leo');
    const { deps, writer, events } = rig({
      judge: { for_fidget: 0.94, verb: 'ask', person: 'none', about: 'fact', someone_else: 0.96 },
      writes: [{ words: ['No plumber in your recent chats.'], steps: [{ head: ['from', '1'] }] }],
    });
    await new Turn(deps, start({ held: true, lens: leo })).final('What did the plumber say about Thursday?');
    expect(writer.jobs.map((j) => j.kind)).toEqual(['inbox']);
    expect(notfound(events)).toEqual([]);
  });

  it('a line the judge reads as meaning the person on the lens, he or she, still goes to them', async () => {
    const mia = await samplePerson('s_mia');
    const { deps } = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none', someone_else: SOMEONE_ELSE_BAR - 0.01 }, words: ["I'm on my way."] });
    expect(await new Turn(deps, start({ held: true, lens: mia })).final("Tell her I'm on my way.")).toMatchObject({ kind: 'draft', person: { chat: 's_mia' } });
  });

  it('with no reading of it, the line goes to the person on the lens', async () => {
    const mia = await samplePerson('s_mia');
    const drop = (inner: Jev): Jev => ({
      async ask(state, questions, t) {
        const out = await inner.ask(state, questions, t);
        const { someone_else: _, ...answers } = out.answers;
        return { ...out, answers };
      },
    });
    const { deps } = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none', someone_else: 0.95 }, words: ["I'm on my way."], jev: drop });
    expect(await new Turn(deps, start({ held: true, lens: mia })).final("Tell her I'm on my way.")).toMatchObject({ kind: 'draft', person: { chat: 's_mia' } });
  });

  it('is asked only with a card on the lens and nobody the inbox matched, about the person on the lens', async () => {
    const mia = await samplePerson('s_mia');
    const lens = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none' }, words: ["I'm on my way."] });
    await new Turn(lens.deps, start({ lens: mia })).final("Tell her I'm on my way.");
    expect(main(lens.calls).questions.someone_else).toEqual(someoneElseQuestion('Mia Korhonen'));
    const alone = rig({ judge: { for_fidget: 0.98, verb: 'ask', person: 'none' } });
    await new Turn(alone.deps, start({ held: true })).final('Who asked me about Sunday?');
    expect(main(alone.calls).questions).not.toHaveProperty('someone_else');
    const known = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 's_mia' }, words: ["I'm late."] });
    await new Turn(known.deps, start({ lens: mia })).final("Tell Mia I'm late.");
    expect(main(known.calls).questions).not.toHaveProperty('someone_else');
  });

  it('names the person on the lens, quoted, says someone called by who they are is someone else, and that his own name means nobody', () => {
    const q = someoneElseQuestion('Mia Korhonen');
    expect(q.type).toBe('noul');
    expect(q.instructions).toContain(`A card about ${quoted('Mia Korhonen')} is on the lens.`);
    expect(q.instructions).toContain('"my brother", "the doctor" or "the landlord"');
    expect(q.instructions).toContain('The assistant is called Fidget: its name in the line never means a person.');
    expect(SOMEONE_ELSE_BAR).toBe(0.6);
  });
});

describe('a heard message to the person on the lens that also reads as a promise', () => {
  /** The main judge call's person pick as the judge's likeliest, at this score. */
  const leaning = (key: string, p: number) => (inner: Jev): Jev => ({
    async ask(state, questions, t) {
      const out = await inner.ask(state, questions, t);
      if (!('verb' in questions)) return out;
      return { ...out, answers: { ...out.answers, person: { choice: key, confidence: p, probabilities: { [key]: p, ...(key === 'none' ? {} : { none: 1 - p }) } } } };
    },
  });

  it('"Tell her I\'ll be there on Friday." with Mia\'s card up, Mia the judge\'s likeliest pick under its bar and a promise reading of 0.71, is a draft to Mia', async () => {
    const mia = await samplePerson('s_mia');
    const { deps, events, writer } = rig({ judge: { for_fidget: 0.98, verb: 'tell', person: 'none', pledge: 0.71 }, words: ["I'll be there on Friday."], jev: leaning('s_mia', 0.55) });
    const end = await new Turn(deps, start({ lens: mia, around: around('answer') })).final("Tell her I'll be there on Friday.");
    expect(end).toMatchObject({ kind: 'draft', person: { chat: 's_mia' }, text: "I'll be there on Friday." });
    expect(writer.jobs.map((j) => j.kind)).toEqual(['tell']);
    expect(drafts(events)).toHaveLength(1);
  });

  it('"Sure, I\'ll send them tonight." with Mia\'s card up, nobody the judge\'s likeliest pick, is kept as a promise', async () => {
    const mia = await samplePerson('s_mia');
    const { deps, writer } = rig({
      judge: { for_fidget: 0.62, verb: 'tell', person: 'none', pledge: 0.99 }, words: ['Send them the slides tonight.\nwho: none\ndue: none\nowed: them'], jev: leaning('none', 0.78),
    });
    const end = await new Turn(deps, start({ lens: mia, around: around('answer', [['other', 'Can you send me the slides?']]) })).final("Sure, I'll send them tonight.");
    expect(end.kind).not.toBe('draft');
    expect(writer.jobs.map((j) => j.kind)).toEqual(['pledge']);
  });

  it('decide: a heard message to write that is also a promise, with nobody named, is a message only when the judge leans to the person on the lens', () => {
    const pick = (choice: string, p: number) => ({ choice, confidence: p, probabilities: { [choice]: p } });
    const answers = {
      for_fidget: { noul: 0.98 }, named: { noul: 0.1 }, verb: pick('tell', 0.99), about: pick('fact', 0.8), person: pick('none', 0.55), answerable: { noul: 0.1 }, pledge: { noul: 0.71 },
    };
    const heard: Signals = {
      answers, voice: 'self', held: false, nameAlone: false, saysName: false, person: false, stranger: false, shows: 'answer', spokeAgoMs: 2_000,
      hushed: false, busy: false, follow: null, incoming: false, drafting: false,
    };
    expect(decide(heard)).toEqual({ act: 'pledge', quiet: true });
    expect(decide({ ...heard, lensFirst: true })).toEqual({ act: 'tell', overheard: true });
    expect(decide({ ...heard, lensFirst: false })).toEqual({ act: 'pledge', quiet: true });
  });

  it('with Mia the likeliest pick but the line read as meaning someone else, it is kept as a promise', async () => {
    const mia = await samplePerson('s_mia');
    const { deps, writer } = rig({
      judge: { for_fidget: 0.98, verb: 'tell', person: 'none', pledge: 0.9, someone_else: 0.9 }, words: ['Call your brother on Sunday.\nwho: none\ndue: none\nowed: them'], jev: leaning('s_mia', 0.55),
    });
    await new Turn(deps, start({ lens: mia, around: around('answer') })).final("Tell my brother I'll call him on Sunday.");
    expect(writer.jobs.map((j) => j.kind)).toEqual(['pledge']);
  });
});

describe('what is new with someone the judge reads as named but not in the inbox', () => {
  it('typed "What\'s new with Kim?" gets the card that says there is no Kim, not the whole inbox', async () => {
    const { deps, events, writer } = rig({ judge: { for_fidget: 0.98, verb: 'ask', person: 'none', about: 'summary', unlisted: 0.92 }, words: ['x'] });
    await new Turn(deps, start({ held: true })).final("What's new with Kim?");
    expect(writer.jobs).toEqual([]);
    expect(events.at(-1)).toEqual({ t: 'notfound', person: null, name: 'Kim' });
  });

  it('a name misheard ("Yonas") is what is new with the person the recent chats give', async () => {
    /** The judge asked on its own which of the recent chats the line means: Jonas. */
    const recent = (inner: Jev): Jev => ({
      async ask(state, questions, t) {
        if (Object.keys(questions).length !== 1 || !('person' in questions)) return inner.ask(state, questions, t);
        return { answers: { person: { choice: 's_jonas', confidence: 0.9, probabilities: { s_jonas: 0.9 } } }, tokens: 100 };
      },
    });
    const { deps, writer } = rig({
      judge: { for_fidget: 0.98, verb: 'ask', person: 'none', about: 'summary', unlisted: 0.95 }, jev: recent,
      writes: [{ words: ['He asked about game night.'], steps: [{ head: ['from', '1'] }] }],
    });
    await new Turn(deps, start({ held: true })).final("What's new with Yonas?");
    expect(writer.jobs).toEqual([expect.objectContaining({ kind: 'summary', who: 'Jonas Berg' })]);
  });

  it('with nobody named, it is still what is new in the whole inbox', async () => {
    const { deps, writer } = rig({ judge: { for_fidget: 0.98, verb: 'ask', person: 'none', about: 'summary', named: 0.95 }, writes: [{ words: ['Mia asked if you are on your way.'] }] });
    await new Turn(deps, start()).final('Fidget, anything new?');
    expect(writer.jobs.map((j) => j.kind)).toEqual(['inbox']);
  });
});

describe('a promise\'s who: line whose first word is not the name, beyond the names the session holds', () => {
  const person = (name: string, chat: string): InboxPerson => ({ name, network: 'telegram', chat, lastAt: null, unread: 0 });
  const SOFIA = person('Sofia Marin', 'c_sofia');
  const SOPHIA = person('Sophia Lind', 'c_sophia');
  /** An account's inbox: `all` its people, searched by the start of any word of their names. */
  function account(all: InboxPerson[]) {
    const asked: string[] = [];
    const inbox = {
      async people(q: string) {
        asked.push(q);
        return all.filter((p) => p.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q.toLowerCase())));
      },
    } as unknown as Inbox;
    return { inbox, asked };
  }

  it('"Aunt Sofia", with Sofia Marin a recent chat and Aunt Mary an older one, is Sofia Marin, also from a message sent to her', async () => {
    const AUNT_MARY = person('Aunt Mary', 'c_aunt_mary');
    const a = account([SOFIA, SOPHIA, AUNT_MARY]);
    expect(await personFor(a.inbox, [SOFIA.name, SOPHIA.name], 'Aunt Sofia')).toBe(SOFIA);
    expect(await personFor(a.inbox, [SOFIA.name, SOPHIA.name], 'Aunt Sofia', SOFIA)).toBe(SOFIA);
  });

  it('"The garage", with an older chat "The Landlord", has no person', async () => {
    const a = account([SOFIA, SOPHIA, person('The Landlord', 'c_landlord')]);
    expect(await personFor(a.inbox, [SOFIA.name, SOPHIA.name], 'The garage')).toBeNull();
  });

  it('"Dr Smith", with Leo Smith a recent chat and Dr Jones an older one, is Leo Smith; an older "Dr Smith" itself is found', async () => {
    const LEO = person('Leo Smith', 'c_leo');
    const a = account([LEO, person('Dr Jones', 'c_dr_jones')]);
    expect(await personFor(a.inbox, [LEO.name], 'Dr Smith')).toBe(LEO);
    const DR_SMITH = person('Dr Smith', 'c_dr_smith');
    const b = account([LEO, person('Dr Jones', 'c_dr_jones'), DR_SMITH]);
    expect(await personFor(b.inbox, [LEO.name], 'Dr Smith')).toBe(DR_SMITH);
  });

  it('a person found must hold every word written: "Jo Li" is not "Jo Smith"', async () => {
    const a = account([person('Jo Smith', 'c_jo')]);
    expect(await personFor(a.inbox, [], 'Jo Li')).toBeNull();
  });
});
