// The app put together, on whatever the host gives it: the glasses' bridge or a stand-in for it, the session's address,
// and where the phone page and the tour's phone screens go. The phone page comes first, so it shows even where no glasses
// ever answer; everything else waits for the bridge. Every start plays the splash; the tour then shows the app the first
// time, and whenever it is asked to. With ?gallery=1 the lens plays the gallery of cards instead, with no server, no phone
// page and no microphone. With ?lane=1 every write to the lens takes as long as it would on glasses, and is logged.

import { art } from './art';
import { createClock, type Clock } from './clock';
import { createController, SCRIPTED, type Controller } from './controller';
import { createEars, type Hearing } from './ears';
import { createFront } from './front';
import { createLane, type LaneNotes, type Writer } from './lane';
import { createMeter } from './meter';
import { createMirror, mirroring } from './mirror';
import { isPhoneTab, mountPhone, type PhoneTab, type StatusNote, type TryNote } from './phone';
import { chatOnLens, createRenderer, pretextMeasure, wordsShown } from './renderer';
import { motionFor, screenFor } from './screens';
import { ARRIVALS, clipOf, GALLERY_PARTS, pcmOf, playScripts, runScript, SCRIPTS, speak, type Caption, type ScriptHost, type ScriptsHost } from './script';
import { openSession, type Session } from './session';
import { playSplash } from './splash';
import { catchUp } from './stall';
import { createStage } from './stage';
import { createTour, sayBoxes, type Tour } from './tour';
import { createVoice, type Voice } from './voice';
import { createMemory, type Memory, type MemoryView } from './memory';
import { createLensCard } from './tour-lens';
import { mountTourPhone } from './tour-phone';
import { MENU, type Bridge, type Card } from './types';
import { createYard, TOUR_FRAMES } from './yard';

/** 'YYYY-MM-DD' for a moment, in the given time zone. */
function dayIn(zone: string, at: number): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/**
 * What is logged for a card: its kind, and the state of a draft, a whisper, a promise or the home card, which exchange of
 * today is up, or a card that is leaving; then `answering` when it shows the message it answers, `several` when it shows
 * more than one, `suggested` for a draft he proposed, `arrived` for one he proposed for a new message, `from` when it says
 * where its facts came from, `unsure` while it asks, `whose` while it asks "Was that you?", and `looking` while he looks in someone
 * else's chat. Never its text.
 */
function cardLine(card: Card): string {
  const answering = ('answers' in card && card.answers !== undefined) || (card.k === 'catch' && card.reply !== undefined) ? ' answering' : '';
  const more = 'more' in card ? card.more : card.k === 'catch' ? card.reply?.more : undefined;
  const flags = [
    answering,
    more !== undefined && more.length > 0 ? ' several' : '',
    card.k === 'draft' && card.suggested === true ? ' suggested' : '',
    card.k === 'draft' && card.arrived === true ? ' arrived' : '',
    'uses' in card && card.uses !== undefined && card.uses.length > 0 ? ' from' : '',
    card.k === 'draft' && card.unsure === true ? ' unsure' : '',
    card.k === 'draft' && card.whose !== undefined ? ' whose' : '',
    'looking' in card && card.looking !== undefined ? ' looking' : '',
  ].join('');
  if ('leaving' in card && card.leaving === true) return `fidget:card ${card.k} leaving`;
  if (card.k === 'draft' || card.k === 'home' || card.k === 'whisper' || card.k === 'pledge' || card.k === 'due' || card.k === 'reading') return `fidget:card ${card.k} ${card.state}${flags}`;
  if (card.k === 'today') return `fidget:card today ${card.i}`;
  return `fidget:card ${card.k}${flags}`;
}

// The phone page's tab where a script's results land, for the scripts whose results are on the phone page.
const SCRIPT_TABS: Record<string, PhoneTab> = { today: 'today', promises: 'today', voices: 'today', remembers: 'memory', knows: 'memory', table: 'memory', teach: 'settings' };

/** The scripts named in the address (?script=tour,twenty), or none. */
function scriptNames(): string[] {
  const asked = new URLSearchParams(location.search).get('script') ?? '';
  return asked.split(',').map((name) => name.trim()).filter((name) => name !== '');
}

type Tours = Pick<NonNullable<Parameters<typeof createRenderer>[3]>, 'yard' | 'boxes'>;

/**
 * The renderer, writing straight to the bridge, or through the lane when the address asks for it (?lane=1), and what it
 * writes through, which the splash writes through too. The stage's letters' clock stops while the lane carries another
 * write, and the stage looks again each time a write has landed, so a card counts as shown only once the glass shows it.
 * The renderer runs on the app's clock, so a dark lens's wait before its first write ends when a stalled page is poked.
 */
function lensFor(bridge: Bridge, clock: Clock, stage: () => ReturnType<typeof createStage>, tours: Tours = {}): { renderer: ReturnType<typeof createRenderer>; writer: Writer } {
  const freeze = (on: boolean) => stage().freeze(on);
  const landed = () => stage().landed();
  if (new URLSearchParams(location.search).get('lane') !== '1') return { renderer: createRenderer(bridge, art, pretextMeasure, { clock, freeze, landed, ...tours }), writer: bridge };
  const lane: Writer & LaneNotes = createLane(bridge, clock, (line) => console.log(line));
  return { renderer: createRenderer(lane, art, pretextMeasure, { notes: lane, clock, freeze, landed, ...tours }), writer: lane };
}

/** The gallery: only the bridge, the renderer and the stage, playing the cards of the `gallery` script, or one part of it (?gallery=reads). */
async function gallery(part: string, app: AppHost): Promise<void> {
  const bridge = await app.bridge();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const clock = createClock();
  const { renderer } = lensFor(bridge, clock, () => stage);
  let listen: 'always' | 'hold' = 'always';
  let record = false;   // off the record
  const stage = createStage({
    show: (screen) => void renderer.show(screen),
    clock,
    screen: (card) => screenFor(card, { now: new Date(clock.now()), zone, listen, record }),
    motion: motionFor,
    frames: art.frames,
    visible: (full) => wordsShown(pretextMeasure, full),
    caughtUp: renderer.caughtUp,
  });
  // A stalled page's timers catch up on anything that arrives from the glasses.
  bridge.onInput(() => clock.poke());
  // Nothing is said or spoken here: the gallery has no server, no wearer and no microphone. Its holds and menu
  // changes only reach the lens, to film how a hold and each listening mode look.
  const host: ScriptHost = {
    show(card) {
      stage.set(card);
      console.log(cardLine(card));
    },
    card: stage.card,
    settled: stage.settled,
    say: () => undefined,
    input(i) {
      if (i.t === 'hold') {
        stage.hold(i.on);
        renderer.hold(i.on);
      } else if (i.t === 'menu') {
        if (i.id === MENU.record) record = !record;
        else if (i.id === MENU.listen) listen = listen === 'always' ? 'hold' : 'always';
        stage.redraw();
      }
    },
    speak: () => Promise.reject(new Error('fidget:gallery no voice')),
  };
  const steps = Object.hasOwn(GALLERY_PARTS, part) ? GALLERY_PARTS[part]() : SCRIPTS.gallery;
  await runScript(steps, host, clock, (line) => console.log(line), 'gallery');
  console.log('fidget:scripts over');
}

/** What the app runs on. */
export interface AppHost {
  bridge(): Promise<Bridge>;   // the glasses, once they answer
  url: string;                 // the session's socket
  phone: HTMLElement;          // where the phone page goes
  tour: HTMLElement;           // where the tour's phone screens go
  tryNote?: TryNote;           // the line under "Try it", where the host words it its own way
  statusNote?: StatusNote;     // the status on Fidget's card, where the host words it its own way
  voiceNote?: string;          // the line under "Teach him my voice", where the host words it its own way
  // A host with a microphone of its own (the browser), which he turns on himself and which can be refused: a reading then
  // ends. The tour's step for his voice offers to turn it on, and follows it going on and off.
  mic?: { refused(): boolean; onRefused(fn: () => void): void; on(): boolean; turnOn(): void; onChange(fn: () => void): void };
  caption?: (c: Caption) => void;   // what a script plays now, where the host can show it; nowhere on the glasses' own phone page
  noTour?: boolean;            // this visit starts with the splash only, and fidget.tour is left as it is: a line from the address waits (the browser)
}

/** Starts the app, or the gallery when the address asks for it; a failure is logged. */
export function start(app: AppHost): void {
  run(app).catch((e: unknown) => {
    console.error('fidget:failed', e instanceof Error ? e.message : String(e));
  });
}

async function run(app: AppHost): Promise<void> {
  const part = new URLSearchParams(location.search).get('gallery');
  if (part !== null && part !== '') return gallery(part, app);
  let controller: Controller | null = null;
  const actions = {
    say: (text: string, who?: 'self' | 'other', played?: boolean) => controller?.say(text, who, played),
    setKey: (key: string | null) => changeInbox(key, false),
    setListen: (mode: 'always' | 'hold') => void controller?.setListen(mode),
    setVoices: (mode: 'all' | 'mine') => void controller?.setVoices(mode),
    donePledge: (id: string) => controller?.donePledge(id),
    setRecord: (off: boolean) => controller?.setRecord(off),
    setPicked: (picked: string[] | 'all') => controller?.setPicked(picked),
    clearTrail: () => controller?.clearTrail(),
    again: () => tour?.again(),
  };
  // Another inbox: the notes and voices the page shows are the other inbox's, so they go until the server tells its own.
  // inTour: the tour's last step tries the key, or takes back one that did not work.
  const changeInbox = (key: string | null, inTour: boolean): void => {
    if (controller === null) return;
    memory?.switched();
    void (inTour ? controller.tourKey(key) : controller.setKey(key));
  };
  // The wearer's voice, taught on the phone page once the bridge answers.
  let voice: Voice | null = null;
  const teaching = {
    teach: () => voice?.teach(), stop: () => voice?.stop(), forget: () => voice?.forget(),
    ...(app.voiceNote === undefined ? {} : { note: app.voiceNote }),
  };
  // His notes, from the server, once the bridge answers.
  let memory: Memory | null = null;
  const remembering = {
    forget: (id?: string) => memory?.forget(id), remember: (on: boolean) => memory?.remember(on), name: (name: string) => memory?.setName(name),
    voices: (on: boolean) => memory?.voices(on), unvoice: (id?: string) => memory?.unvoice(id), whois: (id: string, name: string) => memory?.whois(id, name),
  };
  const phone = mountPhone(app.phone, actions, art, undefined, undefined, app.tryNote, app.statusNote, teaching, remembering);

  // The phone's copy of the lens is fed every write the glasses are sent, in the order it is sent. The glasses refuse the
  // microphone until the lens has its first page, so the ears hear of the server being ready only once one has landed.
  const live = createMirror(pretextMeasure);
  const glass = mirroring(await app.bridge(), live);
  let lensUp = false;
  let hearing: Hearing | null = null;
  let reading = false;   // he reads for his voice: the microphone is on for it, held or not
  const hear = (): void => { if (hearing !== null) ears.want({ ...hearing, ready: hearing.ready && lensUp, reading }); };
  const bridge: Bridge = {
    ...glass,
    async page(page) {
      await glass.page(page);
      if (lensUp) return;
      lensUp = true;
      hear();
    },
  };

  const names = scriptNames();
  const scripted = names.length > 0;
  // The tab the phone page opens on: the one ?tab= names, or the one where what a script plays lands.
  const asked = new URLSearchParams(location.search).get('tab');
  const opens = isPhoneTab(asked) ? asked : names.map((name) => (Object.hasOwn(SCRIPT_TABS, name) ? SCRIPT_TABS[name] : undefined)).find((t) => t !== undefined);
  if (opens !== undefined) phone.tab(opens);
  // A script whose scene needs one more new message on the sample inbox asks for it in the hello.
  const arrive = names.map((name) => (Object.hasOwn(ARRIVALS, name) ? ARRIVALS[name] : undefined)).find((a) => a !== undefined);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const clock = createClock();
  const yard = createYard(art);
  const { renderer, writer } = lensFor(bridge, clock, () => stage, { yard, boxes: sayBoxes(pretextMeasure) });
  const meter = createMeter((frame) => renderer.meter(frame));
  let tour: Tour | null = null;
  let voices: 'all' | 'mine' = 'all';
  const darkMenu = () => screenFor({ k: 'dark' }, { now: new Date(clock.now()), zone, ...(controller?.at() ?? { listen: 'always', record: false }) }).menu;
  // The tour's phone screens over the page, their black card holding the lens: its live copy, or a screen's sample card.
  const lensCard = createLensCard({ live, sample: createMirror(pretextMeasure), art, measure: pretextMeasure, now: clock.now, zone, menu: darkMenu });
  const tourPhone = mountTourPhone(app.tour, lensCard.el, {
    act: () => tour?.act(),
    second: () => tour?.second(),
    end: () => tour?.end(),
    setListen: (mode) => tour?.setListen(mode),
    setVoices: (mode) => tour?.setVoices(mode),
    key: (key) => tour?.key(key),
    typing: () => tour?.typing(),
  });

  const stage = createStage({
    show(screen) {
      void renderer.show(screen);
      const f = screen.fidget;
      if (f === null) phone.fidget('idle', 0);
      else phone.fidget(f.pose, f.frame);
    },
    clock,
    screen: (card) => screenFor(card, { now: new Date(clock.now()), zone, ...ctl.at() }),
    motion: motionFor,
    frames: art.frames,
    visible: (full) => wordsShown(pretextMeasure, full),
    caughtUp: renderer.caughtUp,
    settle: () => ctl.shown(),
  });

  // The session opens only after start(), so the controller writes through this until then.
  let session: Session | null = null;
  let ready = false;

  const ears = createEars({
    mic: bridge.mic,
    out(pcm, who) {
      session?.audio(pcm, who);
      // The meter shows the wearer's voice: another voice counts as quiet.
      meter.audio(who === 'self' ? pcm : new Uint8Array(pcm.length));
    },
    clock,
    onMic: (ok) => ctl.micOk(ok),
  });

  let logged = '';
  const ctl = createController({
    set(card) {
      stage.set(card);
      const line = cardLine(card);
      if (line !== logged) {
        logged = line;
        console.log(line);
      }
      tour?.seen(card);
    },
    settled: stage.settled,
    redraw() {
      renderer.reset();
      stage.redraw();
    },
    restyle: () => stage.redraw(),
    hold(on) {
      stage.hold(on);
      renderer.hold(on);
      meter.hold(on);
    },
    session: {
      send: (msg) => session?.send(msg) ?? false,
      reconnect: () => session?.reconnect(),
    },
    hear(h) {
      hearing = h;
      hear();
    },
    store: { get: bridge.get, set: bridge.set },
    clock,
    today: () => dayIn(zone, clock.now()),
    zone,
    exit: () => void bridge.exit(),
    phone(state) {
      voices = state.voices;
      phone.update(state);
    },
    scripted,
    stays: (card) => tour?.stays(card) ?? false,
    free: () => tour === null || tour.step() === 'off',
    fits: (text) => wordsShown(pretextMeasure, text) === text.length,
    ...(arrive === undefined ? {} : { arrive }),
    onLens(card) {
      const { chat } = screenFor(card, { now: new Date(clock.now()), zone, ...ctl.at() });
      return chat === undefined ? [] : chatOnLens(chat, pretextMeasure);
    },
  });
  controller = ctl;

  const touring = createTour({
    clock,
    store: { get: bridge.get, set: bridge.set },
    keeps: !scripted,
    look: (look) => renderer.tour(look),
    async splash() {
      // His frames for the tour are made while the splash plays, so none is made on the lane.
      void yard.prewarm(Object.values(TOUR_FRAMES).flat());
      // A write the glasses refuse ends the splash early: the renderer's first page then brings the lens back.
      await playSplash(writer, clock, darkMenu()).catch(() => undefined);
      renderer.reset();
    },
    put: ctl.put,
    card: ctl.card,
    settled: stage.settled,
    input: (i) => ctl.input(i, 'tour'),
    say: (text, who) => ctl.say(text, who),
    pass: (e) => ctl.event(e),
    drop: () => void session?.send({ t: 'drop' }),
    keep: ctl.keep,
    online: ctl.online,
    touring: ctl.tour,
    reschedule: ctl.reschedule,
    listen: () => ctl.at().listen,
    voices: () => voices,
    setListen: (mode) => void ctl.setListen(mode),
    setVoices: (mode) => void ctl.setVoices(mode),
    phone: (view) => (view === null ? tourPhone.hide() : tourPhone.show(view)),
    lensCard: (what) => lensCard.show(what, ctl.at().listen),
    reached: (where) => console.log(`fidget:tour ${where}`),
    // G4b: twice at most, and only while no voice is kept and the microphone was not refused.
    read: () => app.mic?.refused() !== true && taught.clip() === null && taught.teach({ tries: 2, tour: true }),
    unread: () => taught.stop(),
    // The page's own microphone, and whether a voice is taught: until one is, the page takes every voice as his.
    ...(app.mic === undefined ? {} : { page: { micOn: app.mic.on, turnOn: app.mic.turnOn, taught: () => taught.clip() !== null } }),
    // G13: his own messages, with a key pasted on the phone. A script plays on the sample inbox whatever key is kept: no such step.
    ...(scripted ? {} : { key: { kept: ctl.keyed, use: (key: string) => changeInbox(key, true), back: () => changeInbox(null, true) } }),
  });
  tour = touring;
  app.mic?.onChange(() => touring.mic());

  // A stalled page's timers catch up on anything that arrives from the glasses, after it while the two seconds before a send
  // are up (see stall.ts). The tour takes what it uses first; while a script plays, gestures come from the script alone.
  const foreground = createFront(clock.now);
  bridge.onInput((raw) => {
    const windowOpen = () => { const c = ctl.card(); return c.k === 'draft' && c.state === 'window'; };
    catchUp(clock, windowOpen, () => {
      for (const input of foreground(raw)) {
        if (scripted && SCRIPTED.has(input.t)) continue;
        if (!touring.input(input) && !taught.input(input)) ctl.input(input);
      }
    });
  });
  const taught = createVoice({
    store: { get: bridge.get, set: bridge.set },
    clock,
    keeps: !scripted,
    show: (view) => phone.voice(view),
    told: (pcm) => session?.send(pcm === null ? { t: 'clip' } : { t: 'clip', pcm }) ?? false,
    send: (msg) => session?.send(msg) ?? false,
    out: (pcm) => session?.audio(pcm, 'self'),
    // The reading's card through the controller, as the tour's are; given back, the lens goes dark if the card still stands.
    lens(card) {
      if (card !== null) ctl.put(card);
      else if (ctl.card().k === 'reading') ctl.put({ k: 'dark' });
    },
    mic(on) {
      reading = on;
      hear();
    },
  });
  voice = taught;
  app.mic?.onRefused(() => taught.stop());   // a refused microphone ends a reading: in the tour, the step skips itself
  let remembered: MemoryView | null = null;   // what the phone page was last told of his notes and the voices he knows
  const notes = createMemory({
    store: { get: bridge.get, set: bridge.set },
    keeps: !scripted,
    fresh: names.includes('remembers') || names.includes('knows') || names.includes('table'),
    ...(names.includes('knows') || names.includes('table') ? { blank: true as const } : {}),
    send: (msg) => session?.send(msg) ?? false,
    show: (view) => {
      remembered = view;
      phone.memory(view);
    },
    ...(bridge.user ? { account: () => bridge.user!() } : {}),
  });
  memory = notes;

  bridge.onAudio((pcm, role) => {
    clock.poke();
    if (taught.frame(pcm)) return;          // while he reads for his voice, nothing else hears it
    if (!scripted) ears.frame(pcm, role);   // in script mode the ears hear the script's sentences instead
  });

  await ctl.start();
  await taught.start();
  await notes.start();

  session = openSession({
    url: app.url,
    // Every hello names the wearer, so the server keeps his notes; the tour's own session (it asks for no suggestions) never does.
    hello: () => {
      const h = ctl.hello();
      return h.suggest === false ? h : { ...h, ...notes.hello() };
    },
    socket: (url) => new WebSocket(url),
    clock,
    onEvent(e) {
      clock.poke();
      if (e.t === 'ready') ready = true;
      if (taught.event(e)) return;   // how far his reading has come is the reading's alone
      if (e.t === 'teach') {
        // Asked out loud to learn the wearer's voice: the reading begins, as from the phone page, its card in the place of his own.
        // With none to be had (one is under way, or a script plays) his card just goes.
        if (!taught.teach()) ctl.put({ k: 'dark' });
        return;
      }
      notes.event(e);
      if (!touring.event(e)) ctl.event(e);
    },
    onLink(up) {
      if (!up) ready = false;
      ctl.link(up);
    },
    clip: taught.clip,
    reading: taught.reading,
    forget: taught.forgetOwed,
  });

  // The splash on every start, then the tour as fidget.tour says; a script plays the tour from its first screen when it
  // is a tour's, and only the splash otherwise. With no tour the lens is then the app's, dark.
  // A visit the host starts with no tour gets the splash only too; fidget.tour is not written, so the next one is offered it.
  const how = !scripted ? (app.noTour === true ? 'none' : 'stored') : names.some((name) => name.startsWith('tour')) ? 'fresh' : 'none';
  void touring.start(how).then(() => {
    if (touring.step() === 'off') stage.redraw();
  });

  if (!scripted) return;
  const host: ScriptsHost = {
    say: ctl.say,
    input(i) {
      if (!touring.input(i)) ctl.input(i, 'script');
    },
    tour: () => ({ lens: touring.step(), phone: touring.phoneStep() }),
    press: (button) => (button === 'act' ? touring.act() : button === 'second' ? touring.second() : touring.end()),
    card: ctl.card,
    settled: stage.settled,
    async speak(id, who = 'self') {
      const res = await fetch(`/fixtures/${encodeURIComponent(id)}.wav`);
      if (!res.ok) throw new Error(`fidget:script no fixture ${id}`);
      // While he reads for his voice the recording is the reading's, as the microphone's frames are.
      await speak(pcmOf(new Uint8Array(await res.arrayBuffer())), (frame) => { if (!taught.frame(frame)) ears.frame(frame, who === 'untagged' ? 'unknown' : who); }, clock);
    },
    async teach(id) {
      const res = await fetch(`/fixtures/${encodeURIComponent(id)}.wav`);
      if (!res.ok) throw new Error(`fidget:script no fixture ${id}`);
      // The recording goes to the session as his clip, as a clip he read would; the app keeps none of it.
      const pcm = pcmOf(new Uint8Array(await res.arrayBuffer()));
      if (!session?.send({ t: 'clip', pcm: clipOf(pcm) })) throw new Error('fidget:script no session to teach');
    },
    // A scene of days moves the clock on, and the server's with it, so what is heard is kept at the day and time it is played at.
    travel: (ms) => {
      clock.shift(ms);
      session?.send({ t: 'clock', ms });
    },
    ...(app.caption ? { caption: app.caption } : {}),
    voices: () => remembered?.voices?.known.map((k) => k.name) ?? [],
    notes: () => remembered?.notes?.length ?? 0,
    held: () => remembered?.voices?.heard.length ?? 0,
    pick: ctl.setPicked,
    later: (ms) => clock.shift(ms),   // a scene of promises moves the clock on to when they are due
    ready: () => ready,
    record: () => ctl.at().record,
    setRecord: ctl.setRecord,
    fresh: () => touring.start('fresh'),
    read: () => taught.teach(),
  };
  await playScripts(names, host, clock, (line) => console.log(line), undefined, zone);
}
