// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHROME, CORNER, FOR_ME, HOLD_LINE, P4_CHOICES, P4_QUIET, PHONE, type TourScreen } from '../src/tour-copy';
import { copyFor, mountTourPhone, type TourPhoneActions, type TourView } from '../src/tour-phone';

type PhoneScreen = Exclude<TourScreen, 'watch'>;
const SCREENS = Object.keys(PHONE) as PhoneScreen[];
const ALL: TourScreen[] = [...SCREENS, 'watch'];
const PAGE = '<main class="fp"><section class="fp-card"><h1>Fidget</h1><p>Listening</p></section><button class="fp-button">Say it</button></main>';

function view(screen: TourScreen, more: Partial<TourView> = {}): TourView {
  return { screen, listen: 'always', voices: 'all', says: null, ...more };
}

function setup() {
  document.body.innerHTML = `<div id="app">${PAGE}</div>`;
  const root = document.body;
  const lens = document.createElement('canvas');
  lens.setAttribute('data-lens', '');
  const actions: { [K in keyof TourPhoneActions]: ReturnType<typeof vi.fn> } = {
    act: vi.fn(),
    second: vi.fn(),
    end: vi.fn(),
    setListen: vi.fn(),
    setVoices: vi.fn(),
    key: vi.fn(),
    typing: vi.fn(),
  };
  const tour = mountTourPhone(root, lens, actions as unknown as TourPhoneActions);
  return { root, lens, actions, tour };
}

function q<T extends HTMLElement = HTMLElement>(sel: string): T {
  const el = document.querySelector<T>(sel);
  if (!el) throw new Error(`nothing at ${sel}`);
  return el;
}

function shown(el: Element | null): boolean {
  for (let at = el as HTMLElement | null; at; at = at.parentElement) if (at.hidden) return false;
  return el !== null && el.isConnected;
}

function visibleText(): string[] {
  const tour = q('[data-tour]');
  return [...tour.querySelectorAll<HTMLElement>('h1, p, button, span')]
    .filter((el) => shown(el) && el.children.length === 0 && el.textContent)
    .map((el) => el.textContent ?? '');
}

function buttonNamed(text: string): HTMLButtonElement {
  const found = [...document.querySelectorAll<HTMLButtonElement>('[data-tour] button')].find((b) => shown(b) && b.textContent === text);
  if (!found) throw new Error(`no button ${text}`);
  return found;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-25T10:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the copy', () => {
  it('holds every string of the two tables, exactly', () => {
    expect(PHONE).toEqual({
      P0: { line: 'Fidget', quiet: 'Your messages and the answers you need, on your glasses. You just talk.', action: 'Show me' },
      P1: { line: 'Say it, and I write it. You tap or tell me to send.', action: 'Next' },
      P1b: { line: 'When someone asks what I can answer, I have the reply ready.', quiet: 'One tap sends it. Nothing goes by itself.', action: 'Next' },
      P2: { line: 'Ask me what someone said.', action: 'Next' },
      P3: { line: 'I listen along and whisper what I know.', quiet: 'No name needed. Nothing is sent until you tap or say so.', action: 'Next' },
      P3b: { line: 'Promise something, and I keep it.', quiet: 'No button. I bring it back when it is due.', action: 'Next' },
      P4: { line: 'How should I listen?', quiet: 'I answer what I know, whoever asks. Only your voice can write a message.', action: 'Next' },
      P5: { line: "Put your glasses on. I'll show you the rest there.", action: 'Start on the glasses' },
      G3: { line: 'Tap your temple to wake me.', action: 'Tap for me' },
      G4b: { line: 'Read this out loud, so I know your voice.', quiet: 'It is on your glasses too.', field: 'The north wind and the sun were arguing which of them was stronger, when a traveller came along, wrapped in a warm cloak.', action: 'Skip' },
      G5: { line: 'Say it out loud.', field: "Tell Mia I'm ten minutes late.", action: 'Say it for me' },
      G6: { line: 'Tap your temple to send.', quiet: 'Only your voice writes, and only you can send.', action: 'Tap for me' },
      G8: { line: 'Mia wrote back. Answer her out loud.', action: 'Answer for me', second: 'Swipe for me' },
      G8b: { line: 'Tap, or just tell me to send it.', action: 'Tap for me' },
      G9: { line: 'Ask me about a message.', field: 'What did Sophia say about the venue?', action: 'Ask it for me' },
      G10: { line: 'Tap your temple to see her message.', action: 'Tap for me' },
      G12: { line: 'Ask anything out loud. No name needed.', field: 'How far away is the moon?', action: 'Ask it for me' },
      G12w: { line: 'I whisper what I know, whoever asks.', quiet: 'Tap to keep it. Swipe, and I stay quiet for five minutes.' },
      G13: { line: 'Now try it with your real messages.', action: 'Use my messages', second: 'Skip' },
      G14: { line: "That's the tour. I'm on your glasses now.", quiet: 'See it again any time in Settings.', action: 'Done' },
    });
    expect(P4_QUIET).toEqual({
      all: 'I answer what I know, whoever asks. Only your voice can write a message.',
      mine: 'I listen to you only. What the glasses hear as another voice never leaves the phone.',
      hold: 'Hold your temple and say anything.',
    });
    expect(P4_CHOICES).toEqual({ always: 'Always listen', hold: 'Hold to talk only', all: 'The whole conversation', mine: 'Only my voice' });
    expect(HOLD_LINE).toEqual({
      G5: 'Hold your temple and say it.',
      G8: 'Mia wrote back. Hold your temple and answer her.',
      G12: 'Hold your temple and ask anything.',
      G12w: 'Hold, ask, and I answer. Any time.',
    });
    expect(FOR_ME).toEqual({
      G5: "Tell Mia I'm ten minutes late.",
      G8: 'On my way, see you in ten!',
      G9: 'What did Sophia say about the venue?',
      G12: 'How far away is the moon?',
    });
    expect(CHROME).toEqual({ skip: 'Skip', end: 'End tour', glasses: 'On your glasses' });
    // the lens's two boxes on sending, G6's and G8b's: a tap or the wearer's own "send it"
    expect(CORNER.promise).toEqual(['Only your voice writes,', 'and only you can send.']);
    expect(CORNER.same).toEqual(['Tap again, or just', 'tell me to send it.']);
  });

  it('follows the listening choice where the design says so', () => {
    expect(copyFor(view('P4')).quiet).toBe(P4_QUIET.all);
    expect(copyFor(view('P4', { voices: 'mine' })).quiet).toBe(P4_QUIET.mine);
    expect(copyFor(view('P4', { listen: 'hold', voices: 'mine' })).quiet).toBe(P4_QUIET.hold);
    expect(copyFor(view('G12', { listen: 'hold' })).line).toBe('Hold your temple and ask anything.');
    expect(copyFor(view('G12', { listen: 'hold' })).field).toBe('How far away is the moon?');
    expect(copyFor(view('G5', { listen: 'hold' })).line).toBe('Hold your temple and say it.');
    expect(copyFor(view('G5', { listen: 'hold' })).field).toBe("Tell Mia I'm ten minutes late.");
    expect(copyFor(view('G8', { listen: 'hold' })).line).toBe('Mia wrote back. Hold your temple and answer her.');
    expect(copyFor(view('G9', { listen: 'hold' })).line).toBe('Ask me about a message.');
    expect(copyFor(view('watch', { says: ['Hi! I’m Fidget.', 'I do your messages.'] })).line).toBe('Hi! I’m Fidget. I do your messages.');
  });
});

describe('mountTourPhone', () => {
  it('shows nothing until it is told to', () => {
    setup();
    expect(document.querySelector('[data-tour]')).toBeNull();
  });

  it('shows every screen with its strings exactly', () => {
    const { tour } = setup();
    for (const screen of SCREENS) {
      tour.show(view(screen));
      const copy = PHONE[screen];
      expect(q('[data-line]').textContent, screen).toBe(copy.line);
      const quiet = q('[data-quiet]');
      if (copy.quiet) expect([shown(quiet), quiet.textContent], screen).toEqual([true, copy.quiet]);
      else expect(shown(quiet), screen).toBe(false);
      const field = q('[data-field]');
      if (copy.field) expect([shown(field), field.textContent], screen).toEqual([true, `“${copy.field}”`]);
      else expect(shown(field), screen).toBe(false);
      const act = q('[data-act]');
      if (copy.action) expect([shown(act), act.textContent], screen).toEqual([true, copy.action]);
      else expect(shown(act), screen).toBe(false);
      const second = q('[data-second]');
      if (copy.second) expect([shown(second), second.textContent], screen).toEqual([true, copy.second]);
      else expect(shown(second), screen).toBe(false);
      expect(q('[data-end]').textContent, screen).toBe(screen.startsWith('P') ? 'Skip' : 'End tour');
      expect(shown(q('[data-choices]')), screen).toBe(screen === 'P4');
    }
  });

  it('shows the splash: his name large, the quiet line, Skip, and no progress', () => {
    const { tour } = setup();
    tour.show(view('P0'));
    expect(q('[data-line]').textContent).toBe('Fidget');
    expect(q('[data-tour]').getAttribute('data-screen')).toBe('P0');
    expect(shown(q('[data-progress]'))).toBe(false);
    expect(shown(q('[data-glasses]'))).toBe(false);
    expect(visibleText()).toEqual(['Skip', 'Fidget', PHONE.P0.quiet, 'Show me']);
  });

  it('fills the progress up to the current screen on P1 to P5, the reply ready after the message he writes, the promise between the whisper and how he listens', () => {
    const { tour } = setup();
    ['P1', 'P1b', 'P2', 'P3', 'P3b', 'P4', 'P5'].forEach((screen, i) => {
      tour.show(view(screen as TourScreen));
      const bar = q('[data-progress]');
      expect(shown(bar), screen).toBe(true);
      const segs = [...bar.querySelectorAll('[data-seg]')];
      expect(segs.length).toBe(7);
      expect(segs.map((s) => s.hasAttribute('data-on')), screen).toEqual([0, 1, 2, 3, 4, 5, 6].map((n) => n <= i));
      expect(bar.getAttribute('aria-valuenow')).toBe(String(i + 1));
      expect(bar.getAttribute('aria-valuemax')).toBe('7');
      expect(shown(q('[data-glasses]')), screen).toBe(false);
    });
  });

  it('shows On your glasses and End tour, not the progress, during the glasses part', () => {
    const { tour } = setup();
    for (const screen of ALL.filter((s) => !s.startsWith('P'))) {
      tour.show(view(screen, { says: ['Sent. Mia’s quick.', 'Watch.'] }));
      expect(shown(q('[data-glasses]')), screen).toBe(true);
      expect(q('[data-glasses]').textContent).toBe('On your glasses');
      expect(shown(q('[data-progress]')), screen).toBe(false);
      expect(q('[data-end]').textContent).toBe('End tour');
    }
  });

  it('P4 uses the phone page\'s own controls: the mode as two halves filled in ink, whose voices as a checked list', () => {
    const { tour } = setup();
    tour.show(view('P4'));
    const listen = q('[data-listen]');
    expect(listen.classList.contains('fp-choices')).toBe(true);
    expect([...listen.querySelectorAll('button')].map((b) => [b.className, b.textContent])).toEqual([['fp-choice', 'Always listen'], ['fp-choice', 'Hold to talk only']]);
    const voices = q('[data-voices]');
    expect(voices.classList.contains('fp-options')).toBe(true);
    expect([...voices.querySelectorAll('button')].map((b) => [b.className, b.textContent])).toEqual([['fp-option', 'The whole conversation'], ['fp-option', 'Only my voice']]);
  });

  it('once the tour is over, shows G14 with no glasses tag and no End tour: Done is the only way on', () => {
    const { tour, actions } = setup();
    tour.show({ ...view('G14'), done: true });
    expect(shown(q('[data-glasses]'))).toBe(false);
    expect(shown(q('[data-end]'))).toBe(false);
    expect(q('[data-act]').textContent).toBe('Done');
    tour.show(view('G14'));
    expect(shown(q('[data-glasses]'))).toBe(true);
    expect(shown(q('[data-end]'))).toBe(true);
    expect(actions.end).not.toHaveBeenCalled();
  });

  it('G12w in hold to talk promises the answer card, with no whisper and no quiet line', () => {
    expect(copyFor({ ...view('G12w'), listen: 'hold' })).toEqual({ line: 'Hold, ask, and I answer. Any time.' });
    expect(copyFor(view('G12w')).quiet).toBe('Tap to keep it. Swipe, and I stay quiet for five minutes.');
  });

  it('calls each button its action once', () => {
    const { tour, actions } = setup();
    tour.show(view('G8'));
    buttonNamed('Answer for me').click();
    expect(actions.act).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    buttonNamed('Swipe for me').click();
    expect(actions.second).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    buttonNamed('End tour').click();
    expect(actions.end).toHaveBeenCalledTimes(1);
    tour.show(view('P1'));
    vi.advanceTimersByTime(500);
    buttonNamed('Skip').click();
    expect(actions.end).toHaveBeenCalledTimes(2);
    expect(actions.act).toHaveBeenCalledTimes(1);
    expect(actions.second).toHaveBeenCalledTimes(1);
    expect(actions.setListen).not.toHaveBeenCalled();
    expect(actions.setVoices).not.toHaveBeenCalled();
  });

  it('takes no second press within 400 ms, even when the screen changed under it', () => {
    const { tour, actions } = setup();
    tour.show(view('P1'));
    const act = q<HTMLButtonElement>('[data-act]');
    act.click();
    tour.show(view('P2'));
    vi.advanceTimersByTime(200);
    act.click();
    buttonNamed('Skip').click();
    expect(actions.act).toHaveBeenCalledTimes(1);
    expect(actions.end).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    act.click();
    expect(actions.act).toHaveBeenCalledTimes(2);
  });

  it('shows the press at once', () => {
    const { tour } = setup();
    tour.show(view('P1'));
    const act = q('[data-act]');
    act.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(act.hasAttribute('data-pressed')).toBe(true);
    act.dispatchEvent(new Event('pointerup', { bubbles: true }));
    expect(act.hasAttribute('data-pressed')).toBe(false);
  });

  it('P4: the choices call setListen and setVoices, and the quiet line follows them', () => {
    const { tour, actions } = setup();
    tour.show(view('P4'));
    expect(buttonNamed('Always listen').getAttribute('aria-checked')).toBe('true');
    expect(buttonNamed('The whole conversation').getAttribute('aria-checked')).toBe('true');
    expect(q('[data-quiet]').textContent).toBe(P4_QUIET.all);

    buttonNamed('Only my voice').click();
    expect(actions.setVoices).toHaveBeenCalledTimes(1);
    expect(actions.setVoices).toHaveBeenCalledWith('mine');
    expect(buttonNamed('Only my voice').getAttribute('aria-checked')).toBe('true');
    expect(buttonNamed('The whole conversation').getAttribute('aria-checked')).toBe('false');
    expect(q('[data-quiet]').textContent).toBe(P4_QUIET.mine);

    buttonNamed('Only my voice').click();
    expect(actions.setVoices).toHaveBeenCalledTimes(1);

    buttonNamed('Hold to talk only').click();
    expect(actions.setListen).toHaveBeenCalledTimes(1);
    expect(actions.setListen).toHaveBeenCalledWith('hold');
    expect(q('[data-quiet]').textContent).toBe(P4_QUIET.hold);
    expect(shown(q('[data-voices]'))).toBe(false);

    buttonNamed('Always listen').click();
    expect(actions.setListen).toHaveBeenLastCalledWith('always');
    expect(shown(q('[data-voices]'))).toBe(true);
    expect(q('[data-quiet]').textContent).toBe(P4_QUIET.mine);
    expect(actions.act).not.toHaveBeenCalled();
  });

  it('P4: the view has the last word on the choices', () => {
    const { tour } = setup();
    tour.show(view('P4', { listen: 'hold', voices: 'mine' }));
    expect(buttonNamed('Hold to talk only').getAttribute('aria-checked')).toBe('true');
    expect(shown(q('[data-voices]'))).toBe(false);
    expect(q('[data-quiet]').textContent).toBe(P4_QUIET.hold);
    expect(visibleText()).not.toContain('Only my voice');
    tour.show(view('P4', { listen: 'always', voices: 'mine' }));
    expect(shown(q('[data-voices]'))).toBe(true);
    expect(buttonNamed('Only my voice').getAttribute('aria-checked')).toBe('true');
    expect(q('[data-quiet]').textContent).toBe(P4_QUIET.mine);
  });

  it('G12 in hold to talk asks them to hold their temple', () => {
    const { tour } = setup();
    tour.show(view('G12', { listen: 'hold' }));
    expect(q('[data-line]').textContent).toBe('Hold your temple and ask anything.');
    expect(q('[data-field]').textContent).toBe('“How far away is the moon?”');
  });

  it('a watch screen shows the lens and what Fidget says, with no button', () => {
    const { tour, lens } = setup();
    tour.show(view('watch', { says: ['Hi! I’m Fidget.', 'I do your messages.'] }));
    expect(q('[data-line]').textContent).toBe('Hi! I’m Fidget. I do your messages.');
    expect(shown(q('[data-act]'))).toBe(false);
    expect(shown(q('[data-second]'))).toBe(false);
    expect(shown(q('[data-quiet]'))).toBe(false);
    expect(shown(q('[data-field]'))).toBe(false);
    expect(shown(lens)).toBe(true);
    expect([...document.querySelectorAll('[data-tour] button')].filter(shown).map((b) => b.textContent)).toEqual(['End tour']);
    tour.show(view('watch', { says: null }));
    expect(shown(q('[data-line]'))).toBe(false);
  });

  it('gives the lens its place in the black card, the same element on every screen', () => {
    const { tour, lens } = setup();
    for (const screen of ALL) {
      tour.show(view(screen));
      expect(lens.parentElement, screen).toBe(q('[data-lens-slot]'));
      expect(q('[data-lens-slot]').parentElement?.hasAttribute('data-card')).toBe(true);
    }
  });

  it('moves the focus to the line when the screen changes, for a screen reader', () => {
    const { tour } = setup();
    tour.show(view('P1'));
    expect(document.activeElement).toBe(q('[data-line]'));
    q<HTMLButtonElement>('[data-act]').focus();
    tour.show(view('P1'));
    expect(document.activeElement).toBe(q('[data-act]'));
    tour.show(view('P2'));
    expect(document.activeElement).toBe(q('[data-line]'));
  });

  it('is a modal dialogue over the whole page, and hide leaves the page under it as it was', () => {
    const { tour, root, lens } = setup();
    const before = root.innerHTML;
    const app = q('#app');
    const pageButton = q<HTMLButtonElement>('.fp-button');
    pageButton.focus();
    tour.show(view('P1'));
    const overlay = q('[data-tour]');
    expect(overlay.getAttribute('role')).toBe('dialog');
    expect(overlay.getAttribute('aria-modal')).toBe('true');
    expect(app.innerHTML).toBe(PAGE);
    tour.show(view('G5'));
    tour.hide();
    expect(document.querySelector('[data-tour]')).toBeNull();
    expect(root.innerHTML).toBe(before);
    expect(document.body.getAttribute('style')).toBeNull();
    expect(document.documentElement.getAttribute('style')).toBeNull();
    expect(document.activeElement).toBe(pageButton);
    expect(lens.isConnected).toBe(false);
    tour.hide();
    expect(root.innerHTML).toBe(before);
    tour.show(view('P2'));
    expect(q('[data-line]').textContent).toBe(PHONE.P2.line);
  });

  it('a button pressed while hidden does nothing', () => {
    const { tour, actions } = setup();
    tour.show(view('P1'));
    const act = q<HTMLButtonElement>('[data-act]');
    tour.hide();
    act.click();
    expect(actions.act).not.toHaveBeenCalled();
  });

  it('never names Claude, never says AI, and has no em dash, on any screen in any state', () => {
    const { tour } = setup();
    const views: TourView[] = [];
    for (const screen of ALL)
      for (const listen of ['always', 'hold'] as const)
        for (const voices of ['all', 'mine'] as const) views.push(view(screen, { listen, voices, says: screen === 'watch' ? ['Hi!', 'I do your messages.'] : null }));
    const seen = new Set<string>();
    for (const v of views) {
      tour.show(v);
      const overlay = q('[data-tour]');
      const text = [overlay.textContent ?? '', ...[...overlay.querySelectorAll('[aria-label]')].map((el) => el.getAttribute('aria-label') ?? '')].join(' ');
      seen.add(text);
      expect(text).not.toMatch(/claude|anthropic|\bA\.?I\b|\u2014/i);
    }
    const copy = JSON.stringify([PHONE, P4_QUIET, P4_CHOICES, HOLD_LINE, FOR_ME, CHROME]);
    expect(copy).not.toMatch(/claude|anthropic|\bA\.?I\b|\u2014/i);
    expect(seen.size).toBeGreaterThan(SCREENS.length);
  });
});

describe('G13: the key for his own messages', () => {
  const KEY = 'ck_live_0123456789abcdef';
  const key = (state: 'idle' | 'checking' | 'in' = 'idle', problem: 'none' | 'refused' | 'plan' | 'down' = 'none') => view('G13', { key: { state, problem } });
  const field = () => q<HTMLInputElement>('[data-tour] [data-key]');
  const alert = () => document.querySelector<HTMLElement>('[data-tour] [data-alert]');

  it('says what it is for, how a key is made in three steps with the page as a link, and has the field, the yellow button and Skip', () => {
    const { tour } = setup();
    tour.show(key());
    expect(q('[data-line]').textContent).toBe('Now try it with your real messages.');
    expect(shown(q('[data-quiet]'))).toBe(false);   // the three steps say the rest
    const steps = [...document.querySelectorAll<HTMLElement>('[data-tour] [data-steps] li')];
    expect(steps.map((li) => li.textContent)).toEqual(['Open web.chesly.app/api/keys', 'Make a key. It needs a Chesly API plan.', 'Paste it here.']);
    const link = q<HTMLAnchorElement>('[data-tour] [data-steps] a');
    expect([link.textContent, link.getAttribute('href'), link.target, link.rel]).toEqual(['web.chesly.app/api/keys', 'https://web.chesly.app/api/keys', '_blank', 'noopener']);
    expect([field().type, field().placeholder, shown(field())]).toEqual(['password', 'Paste a Chesly API key', true]);
    expect(shown(buttonNamed('Use my messages'))).toBe(true);
    expect(shown(buttonNamed('Skip'))).toBe(true);
    expect(shown(alert())).toBe(false);
    expect(q('[data-end]').textContent).toBe(CHROME.end);
  });

  it('shows none of it on any other screen', () => {
    const { tour } = setup();
    for (const screen of ALL.filter((s) => s !== 'G13')) {
      tour.show(view(screen, screen === 'watch' ? { says: ['a', 'b'] } : {}));
      expect([screen, shown(document.querySelector('[data-tour] [data-steps]')), shown(field()), shown(alert())]).toEqual([screen, false, false, false]);
    }
  });

  it('what does not look like a key is said so and tried nowhere; typing takes the line away and tells the tour he is at the field', () => {
    const { tour, actions } = setup();
    tour.show(key());
    field().value = 'not a key';
    buttonNamed('Use my messages').click();
    expect(actions.key).not.toHaveBeenCalled();
    expect(alert()?.textContent).toBe("That doesn't look like a Chesly key.");
    expect(shown(alert())).toBe(true);
    expect(field().value).toBe('not a key');
    field().value = 'ck_';
    field().dispatchEvent(new Event('input'));
    expect(shown(alert())).toBe(false);
    expect(actions.typing).toHaveBeenCalledTimes(1);
  });

  it('a key that looks like one goes to the tour, by the button or by Enter, and leaves the field at once', () => {
    const { tour, actions } = setup();
    tour.show(key());
    field().value = `  ${KEY}  `;
    buttonNamed('Use my messages').click();
    expect(actions.key).toHaveBeenCalledWith(KEY);
    expect(actions.act).not.toHaveBeenCalled();
    expect(field().value).toBe('');
    vi.advanceTimersByTime(500);
    field().value = KEY;
    field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(actions.key).toHaveBeenCalledTimes(2);
  });

  it('while a key is tried the button says so and takes no press, the field is locked, and Skip is away', () => {
    const { tour, actions } = setup();
    tour.show(key('checking'));
    const act = q<HTMLButtonElement>('[data-act]');
    expect([act.textContent, act.disabled, field().disabled]).toEqual(['Checking…', true, true]);
    expect(shown(q('[data-second]'))).toBe(false);
    act.click();
    expect(actions.key).not.toHaveBeenCalled();
    // and on any other screen the button works again
    vi.advanceTimersByTime(500);
    tour.show(view('G14'));
    expect(q<HTMLButtonElement>('[data-act]').disabled).toBe(false);
  });

  for (const [problem, words] of [['refused', 'That key was refused.'], ['plan', 'That account has no API plan yet.'], ['down', "Chesly isn't answering. Try again in a moment."]] as const) {
    it(`says why a key did not work (${problem}), under the field, with the field and both buttons back`, () => {
      const { tour } = setup();
      tour.show(key('checking'));
      tour.show(key('idle', problem));
      expect(alert()?.textContent).toBe(words);
      expect(alert()?.getAttribute('role')).toBe('alert');
      expect([field().disabled, q<HTMLButtonElement>('[data-act]').disabled]).toEqual([false, false]);
      expect(shown(buttonNamed('Use my messages'))).toBe(true);
      expect(shown(buttonNamed('Skip'))).toBe(true);
    });
  }

  it('once a key works, his line is the whole screen until the bye: no steps, no field and no button', () => {
    const { tour } = setup();
    tour.show(key('in'));
    expect(q('[data-line]').textContent).toBe('Got it. These are your messages now.');
    expect(copyFor(key('in'))).toEqual({ line: 'Got it. These are your messages now.' });
    for (const sel of ['[data-steps]', '[data-key]', '[data-alert]', '[data-act]', '[data-second]', '[data-quiet]']) expect([sel, shown(document.querySelector(`[data-tour] ${sel}`))]).toEqual([sel, false]);
  });

  it('never keeps a key in the page: leaving the screen empties the field', () => {
    const { tour } = setup();
    tour.show(key());
    field().value = KEY;
    tour.show(view('G14'));
    expect(field().value).toBe('');
  });

  it('Skip is the text button: it calls the tour\'s second action', () => {
    const { tour, actions } = setup();
    tour.show(key());
    buttonNamed('Skip').click();
    expect(actions.second).toHaveBeenCalledTimes(1);
  });
});

