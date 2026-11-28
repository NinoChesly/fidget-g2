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
import { COPY, TRY_NOTE, micStatus, mountDemo, mountGallery } from './page';
import { sessionUrl } from './url';

const root = document.getElementById('app') ?? document.body;
const params = new URLSearchParams(location.search);
const url = sessionUrl(location, import.meta.env.VITE_FIDGET_URL);
const lens = createMirror(pretextMeasure);
const bridge = webBridge({ mirror: lens, storage: browserStorage() });
const gallery = params.get('gallery');

if (gallery !== null && gallery !== '') {
  mountGallery(root).append(lens.el);
  start({ bridge: async () => bridge, url, phone: root, tour: root });
} else {
  const page = mountDemo(root);
  page.lensSlot.append(lens.el);
  wireInput(page, document, (input) => bridge.input(input));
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
    bridge: async () => bridge, url, phone: page.phone, tour: page.tour, tryNote: TRY_NOTE, statusNote: status.note, voiceNote: COPY.voiceNote,
    caption: (c) => page.caption(c),
    mic: {
      refused: () => refused, onRefused: (fn) => void onRefused.push(fn),
      on: () => mic.state() === 'on',
      turnOn: () => { if (mic.state() !== 'on' && mic.state() !== 'starting') void mic.toggle(); },
      onChange: (fn) => void onMic.push(fn),
    },
  });
  // The phone page is up once start() returns: a line from the address waits in its field, never sent by itself.
  const say = params.get('say')?.trim() ?? '';
  const field = page.phone.querySelector<HTMLInputElement>('[data-section="try"] .fp-field');
  if (say !== '' && field !== null) field.value = say.slice(0, 200);
}
