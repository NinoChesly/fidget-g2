// A sample Session on a fake clock, with a scripted judge and whatever writer client, speech socket or other fetch a test hands
// in. Built only from the server's own test fakes. Nothing here touches the network.
import type { ServerEvent } from '@fidget/shared';
import { Session, type SessionDeps } from '../src/engine/session';
import type { AnthropicLike } from '../src/writer/claude';
import type { Connect } from '../src/stt/scribe';
import { NOW, fakeClock, jevFetch, recorder, recordingInbox, type InboxScript, type JevScript, type RecordingInbox } from './fakes';

export const HELLO = '{"t":"hello","v":1,"mode":"sample","listen":"always","zone":"Europe/Helsinki","picked":[]}';
export const HELLO_ALL = '{"t":"hello","v":1,"mode":"sample","listen":"always","zone":"Europe/Helsinki"}';
export const say = (text: string) => JSON.stringify({ t: 'say', text });
export const heard = (text: string, who: 'self' | 'other' = 'self') => JSON.stringify({ t: 'say', text, heard: true, who });
export const send = (draft: string) => JSON.stringify({ t: 'send', draft });
export const kinds = (events: ServerEvent[]) => events.map((e) => (e.t === 'error' ? `error:${e.kind}` : e.t === 'dismiss' ? `dismiss:${e.why}` : e.t));
export const drafts = (events: ServerEvent[]) => events.flatMap((e) => (e.t === 'draft' ? [e] : []));

export interface Given {
  jev?: JevScript; inbox?: InboxScript; anthropic: AnthropicLike; connect?: Connect; other?: typeof fetch; hello?: string | false;
  deps?: Partial<SessionDeps>; realInbox?: boolean;
}

export async function rig(given: Given) {
  const clock = fakeClock(NOW);
  const { events, emit } = recorder();
  const script: JevScript = given.jev ?? {};
  const fetch = jevFetch(script, given.other);
  let inbox: RecordingInbox | null = null;
  let n = 0;
  const deps: SessionDeps = {
    anthropic: given.anthropic, jevKey: 'jk_test', fetch, emit, now: clock.now, setTimer: clock.set, clearTimer: clock.clear,
    newId: () => { n += 1; return `d${n}`; },
    sampleOff: false, callBudget: 9000, hedgeMs: 900, earlyCatch: true, jevAllowed: async () => true,
    ...(given.realInbox ? {} : { makeInbox: () => { inbox = recordingInbox(clock.now, given.inbox ?? {}); return inbox; } }),
    connect: given.connect ?? (async () => { throw new Error('no speech in this test'); }), sttKey: 'ek_test',
    stt: { strategy: 'vad', model: 'scribe_v2_realtime', silenceSecs: 0.3 },
    ...given.deps,
  };
  const session = new Session(deps);
  if (given.hello !== false) await session.onText(given.hello ?? HELLO);
  return { session, events, clock, script, fetch, get sends() { return inbox?.sends ?? []; } };
}
