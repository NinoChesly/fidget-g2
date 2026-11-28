// @vitest-environment happy-dom
// "Your voice" on the phone page: teach it, read while he listens, he knows it, forget it; what he keeps says so only while he does.
import { describe, expect, it, vi } from 'vitest';
import { mountPhone } from '../src/phone';
import type { Art } from '../src/types';
import type { VoiceView } from '../src/voice';
import { keepsOpen, opened } from './phone-tabs-rig';

const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const art: Art = { frames: () => 2, pose: png, mark: png, meter: png, blank: png };
const BANNED = /claude|anthropic|elevenlabs|\bA\.?I\b|\u2014|\bthe first\b|model/i;

function mount(withVoice = true, note?: string) {
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById('app') as HTMLElement;
  const actions = { say: vi.fn(), setKey: vi.fn(), setListen: vi.fn(), setVoices: vi.fn(), setRecord: vi.fn(), setPicked: vi.fn(), clearTrail: vi.fn(), again: vi.fn(), donePledge: vi.fn() };
  const block = { teach: vi.fn(), stop: vi.fn(), forget: vi.fn(), ...(note === undefined ? {} : { note }) };
  const page = mountPhone(root, actions, art, 'Europe/Helsinki', () => new Date('2026-11-25T12:00:00+02:00'), {}, {}, withVoice ? block : undefined);
  return { root, page, block };
}

const shown = (el: HTMLElement): boolean => !el.closest('[hidden]');
const texts = (scope: Element) => [...scope.querySelectorAll<HTMLElement>('p, li, button')].filter((el) => shown(el) && el.textContent).map((el) => el.textContent ?? '');
// Your voice opens from its row: the part read is what the row opens to.
const voice = (root: HTMLElement) => (opened(root.querySelector<HTMLElement>('[data-section="voice"]'))?.querySelector('.fp-voice') ?? null) as HTMLElement;
const keeps = (root: HTMLElement) => keepsOpen(root);
const press = (root: HTMLElement, text: string) => [...voice(root).querySelectorAll('button')].find((b) => b.textContent === text && shown(b))!.click();

describe('Your voice', () => {
  it('sits after Listening, in the Listening group of Settings; with nothing taught it offers to teach him', () => {
    const { root, block } = mount();
    const settings = [...root.querySelectorAll('.fp-settings [data-section]')].map((s) => s.getAttribute('data-section'));
    expect(settings).toEqual(['messages', 'people', 'listening', 'voice', 'keeps']);
    expect(voice(root).closest('.fp-group')?.querySelector('.fp-group-name')?.textContent).toBe('Listening');
    expect(texts(voice(root))).toEqual([
      'Teach Fidget your voice. He learns it better each time you speak, and never takes you for someone else. When a line that would write, send, change or drop a message does not sound like you, the draft asks: Was that you?',
      'Teach him my voice',
      'About eight seconds of reading out loud, with your glasses on.',
    ]);
    press(root, 'Teach him my voice');
    expect(block.teach).toHaveBeenCalledTimes(1);
  });

  it('while he learns: the lines to read, how far he is, and Stop', () => {
    const { root, page, block } = mount();
    page.voice({ state: 'learning', heard: 0 });
    expect(texts(voice(root))).toEqual([
      'Read this out loud:',
      'The north wind and the sun were arguing which of them was stronger, when a traveller came along, wrapped in a warm cloak.',
      'Start when you are ready.',
      'Stop',
    ]);
    page.voice({ state: 'learning', heard: 3_400 });
    expect(texts(voice(root))).toContain('Listening… 3 of 8 seconds');
    press(root, 'Stop');
    expect(block.stop).toHaveBeenCalledTimes(1);
  });

  it('kept: he knows it, a tap says yes, a voice like his can pass, and Forget my voice', () => {
    const { root, page, block } = mount();
    page.voice({ state: 'kept', heard: 0 });
    expect(texts(voice(root))).toEqual([
      'He knows your voice.',
      'When a line does not sound like you, the draft asks: Was that you? A tap says yes. A voice like yours can still pass.',
      'A line that sounds like you but was not taken as yours lights nothing. Tap the dark lens within 15 seconds and he asks about it.',
      'Forget my voice',
    ]);
    press(root, 'Forget my voice');
    expect(block.forget).toHaveBeenCalledTimes(1);
  });

  it('kept for as long as Fidget runs, where the phone will not store it, says so', () => {
    const { root, page } = mount();
    page.voice({ state: 'memory', heard: 0 });
    expect(texts(voice(root))).toContain('This phone would not keep it, so he forgets it when Fidget closes.');
  });

  it('too little heard says what to try', () => {
    const { root, page } = mount();
    page.voice({ state: 'quiet', heard: 0 });
    expect(texts(voice(root))).toContain('I heard too little. Is he listening? Try again somewhere quiet.');
    expect(texts(voice(root))).toContain('Teach him my voice');
  });

  it('what he hears and keeps says where the clip is and where a line goes, only while he knows the voice', () => {
    const { root, page } = mount();
    const before = texts(keeps(root));
    page.voice({ state: 'kept', heard: 0 });
    expect(texts(keeps(root))).toEqual([
      ...before,
      "Your voice clip stays on this phone, and Fidget's server holds it in memory only, while you talk. From it he keeps a print of your voice, numbers only, until you forget your voice.",
      'Each line he hears goes once more, with your clip, to the speech service, to check it sounds like you.',
    ]);
    page.voice({ state: 'none', heard: 0 });
    expect(texts(keeps(root))).toEqual(before);
  });

  it('the host may word the note its own way', () => {
    const { root } = mount(true, 'Turn on the microphone, then read out loud.');
    expect(texts(voice(root))).toContain('Turn on the microphone, then read out loud.');
  });

  it('without a host that can teach it, the page has no such part', () => {
    const { root } = mount(false);
    expect(voice(root)).toBeNull();
  });

  it('never names a provider or a model, never says AI, has no em dash', () => {
    const { root, page } = mount();
    const seen = new Set<string>();
    for (const view of [{ state: 'none', heard: 0 }, { state: 'learning', heard: 0 }, { state: 'learning', heard: 5_000 }, { state: 'kept', heard: 0 }, { state: 'memory', heard: 0 }, { state: 'quiet', heard: 0 }] as VoiceView[]) {
      page.voice(view);
      for (const t of [...texts(voice(root)), ...texts(keeps(root))]) seen.add(t);
    }
    for (const t of seen) expect(t.match(BANNED)?.[0] ?? null, t).toBeNull();
  });
});
