// Who the wearer is, on the phone: a secret id made once and kept (fidget.me), never shown and never logged, and what he is called
// (fidget.name, from the Even account until he writes his own). Every hello carries both, so the server keeps his notes. The notes
// themselves live on the server: the phone holds the list it was last told, for the phone page, in memory only.

import type { ClientMessage, HeardVoice, KnownVoice, Note, ServerEvent } from '@fidget/shared';

export const ME = 'fidget.me';
export const NAME = 'fidget.name';
const ID_BYTES = 18;   // 144 random bits, 24 characters of base64url

/** The voices he knows, as the phone page shows them: on until the wearer turns them off; learned: the name of one just learned. */
export interface VoicesView { on: boolean; known: KnownVoice[]; heard: HeardVoice[]; learned: string | null }

/**
 * What the phone page shows: the notes, newest first (null until the server says), whether he writes notes, the wearer's name, and
 * the voices he knows.
 */
export interface MemoryView { notes: Note[] | null; on: boolean; name: string; voices?: VoicesView }

export interface MemoryDeps {
  store: { get(key: string): Promise<string>; set(key: string, value: string): Promise<void> };
  keeps: boolean;                               // false while a script plays: nothing read or stored
  // a script that shows the notes: an id of its own for this run, kept nowhere (with keeps false, no id at all otherwise)
  fresh?: boolean;
  // a script that starts from nothing: once the server first tells the notes, the sample's are forgotten and the voices turned on
  blank?: true;
  send: (msg: ClientMessage) => boolean;
  show: (view: MemoryView) => void;
  account?: () => Promise<string>;              // the name on the Even account, where the host can read it
  random?: (bytes: Uint8Array) => Uint8Array;   // a test seam: crypto.getRandomValues when left out
}

export interface Memory {
  start(): Promise<void>;
  hello(): { me?: string; name?: string };      // what every hello carries
  event(e: ServerEvent): void;
  forget(id?: string): void;
  remember(on: boolean): void;
  setName(name: string): void;
  voices(on: boolean): void;                    // learn and know voices, or not
  unvoice(id?: string): void;                   // forget one voice, or every voice
  whois(id: string, name: string): void;        // the wearer's name for a voice he heard
  switched(): void;                             // another inbox, which has a memory of its own: what is shown goes until the server tells it
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const ID = /^[A-Za-z0-9_-]{22,64}$/;

export function createMemory(deps: MemoryDeps): Memory {
  let me: string | null = null;
  let name = '';
  // Until the server says otherwise he learns voices: they are on until the wearer turns them off.
  const unsaid: VoicesView = { on: true, known: [], heard: [], learned: null };
  let view: MemoryView = { notes: null, on: true, name: '' };   // voices: only once the server or the wearer says anything of them
  let blank = deps.blank === true;

  function fresh(): string {
    const bytes = new Uint8Array(ID_BYTES);
    return base64url(deps.random ? deps.random(bytes) : crypto.getRandomValues(bytes));
  }

  function show(next: Partial<MemoryView>): void {
    view = { ...view, ...next };
    deps.show(view);
  }

  return {
    async start() {
      if (!deps.keeps) {
        if (deps.fresh === true) me = fresh();
        return show({ name });
      }
      const stored = await deps.store.get(ME).catch(() => '');
      if (ID.test(stored)) me = stored;
      else {
        me = fresh();
        await deps.store.set(ME, me).catch(() => undefined);
      }
      name = (await deps.store.get(NAME).catch(() => '')).trim();
      if (name === '' && deps.account) name = (await deps.account().catch(() => '')).replace(/\s+/g, ' ').trim().slice(0, 60);
      show({ name });
    },

    hello() {
      if (me === null) return {};
      return { me, ...(name === '' ? {} : { name }) };
    },

    event(e) {
      if (e.t === 'notes') {
        // The notes keep his name when the phone has none of its own (another device of the same account wrote it).
        if (name === '' && e.name !== undefined) name = e.name;
        if (blank) {
          blank = false;
          deps.send({ t: 'forget' });
          deps.send({ t: 'prints', on: true });
          return show({ notes: [], on: e.on, name, voices: { ...(view.voices ?? unsaid), on: true } });
        }
        show({ notes: e.notes, on: e.on, name });
      } else if (e.t === 'prints') {
        show({ voices: { on: e.on, known: e.known, heard: e.heard, learned: e.learned ?? view.voices?.learned ?? null } });
      } else if (e.t === 'noted') {
        show({ notes: [e.note, ...(view.notes ?? []).filter((n) => n.id !== e.note.id)] });
      }
    },

    forget(id) {
      deps.send(id === undefined ? { t: 'forget' } : { t: 'forget', id });
      show({ notes: id === undefined ? [] : (view.notes ?? []).filter((n) => n.id !== id) });
    },

    remember(on) {
      deps.send({ t: 'remember', on });
      show({ on });
    },

    voices(on) {
      deps.send({ t: 'prints', on });
      show({ voices: { ...(view.voices ?? unsaid), on, learned: null } });
    },

    unvoice(id) {
      deps.send(id === undefined ? { t: 'unprint' } : { t: 'unprint', id });
      const v = view.voices ?? unsaid;
      show({ voices: { ...v, known: id === undefined ? [] : v.known.filter((k) => k.id !== id), heard: id === undefined ? [] : v.heard.filter((h) => h.id !== id), learned: null } });
    },

    whois(id, who) {
      const said = who.replace(/\s+/g, ' ').trim().slice(0, 60);
      if (said === '') return;
      deps.send({ t: 'whois', id, name: said });
    },

    switched() {
      // The notes and the voices shown were the other inbox's memory: nothing is shown until the server tells this one's.
      view = { notes: null, on: view.on, name: view.name };
      deps.show(view);
    },

    setName(next) {
      name = next.replace(/\s+/g, ' ').trim().slice(0, 60);
      if (deps.keeps) void deps.store.set(NAME, name).catch(() => undefined);
      deps.send({ t: 'name', name });
      show({ name });
    },
  };
}
