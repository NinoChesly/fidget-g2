// A promise someone else made, with no name said: its line starts with who they are when the line heard says that ("Your sister
// lends you her car on Saturday."), and with They only when it says neither. With They for both, who had promised was lost.
import { describe, expect, it } from 'vitest';
import { readPledge } from '../src/engine/pledges';
import { Turn, type TurnDeps } from '../src/engine/turn';
import { createWriter } from '../src/writer/claude';
import { systemFor, type WriteJob } from '../src/writer/prompts';
import { claudeStreams, wrote } from './fake-stream';
import { NAMES, NOW, ZONE, recorder, recordingInbox, scriptedJev, scriptedWriter } from './fakes';

const SISTER = 'Your sister lends you her car on Saturday.';
const FOUR = `${SISTER}\nwho: none\ndue: 2026-11-28T09:00\nowed: wearer`;

describe('a promise someone else made, with no name said: what its writer is told', () => {
  const s = systemFor('pledge');

  it('starts with who they are when the line says that, and with They otherwise', () => {
    expect(s).toContain("Someone else's is never an instruction: it says what they do, calls the wearer you, and starts with their name: Alex pays you back tomorrow. With no name said, it starts with who they are, when the line says that: Your coach sends you the plan on Monday. Otherwise it starts with They, as most do: They bring the toolbox back on Sunday.");
  });

  it('keeps the line short, the wearer\'s own promise an instruction, and nobody named as who: none', () => {
    expect(s).toContain("The promise, as one short line of at most 10 words with a full stop. The wearer's own promise, or a reminder they asked for, is an instruction to them: Send Leo the deck by Friday. Someone else's is never an instruction: it says what they do, calls the wearer you");
    expect(s).toContain('who: the other person, by the name said (who the wearer promised, or who promised the wearer), or who: none when nobody is named.');
    expect(s).not.toContain('with They when no name is known');
  });
});

describe('a promise that starts with who they are', () => {
  it('comes back from the writer whole, its first line the one shown', async () => {
    const job: WriteJob = { kind: 'pledge', said: "My sister said she'll lend me her car on Saturday.", voice: 'wearer', from: 'talk', to: null, talk: [], now: '2026-11-26T13:00:00Z', names: NAMES };
    const seen: string[] = [];
    expect(await createWriter({ client: claudeStreams([wrote(FOUR)]), zone: ZONE, hedgeMs: 0 }).write(job, (w) => seen.push(w))).toEqual({ ok: true, text: FOUR });
    expect(seen).toEqual([SISTER]);
  });

  it('is read as owed to the wearer, by nobody named, due that day', () => {
    expect(readPledge(FOUR, new Date('2026-11-26T13:00:00Z'), ZONE)).toEqual({ text: SISTER, who: null, due: '2026-11-28T09:00:00+02:00', owed: 'wearer' });
  });

  it('is kept from the wearer telling of it, with who they are in its words and no name', async () => {
    const { events, emit } = recorder();
    const writer = scriptedWriter([{ words: ['Your sister', SISTER], result: { ok: true, text: FOUR } }]);
    const deps: TurnDeps = {
      inbox: recordingInbox(() => NOW), jev: scriptedJev({ judge: { for_fidget: 0.1, verb: 'none', person: 'none', pledge: 0.9 } }), writer, emit,
      now: () => NOW, zone: ZONE, names: NAMES, newId: () => 'd1', pledges: () => [],
    };
    expect(await new Turn(deps, { held: false, lens: null }).final("My sister said she'll lend me her car on Saturday.")).toEqual({ kind: 'pledge' });
    expect(writer.jobs).toMatchObject([{ kind: 'pledge', voice: 'wearer', from: 'talk' }]);
    expect(events.at(-1)).toMatchObject({ t: 'pledge', pledge: { text: SISTER, mine: false, name: null, person: null, due: '2026-11-28T09:00:00+02:00' } });
  });
});
