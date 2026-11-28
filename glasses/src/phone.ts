import './phone.css';
import type { Note, Pledge } from '@fidget/shared';
import type { MemoryView } from './memory';
import type { Art, PoseName, TrailEntry } from './types';
import type { VoiceView } from './voice';
import { alike, calledBy, clock, dueWhen, firstName, networkName } from './words';

export type PhoneStatus = 'starting' | 'listening' | 'hold' | 'offrecord' | 'offline' | 'notsetup' | 'paused' | 'busy' | 'resting' | 'nomic' | 'nohear';
export interface PhoneState {
  status: PhoneStatus; mode: 'sample' | 'account'; listen: 'always' | 'hold'; voices: 'all' | 'mine'; record: boolean; keyProblem: 'none' | 'refused' | 'plan';
  people: { chat: string; name: string; network: string; picked: boolean }[];   // the recent direct chats
  everyone: boolean;
  trail: TrailEntry[];   // newest first
  scripted: boolean;     // a script plays: the sample inbox is used, whatever key is saved
  pledges: Pledge[];     // the open promises, in the order they were made
}
export interface PhoneActions {
  say(text: string, who?: 'self' | 'other', played?: boolean): void;   // with who: a line heard in that voice, as in a conversation; played: a line of Play a conversation
  setKey(key: string | null): void; setListen(mode: 'always' | 'hold'): void; setVoices(mode: 'all' | 'mine'): void; setRecord(off: boolean): void;
  setPicked(picked: string[] | 'all'): void; clearTrail(): void;
  again(): void;   // Fidget shows the app again, from the glasses part
  donePledge(id: string): void;   // a promise is ticked off
}

const STATUS: Record<PhoneStatus, string> = {
  starting: 'Starting…',
  listening: 'Listening',
  hold: 'Hold to talk',
  offrecord: 'Off the record',
  offline: 'No connection',
  notsetup: 'Not set up. See Your messages.',
  paused: 'The sample inbox is resting. Use your own key below.',
  busy: 'Too many people here are trying Fidget. It tries again by itself.',
  resting: 'Fidget is resting. Try again later.',
  nomic: 'No microphone. Type below.',
  nohear: 'Hearing is down for a moment. Type below.',
};

const KEY_PROBLEM = { refused: 'That key was refused.', plan: 'That account has no API plan yet.' } as const;
const NOT_SET_UP = { refused: 'Key refused. See Your messages.', plan: 'No API plan yet. See Your messages.' } as const;
const KEY_LOOKS_WRONG = "That doesn't look like a Chesly key.";

// What Fidget hears and keeps: only the first line follows how he listens and whose voices he hears.
const HEARS = {
  hold: 'He listens only while you hold your temple.',
  all: 'He listens to the conversation you are in, to catch what he can answer.',
  mine: 'He listens to your voice only. What the glasses hear as another voice never leaves the phone.',
} as const;
const KEEPS = [
  "Words go to a speech service, and to the services that read them and write his answers. Fidget's server keeps no sound and no transcript; the voices he knows are kept as prints, numbers made from their sound, until you forget them under Voices he knows.",
  'The last minute and a half stays in memory so he can follow, then it is gone.',
  'He writes down short notes of what is worth keeping, and keeps them until you forget them under What he remembers.',
  "For the time, the weather and where you are, he uses your phone's clock, your connection's rough city and MET Norway's forecast, only to answer, and keeps none of it.",
  'Only your voice can write a message, and nothing is sent until you tap or tell him to send it.',
  'Promises stay on this phone until you tick them off.',
  "Today's trail stays on this phone and is gone tomorrow.",
];

const TRY_SAMPLE = [
  "Tell Mia I'm ten minutes late.",
  'Reply to Jonas.',
  "When is Leo's birthday?",
  "Tell Mia when Sophia's train gets in.",
  'What did Sophia say about the venue?',
  'Where did Jonas say to meet?',
  'Do I need a jacket?',
  'How far away is the moon?',
];
const TRY_ACCOUNT = ['Who did I talk to last?', 'What did I miss?', 'How far away is the moon?'];
const SAMPLE_PEOPLE = 'In it: Mia, Anna, Sophia, Jonas, Leo and Sofia.';

// A conversation of the wearer and a friend, said on the live session as heard lines in their voices, so the lens can be
// seen to follow it: the friend's questions are whispered. Each line waits its time after the one before (ms).
type Played = { say: string; who: 'self' | 'other'; after: number };
const PLAY_SAMPLE: Played[] = [
  { say: 'Are you coming to the match with Jonas later?', who: 'self', after: 0 },
  { say: 'Yes! Where did Jonas say to meet before the match?', who: 'other', after: 2500 },
  { say: 'I read that octopuses can open jars.', who: 'self', after: 6500 },
  { say: 'How many hearts does an octopus have?', who: 'other', after: 2500 },
  { say: "I'll send you the photos tonight.", who: 'self', after: 6500 },
];
const PLAY_ACCOUNT: Played[] = [
  { say: "My nephew keeps asking me science questions I can't answer.", who: 'self', after: 0 },
  { say: 'Like, why is the sky blue?', who: 'other', after: 2500 },
  { say: 'I read that octopuses can open jars.', who: 'self', after: 6500 },
  { say: 'How many hearts does an octopus have?', who: 'other', after: 2500 },
  { say: "I'll send you the photos tonight.", who: 'self', after: 6500 },
];
const PLAY_LAST_MS = 7000;   // the last whisper's time on the lens, before the button can play again
const PLAY = 'Play a conversation';
const SAY_NOTE = { always: 'Or just say it with your glasses on.', hold: 'Or hold your temple and say it.' } as const;
/** The line under "Try it" for a way of listening, where the host words it its own way. */
export type TryNote = Partial<Record<'always' | 'hold', string>>;
/**
 * The status line where the host words it its own way: `words` gives the host's line for a status, or nothing to keep the
 * phone's own; `watch` is handed the phone's redraw, for the host to call when what its words depend on changes.
 */
export interface StatusNote { words?: (status: PhoneStatus) => string | undefined; watch?: (redraw: () => void) => void }
const PLAYING = 'Playing…';

const PICTURE = { w: 192, h: 64 };

const REACH = 'Only their new messages light the lens. Messages from anyone else wait until you ask.';
// The quiet line under the listening choices, following them.
const HEARS_NOTE = {
  all: 'Fidget answers what he knows, whoever asks. Only your voice can write a message.',
  mine: 'Fidget listens to you only. What the glasses hear as another voice never leaves the phone.',
  hold: 'Hold your temple and say anything.',
} as const;
const SCRIPT_PLAYS = 'A script is playing, so Fidget uses the sample inbox, whatever key is saved.';

// Your voice: teaching Fidget the wearer's voice, so the lens asks when a line does not sound like him.
/** What the host gives the page for teaching his voice; note: the line under the button, where the host words it its own way. */
export interface VoiceBlock { teach(): void; stop(): void; forget(): void; note?: string }
const VOICE_LEAD = 'Teach Fidget your voice. When a line that would write, send, change or drop a message does not sound like you, the draft asks: Was that you?';
const VOICE_NOTE = 'About eight seconds of reading out loud, with your glasses on.';
const VOICE_READ = 'The north wind and the sun were arguing which of them was stronger, when a traveller came along, wrapped in a warm cloak.';
const VOICE_KEPT = 'He knows your voice.';
const VOICE_KEPT_NOTE = 'When a line does not sound like you, the draft asks: Was that you? A tap says yes. A voice like yours can still pass.';
const VOICE_HELD = 'A line that sounds like you but was not taken as yours lights nothing. Tap the dark lens within 15 seconds and he asks about it.';
const VOICE_MEMORY = 'This phone would not keep it, so he forgets it when Fidget closes.';
const VOICE_QUIET = 'I heard too little. Is he listening? Try again somewhere quiet.';
// What he remembers: his notes, newest first and by day, with a way to forget one or all and to stop him writing any.
/** What the host gives the page for the wearer's notes. */
export interface MemoryBlock {
  forget(id?: string): void; remember(on: boolean): void; name(name: string): void;
  // the voices he knows, where the host keeps them: the switch, forget one or all, and the wearer's name for a voice he heard
  voices?(on: boolean): void; unvoice?(id?: string): void; whois?(id: string, name: string): void;
}
const NOTES_LEAD = 'He writes down what is worth keeping from the conversations you are in, and uses it when it helps.';
const NOTES_NONE = 'Nothing yet. Talk as you do, and he writes down what is worth keeping.';
const NOTES_OFF = 'He is not writing anything down. What he kept stays until you forget it.';
const NOTES_SAMPLE = 'With the sample inbox he starts with a few sample notes from this week.';
const NOTES_FOLDED = 8;   // the newest notes shown before the list folds
// Voices he knows: on until the wearer turns them off; the voices he knows, and those he heard and holds for a few days unnamed.
export const VOICES_OFF = 'He can learn the voices of the people you talk with, from how they introduce themselves, and know them again. Then a note says who said it.';
export const VOICES_ON = 'He learns the voices of the people you talk with, from how they introduce themselves, and knows them again. Then a note says who said it. Learning one and knowing it again lights nothing on the lens.';
export const VOICES_NONE = 'None yet. When someone says who they are, he learns their voice.';
export const VOICES_HOW = 'Each voice is kept as a print, numbers made from its sound, never the sound itself, on Fidget\'s server, for you alone, until you forget it. When he is not sure, it is someone.';
export const VOICES_CONSENT = 'Knowing a person by their voice is personal data about them. Turn it off where the people around you are not fine with it.';
export const VOICES_HEARD = 'Voices he heard but cannot name are held for three days, then forgotten.';

/** The day a note was heard, as a heading: Today, Yesterday, or the weekday and the date. */
function dayHeading(iso: string, now: Date, zone: string): string {
  const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  if (day(at) === day(now)) return 'Today';
  if (day(at) === day(new Date(now.getTime() - 86_400_000))) return 'Yesterday';
  return new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long' }).format(at);
}

/** The quiet line under a note: whom it is about and the time it was heard. */
function noteLine(n: Note, zone: string): string {
  const who = n.mine ? 'You' : n.about === null ? '' : firstName(n.about);
  return [who, clock(n.at, zone)].filter(Boolean).join(' \u00b7 ');
}

const VOICE_KEEPS = [
  "Your voice clip stays on this phone. Fidget's server holds it in memory only, while you talk.",
  'Each line he hears goes once more, with your clip, to the speech service, to check it sounds like you.',
];
const NOTHING_TODAY = 'Nothing yet today.';
const TODAY_FOLDED = 3;   // the newest exchanges shown before Today folds, so it never pushes the settings away
const NO_PROMISES = 'Nothing yet. Promise someone something out loud, and Fidget keeps it.';
const PROMISES_FOLDED = 5;   // the promises shown before the list folds
const TICK_MS = 400;         // a ticked promise shows its tick this long before it leaves the list

/** The quiet line under a promise: '{first name} · {when}', one of the two, or 'no date'. */
function pledgeLine(p: Pledge, now: Date, zone: string): string {
  const name = p.person ? calledBy(p.person) : p.name?.trim() ? firstName(p.name) : '';
  const due = p.due === null ? '' : dueWhen(p.due, now, zone);
  return [name, due].filter(Boolean).join(' \u00b7 ') || 'no date';
}

/** The order of a group: dated ones by their time, the soonest first; then those with no date, the newest first. */
function inOrder(pledges: Pledge[]): Pledge[] {
  const time = (iso: string | null) => (iso === null ? Number.NaN : new Date(iso).getTime());
  const dated = pledges.filter((p) => !Number.isNaN(time(p.due))).sort((x, y) => time(x.due) - time(y.due));
  const undated = pledges.filter((p) => Number.isNaN(time(p.due))).reverse();
  return [...dated, ...undated];
}

export function keyLooksRight(key: string): boolean {
  return /^ck_live_\S{16,}$/.test(key.trim());
}

type Attrs = Record<string, string>;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

function onEnter(input: HTMLInputElement, fn: () => void): void {
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    fn();
  });
}

function textField(placeholder: string, type: 'text' | 'password', enterkeyhint: string): HTMLInputElement {
  return el('input', {
    class: 'fp-field',
    type,
    placeholder,
    'aria-label': placeholder,
    autocomplete: 'off',
    autocapitalize: type === 'password' ? 'off' : 'sentences',
    spellcheck: 'false',
    enterkeyhint,
  });
}

export function mountPhone(
  root: HTMLElement,
  actions: PhoneActions,
  art: Art,
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  now: () => Date = () => new Date(),
  tryNote: TryNote = {},
  statusNote: StatusNote = {},
  voiceBlock?: VoiceBlock,
  memoryBlock?: MemoryBlock,
): { update(state: PhoneState): void; fidget(pose: PoseName, frame: number): void; voice(view: VoiceView): void; memory(view: MemoryView): void } {
  const sayNoteFor = (listen: 'always' | 'hold'): string => tryNote[listen] ?? SAY_NOTE[listen];
  let state: PhoneState | null = null;

  // Fidget's card
  const status = el('p', { class: 'fp-status', 'data-status': '', 'aria-live': 'polite' }, STATUS.starting);
  const canvas = el('canvas', { class: 'fp-fidget', width: String(PICTURE.w), height: String(PICTURE.h), 'aria-hidden': 'true' });
  const card = el('section', { class: 'fp-card', 'data-section': 'fidget' }, el('div', { class: 'fp-card-text' }, el('h1', {}, 'Fidget'), status), canvas);

  // Try it
  const sayField = textField("Type what you'd say", 'text', 'send');
  const sayButton = el('button', { class: 'fp-button fp-primary', type: 'button' }, 'Say it');
  const sayIt = (): void => {
    const text = sayField.value.trim();
    if (!text) return;
    actions.say(text);
    sayField.value = '';
  };
  sayButton.addEventListener('click', sayIt);
  onEnter(sayField, sayIt);
  const chips = (lines: string[]): HTMLDivElement =>
    el(
      'div',
      { class: 'fp-chips fp-examples' },
      ...lines.map((line) => {
        const chip = el('button', { class: 'fp-chip', type: 'button' }, line);
        chip.addEventListener('click', () => actions.say(line));
        return chip;
      }),
    );
  const sampleChips = chips(TRY_SAMPLE);
  const accountChips = chips(TRY_ACCOUNT);
  const playButton = el('button', { class: 'fp-button fp-play', type: 'button' }, PLAY);
  playButton.addEventListener('click', () => {
    if (playButton.disabled) return;
    const lines = state?.mode === 'account' ? PLAY_ACCOUNT : PLAY_SAMPLE;
    playButton.disabled = true;
    playButton.textContent = PLAYING;
    let at = 0;
    for (const line of lines) {
      at += line.after;
      if (at === 0) actions.say(line.say, line.who, true);
      else setTimeout(() => actions.say(line.say, line.who, true), at);
    }
    setTimeout(() => {
      playButton.disabled = false;
      playButton.textContent = PLAY;
    }, at + PLAY_LAST_MS);
  });
  // A conversation can only be followed while he hears the whole of it, so the button shows only then.
  const sayNote = el('p', { class: 'fp-note' }, sayNoteFor('always'));
  const playNote = el('p', { class: 'fp-note' }, 'You and a friend talk. Fidget whispers what he knows and catches a promise, just to show you.');
  const tryIt = el(
    'section',
    { class: 'fp-section', 'data-section': 'try' },
    el('h2', {}, 'Try it'),
    el('div', { class: 'fp-row' }, sayField, sayButton),
    sayNote,
    sampleChips,
    accountChips,
    playButton,
    playNote,
  );

  // Your messages
  const keyField = textField('Paste a Chesly API key', 'password', 'done');
  const keyButton = el('button', { class: 'fp-button fp-primary', type: 'button' }, 'Use my messages');
  const sampleAlert = el('p', { class: 'fp-alert', role: 'alert' });
  const scriptNote = el('p', { class: 'fp-note' }, SCRIPT_PLAYS);
  let keyLooksWrong = false;
  const useKey = (): void => {
    const key = keyField.value.trim();
    if (!keyLooksRight(key)) {
      keyLooksWrong = true;
      render();
      return;
    }
    keyField.value = '';
    keyField.blur();
    keyLooksWrong = false;
    actions.setKey(key);
    render();
  };
  keyButton.addEventListener('click', useKey);
  onEnter(keyField, useKey);
  keyField.addEventListener('input', () => {
    if (!keyLooksWrong) return;
    keyLooksWrong = false;
    render();
  });
  const sample = el(
    'div',
    { 'data-mode': 'sample' },
    el('p', { class: 'fp-lead' }, 'Fidget is using a sample inbox. Nothing you send here goes anywhere.'),
    scriptNote,
    el('p', { class: 'fp-people' }, SAMPLE_PEOPLE),
    keyField,
    keyButton,
    sampleAlert,
    el('p', { class: 'fp-note' }, 'Make a key at web.chesly.app/api/keys. It needs a Chesly API plan.'),
  );

  const accountLead = el('p', { class: 'fp-lead' }, 'Fidget is reading your own messages.');
  const accountAlert = el('p', { class: 'fp-alert', role: 'alert' });
  const backButton = el('button', { class: 'fp-button', type: 'button' }, 'Back to the sample inbox');
  backButton.addEventListener('click', () => actions.setKey(null));
  const account = el('div', { 'data-mode': 'account' }, accountLead, accountAlert, backButton);

  const messages = el('section', { class: 'fp-section', 'data-section': 'messages' }, el('h2', {}, 'Your messages'), sample, account);

  // Listening: a tap shows at once, and the next state from the app has the last word.
  const radio = (kind: 'fp-choice' | 'fp-option', label: string, chosen: () => boolean, choose: () => void): HTMLButtonElement => {
    const b = el('button', { class: kind, type: 'button', role: 'radio', 'aria-checked': 'false' }, label);
    b.addEventListener('click', () => {
      if (chosen()) return;
      choose();
      showListen();
    });
    return b;
  };
  let listen: PhoneState['listen'] = 'always';
  let voices: PhoneState['voices'] = 'all';
  const always = radio('fp-choice', 'Always listen', () => listen === 'always', () => {
    listen = 'always';
    actions.setListen('always');
  });
  const hold = radio('fp-choice', 'Hold to talk only', () => listen === 'hold', () => {
    listen = 'hold';
    actions.setListen('hold');
  });
  const whole = radio('fp-option', 'The whole conversation', () => voices === 'all', () => {
    voices = 'all';
    actions.setVoices('all');
  });
  const mine = radio('fp-option', 'Only my voice', () => voices === 'mine', () => {
    voices = 'mine';
    actions.setVoices('mine');
  });
  const voiceChoices = el('div', { class: 'fp-options', role: 'radiogroup', 'aria-label': 'Whose voices' }, whole, mine);
  const hearsNote = el('p', { class: 'fp-note' }, HEARS_NOTE.all);
  const hears = el('li', {}, HEARS.all);
  function showListen(): void {
    always.setAttribute('aria-checked', String(listen === 'always'));
    hold.setAttribute('aria-checked', String(listen === 'hold'));
    whole.setAttribute('aria-checked', String(voices === 'all'));
    mine.setAttribute('aria-checked', String(voices === 'mine'));
    voiceChoices.hidden = listen === 'hold';
    hearsNote.textContent = HEARS_NOTE[listen === 'hold' ? 'hold' : voices];
    hears.textContent = HEARS[listen === 'hold' ? 'hold' : voices];
    sayNote.textContent = sayNoteFor(listen);
    const plays = listen === 'always' && voices === 'all';
    playButton.hidden = !plays;
    playNote.hidden = !plays;
  }
  const recordButton = el('button', { class: 'fp-button', type: 'button' }, 'Go off the record');
  recordButton.addEventListener('click', () => actions.setRecord(!(state?.record ?? false)));
  const listening = el(
    'section',
    { class: 'fp-section', 'data-section': 'listening' },
    el('h2', { id: 'fp-listening' }, 'Listening'),
    el('div', { class: 'fp-choices', role: 'radiogroup', 'aria-labelledby': 'fp-listening' }, always, hold),
    voiceChoices,
    hearsNote,
    recordButton,
  );

  // Who can reach your lens: a tap shows at once, and the next state from the app has the last word.
  let people: PhoneState['people'] = [];
  let everyone = false;
  const pick = (next: string[] | 'all'): void => {
    everyone = next === 'all';
    people = people.map((p) => ({ ...p, picked: next !== 'all' && next.includes(p.chat) }));
    actions.setPicked(next);
    render();
  };
  const everyoneChip = el('button', { class: 'fp-chip', type: 'button', 'aria-pressed': 'false' }, 'Everyone');
  everyoneChip.addEventListener('click', () => pick(everyone ? [] : 'all'));
  const pickChips = el('div', { class: 'fp-chips fp-picks', role: 'group', 'aria-labelledby': 'fp-people' }, everyoneChip);
  const personChips = new Map<string, HTMLButtonElement>();
  let chipsFor = '';
  const reach = el(
    'section',
    { class: 'fp-section', 'data-section': 'people' },
    el('h2', { id: 'fp-people' }, 'Who can reach your lens'),
    pickChips,
    el('p', { class: 'fp-note' }, REACH),
  );

  // Today
  const turns = el('ol', { class: 'fp-trail' });
  const nothingToday = el('p', { class: 'fp-empty' }, NOTHING_TODAY);
  const clearButton = el('button', { class: 'fp-text-button fp-clear', type: 'button' }, 'Clear today');
  clearButton.addEventListener('click', () => actions.clearTrail());
  const moreButton = el('button', { class: 'fp-text-button', type: 'button', 'aria-expanded': 'false' });
  let unfolded = false;
  moreButton.addEventListener('click', () => {
    unfolded = !unfolded;
    renderTrail(state?.trail ?? []);
  });
  const todayActions = el('div', { class: 'fp-today-actions' }, moreButton, clearButton);
  let trailFor = '';
  const today = el('section', { class: 'fp-section', 'data-section': 'today' }, el('h2', {}, 'Today'), nothingToday, turns, todayActions);

  // Promises: what you owe, then what is owed to you. A row is made once per promise and kept, so a focused tick keeps its focus.
  const promisesTitle = el('h2', { tabindex: '-1' }, 'Promises');
  const noPromises = el('p', { class: 'fp-empty' }, NO_PROMISES);
  const oweList = el('ul', { class: 'fp-pledges' });
  const owedList = el('ul', { class: 'fp-pledges' });
  const owe = el('div', { class: 'fp-pledge-group' }, el('h3', {}, 'You owe'), oweList);
  const owed = el('div', { class: 'fp-pledge-group' }, el('h3', {}, 'Owed to you'), owedList);
  const promisesMore = el('button', { class: 'fp-text-button fp-promises-more', type: 'button', 'aria-expanded': 'false' });
  let promisesUnfolded = false;
  promisesMore.addEventListener('click', () => {
    promisesUnfolded = !promisesUnfolded;
    renderPledges();
  });
  type Row = { li: HTMLLIElement; what: HTMLParagraphElement; line: HTMLParagraphElement; tick: HTMLButtonElement };
  const rows = new Map<string, Row>();
  const ticking = new Map<string, Pledge>();   // ticked, still showing the tick
  const ticked = new Set<string>();             // ticked and gone from the list, until the state agrees
  let shownOrder: string[] = [];
  const promises = el('section', { class: 'fp-section', 'data-section': 'promises' }, promisesTitle, noPromises, owe, owed, promisesMore);

  // What he remembers, where the host keeps notes: the newest first, by day, a note forgotten with its button, all with one more.
  const nameField = textField('What he calls you', 'text', 'done');
  const nameButton = el('button', { class: 'fp-button', type: 'button' }, 'Save');
  const saveName = (): void => {
    memoryBlock?.name(nameField.value);
    nameField.blur();
  };
  nameButton.addEventListener('click', saveName);
  onEnter(nameField, saveName);
  const notesState = el('p', { class: 'fp-note' }, NOTES_LEAD);
  const notesNone = el('p', { class: 'fp-empty' }, NOTES_NONE);
  const notesSample = el('p', { class: 'fp-note' }, NOTES_SAMPLE);
  const notesList = el('div', { class: 'fp-notes' });
  const notesMore = el('button', { class: 'fp-text-button', type: 'button', 'aria-expanded': 'false' });
  const switchButton = el('button', { class: 'fp-button', type: 'button' }, 'Stop remembering');
  const forgetAll = el('button', { class: 'fp-text-button fp-clear', type: 'button' }, 'Forget everything');
  let memoryView: MemoryView = { notes: null, on: true, name: '' };
  let notesUnfolded = false;
  notesMore.addEventListener('click', () => {
    notesUnfolded = !notesUnfolded;
    showMemory(memoryView);
  });
  switchButton.addEventListener('click', () => memoryBlock?.remember(!memoryView.on));
  forgetAll.addEventListener('click', () => memoryBlock?.forget());
  const remembers = el(
    'section',
    { class: 'fp-section', 'data-section': 'notes' },
    el('h2', {}, 'What he remembers'),
    notesState,
    notesSample,
    el('div', { class: 'fp-row' }, nameField, nameButton),
    notesNone,
    notesList,
    el('div', { class: 'fp-today-actions' }, notesMore, forgetAll),
    switchButton,
  );
  function showMemory(view: MemoryView): void {
    memoryView = view;
    if (memoryBlock?.voices) showVoices(view);
    if (document.activeElement !== nameField) nameField.value = view.name;
    const notes = view.notes ?? [];
    notesState.textContent = view.on ? NOTES_LEAD : NOTES_OFF;
    switchButton.textContent = view.on ? 'Stop remembering' : 'Start remembering';
    notesNone.hidden = notes.length > 0 || view.notes === null;
    forgetAll.hidden = notes.length === 0;
    const folds = notes.length > NOTES_FOLDED;
    if (!folds) notesUnfolded = false;
    notesMore.hidden = !folds;
    notesMore.textContent = notesUnfolded ? 'Show fewer' : `Show all ${notes.length}`;
    notesMore.setAttribute('aria-expanded', String(notesUnfolded));
    const shown = folds && !notesUnfolded ? notes.slice(0, NOTES_FOLDED) : notes;
    const groups: { day: string; notes: Note[] }[] = [];
    for (const n of shown) {
      const day = dayHeading(n.at, now(), zone);
      if (groups.at(-1)?.day !== day) groups.push({ day, notes: [] });
      groups.at(-1)!.notes.push(n);
    }
    notesList.replaceChildren(...groups.map((g) => el(
      'div',
      { class: 'fp-pledge-group' },
      el('h3', {}, g.day),
      el('ul', { class: 'fp-pledges' }, ...g.notes.map((n) => {
        const forget = el('button', { class: 'fp-text-button', type: 'button', 'aria-label': `Forget: ${n.text}` }, 'Forget');
        forget.addEventListener('click', () => memoryBlock?.forget(n.id));
        return el('li', { class: 'fp-pledge fp-note-row' }, el('div', { class: 'fp-pledge-text' }, el('p', { class: 'fp-pledge-what' }, n.text), el('p', { class: 'fp-pledge-when' }, noteLine(n, zone))), forget);
      })),
    )));
  }
  // Voices he knows, where the host keeps them: the switch, each voice with Forget, each unnamed one with a field to name it.
  const voicesLead = el('p', { class: 'fp-note' }, VOICES_OFF);
  const voicesNew = el('p', { class: 'fp-note', 'data-voice-new': '' });
  const voicesNone = el('p', { class: 'fp-empty' }, VOICES_NONE);
  const voicesList = el('ul', { class: 'fp-pledges' });
  const heardTitle = el('h3', {}, 'Who said it?');
  const heardList = el('ul', { class: 'fp-pledges' });
  const heardNote = el('p', { class: 'fp-note' }, VOICES_HEARD);
  const voicesHow = el('p', { class: 'fp-note' }, VOICES_HOW);
  const voicesConsent = el('p', { class: 'fp-note' }, VOICES_CONSENT);
  const voicesSwitch = el('button', { class: 'fp-button', type: 'button' }, 'Learn voices');
  const voicesForgetAll = el('button', { class: 'fp-text-button fp-clear', type: 'button' }, 'Forget all voices');
  let voicesOn = false;
  voicesSwitch.addEventListener('click', () => memoryBlock?.voices?.(!voicesOn));
  voicesForgetAll.addEventListener('click', () => memoryBlock?.unvoice?.());
  const voicesSection = el(
    'section',
    { class: 'fp-section', 'data-section': 'voices' },
    el('h2', {}, 'Voices he knows'),
    voicesLead, voicesNew, voicesNone, voicesList, el('div', { class: 'fp-pledge-group' }, heardTitle, heardList), heardNote,
    el('div', { class: 'fp-today-actions' }, voicesForgetAll),
    voicesHow, voicesConsent, voicesSwitch,
  );
  function showVoices(view: MemoryView): void {
    // Until the server says otherwise he learns voices: they are on until the wearer turns them off.
    const v = view.voices ?? { on: true, known: [], heard: [], learned: null };
    voicesOn = v.on;
    voicesLead.textContent = v.on ? VOICES_ON : VOICES_OFF;
    voicesSwitch.textContent = v.on ? 'Stop learning voices' : 'Learn voices';
    voicesNew.hidden = !v.on || v.learned === null;
    voicesNew.textContent = v.learned === null ? '' : `New voice: ${v.learned}`;
    voicesNone.hidden = !v.on || v.known.length > 0;
    voicesList.hidden = v.known.length === 0;
    voicesList.replaceChildren(...v.known.map((k) => {
      const forget = el('button', { class: 'fp-text-button', type: 'button', 'aria-label': `Forget the voice of ${k.name}` }, 'Forget this voice');
      forget.addEventListener('click', () => memoryBlock?.unvoice?.(k.id));
      const line = k.about !== null && k.about !== k.name ? k.about : 'Not in your chats';
      return el('li', { class: 'fp-pledge fp-note-row' }, el('div', { class: 'fp-pledge-text' }, el('p', { class: 'fp-pledge-what' }, k.name), el('p', { class: 'fp-pledge-when' }, line)), forget);
    }));
    const unnamed = v.on ? v.heard : [];
    heardTitle.hidden = unnamed.length === 0;
    heardNote.hidden = unnamed.length === 0;
    heardList.replaceChildren(...unnamed.map((h) => {
      const field = textField('Their name', 'text', 'done');
      const save = el('button', { class: 'fp-button', type: 'button' }, 'Save');
      const name = (): void => {
        if (field.value.trim() === '') return;
        memoryBlock?.whois?.(h.id, field.value);
        field.blur();
      };
      save.addEventListener('click', name);
      onEnter(field, name);
      return el('li', { class: 'fp-pledge' }, el('div', { class: 'fp-pledge-text' }, el('p', { class: 'fp-pledge-what' }, `"${h.line}"`), el('div', { class: 'fp-row' }, field, save)));
    }));
    voicesForgetAll.hidden = v.known.length === 0 && unnamed.length === 0;
  }
  showMemory(memoryView);

  function tickOff(p: Pledge): void {
    if (ticking.has(p.id) || ticked.has(p.id)) return;
    ticking.set(p.id, p);
    actions.donePledge(p.id);
    renderPledges();
    setTimeout(() => {
      const row = rows.get(p.id);
      const focused = row !== undefined && document.activeElement === row.tick;
      const at = shownOrder.indexOf(p.id);
      ticking.delete(p.id);
      ticked.add(p.id);
      renderPledges();
      if (!focused) return;
      // The focus goes on to the next promise, or the one before, or the title when none is left.
      const next = shownOrder[at] ?? shownOrder[at - 1];
      (next === undefined ? promisesTitle : rows.get(next)?.tick ?? promisesTitle).focus();
    }, TICK_MS);
  }

  function rowFor(p: Pledge): Row {
    let row = rows.get(p.id);
    if (row === undefined) {
      const what = el('p', { class: 'fp-pledge-what' });
      const line = el('p', { class: 'fp-pledge-when' });
      const tick = el('button', { class: 'fp-tick', type: 'button', 'aria-pressed': 'false' });
      tick.addEventListener('click', () => tickOff(p));
      row = { li: el('li', { class: 'fp-pledge' }, el('div', { class: 'fp-pledge-text' }, what, line), tick), what, line, tick };
      rows.set(p.id, row);
    }
    if (row.what.textContent !== p.text) row.what.textContent = p.text;
    const line = pledgeLine(p, now(), zone);
    if (row.line.textContent !== line) row.line.textContent = line;
    row.tick.setAttribute('aria-label', `Done: ${p.text}`);
    row.tick.setAttribute('aria-pressed', String(ticking.has(p.id)));
    return row;
  }

  // Puts the rows in order, moving only what moved, so a row that stays is never taken out of the page.
  function place(list: HTMLUListElement, items: HTMLLIElement[]): void {
    items.forEach((li, i) => {
      if (list.children[i] !== li) list.insertBefore(li, list.children[i] ?? null);
    });
    while (list.children.length > items.length) list.lastElementChild?.remove();
  }

  function renderPledges(): void {
    const open = state?.pledges ?? [];
    for (const id of ticked) if (!open.some((p) => p.id === id)) ticked.delete(id);
    const all = [...open.filter((p) => !ticked.has(p.id)), ...[...ticking.values()].filter((t) => !open.some((p) => p.id === t.id))];
    const mine = inOrder(all.filter((p) => p.mine));
    const theirs = inOrder(all.filter((p) => !p.mine));
    shownOrder = [...mine, ...theirs].map((p) => p.id);
    for (const id of [...rows.keys()]) if (!shownOrder.includes(id)) rows.delete(id);
    if (shownOrder.length === 0) promisesUnfolded = false;
    const folds = shownOrder.length > PROMISES_FOLDED;
    let i = 0;
    const show = (p: Pledge): HTMLLIElement => {
      const { li } = rowFor(p);
      li.hidden = folds && !promisesUnfolded && i++ >= PROMISES_FOLDED;
      return li;
    };
    place(oweList, mine.map(show));
    place(owedList, theirs.map(show));
    owe.hidden = !mine.some((p) => !rows.get(p.id)?.li.hidden);
    owed.hidden = !theirs.some((p) => !rows.get(p.id)?.li.hidden);
    noPromises.hidden = shownOrder.length > 0;
    promisesMore.hidden = !folds;
    promisesMore.textContent = promisesUnfolded ? 'Show fewer' : `Show all ${shownOrder.length}`;
    promisesMore.setAttribute('aria-expanded', String(promisesUnfolded));
  }

  // Your voice, where the host can teach it: the lead and a button, his reading while he reads, or that he knows it.
  const voiceLead = el('p', { class: 'fp-lead' }, VOICE_LEAD);
  const voiceRead = el('p', { class: 'fp-read' }, VOICE_READ);
  const voiceHeard = el('p', { class: 'fp-note', 'aria-live': 'polite' });
  const voiceHeld = el('p', { class: 'fp-note' }, VOICE_HELD);
  const voiceNote = el('p', { class: 'fp-note' }, voiceBlock?.note ?? VOICE_NOTE);
  const teachButton = el('button', { class: 'fp-button fp-primary', type: 'button' }, 'Teach him my voice');
  const stopButton = el('button', { class: 'fp-button', type: 'button' }, 'Stop');
  const forgetButton = el('button', { class: 'fp-button', type: 'button' }, 'Forget my voice');
  teachButton.addEventListener('click', () => voiceBlock?.teach());
  stopButton.addEventListener('click', () => voiceBlock?.stop());
  forgetButton.addEventListener('click', () => voiceBlock?.forget());
  const voiceSection = el(
    'section',
    { class: 'fp-section', 'data-section': 'voice' },
    el('h2', {}, 'Your voice'),
    voiceLead, voiceRead, voiceHeard, voiceHeld, teachButton, stopButton, forgetButton, voiceNote,
  );
  const voiceKeeps = VOICE_KEEPS.map((line) => el('li', { hidden: '' }, line));
  function showVoice(view: VoiceView): void {
    const knows = view.state === 'kept' || view.state === 'memory';
    const learning = view.state === 'learning';
    voiceLead.textContent = knows ? VOICE_KEPT : learning ? 'Read this out loud:' : VOICE_LEAD;
    voiceRead.hidden = !learning;
    voiceHeard.hidden = !learning && view.state !== 'quiet' && !knows;
    voiceHeard.textContent = learning
      ? view.heard === 0 ? 'Start when you are ready.' : `Listening… ${Math.min(8, Math.floor(view.heard / 1000))} of 8 seconds`
      : view.state === 'quiet' ? VOICE_QUIET : knows ? VOICE_KEPT_NOTE : '';
    teachButton.hidden = learning || knows;
    stopButton.hidden = !learning;
    forgetButton.hidden = !knows;
    voiceNote.textContent = view.state === 'memory' ? VOICE_MEMORY : voiceBlock?.note ?? VOICE_NOTE;
    voiceNote.hidden = learning || view.state === 'kept';
    voiceHeld.hidden = !knows;
    for (const li of voiceKeeps) li.hidden = !knows;
  }
  showVoice({ state: 'none', heard: 0 });

  // What Fidget hears and keeps
  const keeps = el(
    'section',
    { class: 'fp-section', 'data-section': 'keeps' },
    el('h2', {}, 'What Fidget hears and keeps'),
    el('ul', { class: 'fp-keeps' }, hears, ...KEEPS.map((line) => el('li', {}, line)), ...(voiceBlock ? voiceKeeps : [])),
  );

  // The tour, once more: a quiet line at the very foot, for whoever wants to see it again.
  const againButton = el('button', { class: 'fp-text-button fp-again', type: 'button' }, 'Show me around again');
  againButton.addEventListener('click', () => actions.again());
  const foot = el('footer', { class: 'fp-foot' }, againButton);

  // What he does comes first; what is set once sits lower, together; what he hears and keeps closes the page.
  const settings = el('div', { class: 'fp-settings' }, messages, listening, ...(voiceBlock ? [voiceSection] : []), reach);
  root.replaceChildren(el('main', { class: 'fp' }, card, tryIt, today, promises, ...(memoryBlock ? [remembers] : []), ...(memoryBlock?.voices ? [voicesSection] : []), settings, keeps, foot));
  // iOS WebKit applies :active only under a touch listener, so buttons show their pressed state on a tap.
  root.addEventListener('touchstart', () => undefined, { passive: true });

  statusNote.watch?.(() => render());
  function render(): void {
    const s = state;
    const problem = s && s.keyProblem !== 'none' ? KEY_PROBLEM[s.keyProblem] : '';
    const inAccount = s?.mode === 'account';
    if (s) status.textContent = s.status === 'notsetup' && s.keyProblem !== 'none' ? NOT_SET_UP[s.keyProblem] : statusNote.words?.(s.status) ?? STATUS[s.status];

    sampleChips.hidden = inAccount;
    accountChips.hidden = !inAccount;
    sample.hidden = inAccount;
    account.hidden = !inAccount;
    sampleAlert.textContent = keyLooksWrong ? KEY_LOOKS_WRONG : problem;
    sampleAlert.hidden = !sampleAlert.textContent;
    accountLead.hidden = problem !== '';
    accountAlert.textContent = problem;
    accountAlert.hidden = !problem;

    scriptNote.hidden = s?.scripted !== true;
    notesSample.hidden = inAccount;
    showListen();
    recordButton.textContent = s?.record ? 'Listen again' : 'Go off the record';
    recordButton.classList.toggle('fp-ink', s?.record === true);

    renderPeople();
    renderTrail(s?.trail ?? []);
    renderPledges();
  }

  // The chips are made again only when the people change, so a chip keeps its focus across updates.
  function renderPeople(): void {
    const key = JSON.stringify(people.map((p) => [p.chat, p.name, p.network]));
    if (key !== chipsFor) {
      chipsFor = key;
      personChips.clear();
      // A first name another chat shares, or one that reads like it (Sophia beside Sofia), would make two chips alike, so
      // those show the whole name, as the lens does for namesakes.
      const shared = (p: PhoneState['people'][number]) => people.some((q) => q.chat !== p.chat && alike(firstName(q.name), firstName(p.name)));
      const chips = people.map((p) => {
        const name = shared(p) ? p.name.replace(/\s+/g, ' ').trim() : firstName(p.name);
        const chip = el('button', { class: 'fp-chip', type: 'button', 'aria-pressed': 'false' }, el('span', { class: 'fp-name' }, name), el('span', { class: 'fp-net' }, networkName(p.network)));
        // From Everyone, a person tap narrows it to that person; otherwise it toggles them.
        chip.addEventListener('click', () =>
          pick(everyone ? [p.chat] : people.filter((q) => (q.chat === p.chat ? !q.picked : q.picked)).map((q) => q.chat)),
        );
        personChips.set(p.chat, chip);
        return chip;
      });
      pickChips.replaceChildren(...chips, everyoneChip);
    }
    for (const p of people) personChips.get(p.chat)?.setAttribute('aria-pressed', String(p.picked && !everyone));
    everyoneChip.setAttribute('aria-pressed', String(everyone));
  }

  function renderTrail(trail: TrailEntry[]): void {
    if (trail.length === 0) unfolded = false;
    const folds = trail.length > TODAY_FOLDED;
    const key = JSON.stringify([trail, folds && unfolded]);
    if (key === trailFor) return;
    trailFor = key;
    nothingToday.hidden = trail.length > 0;
    turns.hidden = trail.length === 0;
    todayActions.hidden = trail.length === 0;
    moreButton.hidden = !folds;
    moreButton.textContent = unfolded ? 'Show fewer' : `Show all ${trail.length}`;
    moreButton.setAttribute('aria-expanded', String(unfolded));
    turns.replaceChildren(
      ...trail.map((turn, i) => {
        const li = el(
          'li',
          { class: 'fp-turn' },
          el('p', { class: 'fp-turn-time' }, el('time', { datetime: turn.at }, clock(turn.at, zone))),
          el(
            'div',
            { class: 'fp-turn-text' },
            ...(turn.said ? [el('p', { class: 'fp-turn-said' }, `\u201c${turn.said}\u201d`)] : []),
            el('p', { class: 'fp-turn-back' }, turn.text),
          ),
        );
        li.hidden = folds && !unfolded && i >= TODAY_FOLDED;
        return li;
      }),
    );
  }

  // Fidget himself, drawn as he is on the lens: each grey v becomes rgb(0, v, 0).
  const ctx = canvas.getContext('2d');
  let showing = '';
  let drawn = 0;
  function fidget(pose: PoseName, frame: number): void {
    if (!ctx || typeof createImageBitmap !== 'function') return;
    const key = `${pose}:${frame}`;
    if (key === showing) return;
    showing = key;
    const turn = ++drawn;
    const png = art.pose(pose, frame, 0);
    createImageBitmap(new Blob([png as BlobPart], { type: 'image/png' }))
      .then((bitmap) => {
        if (turn !== drawn) return bitmap.close();
        ctx.clearRect(0, 0, PICTURE.w, PICTURE.h);
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        const image = ctx.getImageData(0, 0, PICTURE.w, PICTURE.h);
        const px = image.data;
        for (let i = 0; i < px.length; i += 4) {
          px[i + 1] = px[i];
          px[i] = 0;
          px[i + 2] = 0;
          px[i + 3] = 255;
        }
        ctx.putImageData(image, 0, 0);
      })
      .catch(() => {
        if (turn === drawn) showing = '';
      });
  }

  render();
  fidget('idle', 0);

  return {
    update(next: PhoneState): void {
      state = next;
      listen = next.listen;
      voices = next.voices;
      people = next.people;
      everyone = next.everyone;
      render();
    },
    fidget,
    voice: showVoice,
    memory: showMemory,
  };
}
