// The app in a plain browser: the same app as on the glasses, on a stand-in for Even's bridge that draws the lens on the
// page. ?script= and ?gallery= work as in the simulator; ?say= puts a line in the Try it field, ready to send.

import '../phone.css';
import './web.css';
import { start } from '../app';
import { createMirror } from '../mirror';
import { pretextMeasure } from '../renderer';
import { browserStorage, webBridge } from './bridge';
import { wireInput } from './input';
import { browserCapture, createMic } from './mic';
import { COPY, TRY_NOTE, asksAnswer, micStatus, mountDemo, mountGallery } from './page';
import { sessionUrl } from './url';

const root = document.getElementById('app') ?? document.body;
const params = new URLSearchParams(location.search);
const url = sessionUrl(location, import.meta.env.VITE_FIDGET_URL);
const lens = createMirror(pretextMeasure);
// The lens's last line, as it is written: the demo page follows it, to say how a new message is answered here.
let hinted: (hint: string) => void = () => undefined;
const bridge = webBridge({ mirror: lens, storage: browserStorage(), wrote: (name, text) => { if (name === 'hint') hinted(text); } });
const gallery = params.get('gallery');
// A line from the address: it waits in the Try it field, never sent by itself, and the visit starts without the tour.
const say = params.get('say')?.trim().slice(0, 200) ?? '';

if (gallery !== null && gallery !== '') {
  mountGallery(root).append(lens.el);
  start({ bridge: async () => bridge, url, phone: root, tour: root });
} else {
  const page = mountDemo(root);
  page.lensSlot.append(lens.el);
  wireInput(page, document, (input) => bridge.input(input), { hears: page.hears, unheard: page.holdFirst });
  // A new message on the lens asks for an answer by voice: with the microphone off the page says a typed line answers it,
  // except under the tour's screens, which say what to do, and while a script plays.
  hinted = (hint) => page.answering(asksAnswer(hint) && !params.has('script') && page.tour.querySelector('.tp') === null);
  const status = micStatus();
  // A browser that refuses its microphone, or has none to give, ends a reading for his voice: the tour's step skips itself.
  // The tour's step for his voice turns the microphone on from its own button, and is told each time it goes on or off.
  let refused = false;
  const onRefused: (() => void)[] = [];
  const onMic: (() => void)[] = [];
  const mic = createMic({
    open: () => browserCapture(),
    feed: (frame) => bridge.audio(frame),
    onState: (state) => {
      page.mic(state);
      status.mic(state);
      for (const fn of onMic) fn();
      if (state !== 'refused' && state !== 'unsupported') return;
      refused = true;
      for (const fn of onRefused) fn();
    },
  });
  page.talk.addEventListener('click', () => void mic.toggle());
  addEventListener('pagehide', () => mic.stop());
  start({
    ...(say === '' ? {} : { noTour: true }),
    bridge: async () => bridge, url, phone: page.phone, tour: page.tour, tryNote: TRY_NOTE, statusNote: status.note, voiceNote: COPY.voiceNote,
    caption: (c) => page.caption(c),
    mic: {
      refused: () => refused, onRefused: (fn) => void onRefused.push(fn),
      on: () => mic.state() === 'on',
      turnOn: () => { if (mic.state() !== 'on' && mic.state() !== 'starting') void mic.toggle(); },
      onChange: (fn) => void onMic.push(fn),
    },
  });
  // The phone page is up once start() returns: the line waits in its field with the focus on Say it, and the page says so
  // until the line is said or the field changes.
  const tryIt = page.phone.querySelector<HTMLElement>('[data-section="try"]');
  const field = tryIt?.querySelector<HTMLInputElement>('.fp-field') ?? null;
  if (say !== '' && tryIt !== null && field !== null && !params.has('script')) {
    field.value = say;
    tryIt.querySelector<HTMLButtonElement>('.fp-row .fp-button')?.focus();
    page.ready(true);
    const over = (): void => page.ready(false);
    tryIt.addEventListener('click', (e) => { if (e.target instanceof Element && e.target.closest('button') !== null) over(); });
    tryIt.addEventListener('input', over);
    tryIt.addEventListener('keydown', (e) => { if (e.key === 'Enter') over(); });
  } else if (say !== '' && field !== null) {
    field.value = say;
  }
}
