import {
  AudioEvent,
  AudioInputSource,
  DeviceStatus,
  ImageRawDataUpdateResult,
  MenuItemClickEvent,
  StartUpPageCreateResult,
  Sys_ItemEvent,
  Text_ItemEvent,
  type AudioSpeakerRole,
  type CreateStartUpPageContainer,
  type ImageRawDataUpdate,
  type TextContainerUpgrade,
} from '@evenrealities/even_hub_sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CALL_TIMEOUT_MS, openBridge } from '../src/bridge';
import type { Input, Page } from '../src/types';
import { fakeSdk, HANG, type FakeSdk } from './fake-sdk';

const page: Page = {
  texts: [
    { id: 1, name: 'title', x: 8, y: 5, w: 330, h: 30, text: 'Maya', level: 4, z: 2 },
    { id: 2, name: 'words', x: 8, y: 44, w: 360, h: 111, text: '', level: 3, z: 3, capture: true },
    { id: 3, name: 'hint', x: 8, y: 258, w: 360, h: 30, text: 'Tap to send', level: 1, z: 4 },
  ],
  pictures: [
    { id: 4, name: 'fidget', x: 376, y: 218, w: 192, h: 64, z: 0 },
    { id: 5, name: 'mark', x: 8, y: 9, w: 20, h: 20, z: 1 },
  ],
  menu: [],
};

function sent(fake: FakeSdk, index: number): CreateStartUpPageContainer {
  return fake.calls[index].args[0] as CreateStartUpPageContainer;
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  warn.mockRestore();
});

describe('drawing', () => {
  it('creates the first page and rebuilds every later one', async () => {
    const fake = fakeSdk();
    const bridge = openBridge(fake);
    await bridge.page(page);
    await bridge.page(page);
    expect(fake.calls.map((c) => c.name)).toEqual(['createStartUpPageContainer', 'rebuildPageContainer']);
    expect(warn).not.toHaveBeenCalled();
  });

  it('sends the same page with a rebuild when the create is refused', async () => {
    const fake = fakeSdk();
    fake.answer('createStartUpPageContainer', StartUpPageCreateResult.invalid);
    const bridge = openBridge(fake);
    await bridge.page(page);
    expect(fake.calls.map((c) => c.name)).toEqual(['createStartUpPageContainer', 'rebuildPageContainer']);
    expect(sent(fake, 1)).toEqual(sent(fake, 0));
    await bridge.page(page);
    expect(fake.calls[2].name).toBe('rebuildPageContainer');
    expect(warn).not.toHaveBeenCalled();
  });

  it('lays every box out as given, with no border and no padding', async () => {
    const fake = fakeSdk();
    await openBridge(fake).page(page);
    const container = sent(fake, 0);
    expect(container.containerTotalNum).toBe(5);
    expect(container.textObject?.[0]).toMatchObject({
      containerID: 1,
      containerName: 'title',
      xPosition: 8,
      yPosition: 5,
      width: 330,
      height: 30,
      borderWidth: 0,
      borderColor: 0,
      borderRadius: 0,
      paddingLength: 0,
      content: 'Maya',
      textColor: 4,
      zOrderIndex: 2,
    });
    expect(container.imageObject?.[0]).toMatchObject({
      containerID: 4,
      containerName: 'fidget',
      xPosition: 376,
      yPosition: 218,
      width: 192,
      height: 64,
      zOrderIndex: 0,
    });
    expect(container.menuObject).toBeUndefined();
  });

  it('sends a card with its border, colour, corners and padding', async () => {
    const fake = fakeSdk();
    const card = { id: 8, name: 'card1', x: 8, y: 44, w: 286, h: 37, text: '  Hey!', level: 4 as const, z: 5, border: { width: 1, color: 15, radius: 6, padding: 4 } };
    await openBridge(fake).page({ ...page, texts: [...page.texts, card] });
    expect(sent(fake, 0).textObject?.[3]).toMatchObject({
      containerID: 8, containerName: 'card1', xPosition: 8, yPosition: 44, width: 286, height: 37,
      borderWidth: 1, borderColor: 15, borderRadius: 6, paddingLength: 4, content: '  Hey!', textColor: 4, zOrderIndex: 5,
    });
  });

  it('sends an empty text as a single space', async () => {
    const fake = fakeSdk();
    const bridge = openBridge(fake);
    await bridge.page(page);
    await bridge.text(2, 'words', '', 3);
    expect(sent(fake, 0).textObject?.[1].content).toBe(' ');
    expect(fake.calls[1].args[0] as TextContainerUpgrade).toMatchObject({ containerID: 2, containerName: 'words', content: ' ', textColor: 3 });
  });

  it('puts the capture flag on the marked box only', async () => {
    const fake = fakeSdk();
    await openBridge(fake).page(page);
    expect(sent(fake, 0).textObject?.map((t) => t.isEventCapture)).toEqual([0, 1, 0]);
  });

  it('puts the capture flag on the first text box when none is marked', async () => {
    const fake = fakeSdk();
    const unmarked: Page = { ...page, texts: page.texts.map(({ capture: _, ...t }) => t) };
    await openBridge(fake).page(unmarked);
    expect(sent(fake, 0).textObject?.map((t) => t.isEventCapture)).toEqual([1, 0, 0]);
  });

  it('adds the menu only when it has items', async () => {
    const fake = fakeSdk();
    await openBridge(fake).page({ ...page, menu: [{ id: 1, name: 'Off the record' }, { id: 2, name: 'Listen again' }] });
    expect(sent(fake, 0).menuObject?.menuItems).toEqual([
      expect.objectContaining({ itemID: 1, itemName: 'Off the record' }),
      expect.objectContaining({ itemID: 2, itemName: 'Listen again' }),
    ]);
  });

  it('passes a picture as plain numbers', async () => {
    const fake = fakeSdk();
    await openBridge(fake).picture(4, 'fidget', new Uint8Array([137, 80, 78, 71]));
    const data = fake.calls[0].args[0] as ImageRawDataUpdate;
    expect(data).toMatchObject({ containerID: 4, containerName: 'fidget' });
    expect(Array.isArray(data.imageData)).toBe(true);
    expect(data.imageData).toEqual([137, 80, 78, 71]);
  });

  it('sends three drawing calls made at once one after another', async () => {
    const fake = fakeSdk();
    const bridge = openBridge(fake);
    const all = Promise.all([
      bridge.page(page),
      bridge.picture(4, 'fidget', new Uint8Array([1])),
      bridge.text(1, 'title', 'Maya', 4),
    ]);
    expect(fake.calls.length).toBeLessThanOrEqual(1);
    await all;
    expect(fake.calls.map((c) => c.name)).toEqual(['createStartUpPageContainer', 'updateImageRawData', 'textContainerUpgrade']);
    expect(fake.maxOpen).toBe(1);
  });

  it('logs a rejected text call by name, fails it, and goes on with the next', async () => {
    const fake = fakeSdk();
    fake.answer('textContainerUpgrade', new Error('link lost'));
    const bridge = openBridge(fake);
    const first = bridge.text(1, 'title', 'Maya', 4);
    const second = bridge.text(1, 'title', 'Maya, Sam', 4);
    await expect(first).rejects.toThrow('fidget:bridge text');
    await second;
    expect(fake.calls.map((c) => (c.args[0] as TextContainerUpgrade).content)).toEqual(['Maya', 'Maya, Sam']);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('fidget:bridge', 'text');
  });

  it('logs a picture the glasses refuse and goes on', async () => {
    const fake = fakeSdk();
    fake.answer('updateImageRawData', ImageRawDataUpdateResult.sendFailed);
    const bridge = openBridge(fake);
    await expect(bridge.picture(4, 'fidget', new Uint8Array([1]))).rejects.toThrow();
    await bridge.picture(5, 'mark', new Uint8Array([2]));
    expect(fake.calls).toHaveLength(2);
    expect(warn).toHaveBeenCalledWith('fidget:bridge', 'picture');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('logs a page that neither the create nor the rebuild takes', async () => {
    const fake = fakeSdk();
    fake.answer('createStartUpPageContainer', new Error('refused'));
    fake.answer('rebuildPageContainer', false);
    await expect(openBridge(fake).page(page)).rejects.toThrow();
    expect(fake.calls.map((c) => c.name)).toEqual(['createStartUpPageContainer', 'rebuildPageContainer']);
    expect(warn).toHaveBeenCalledWith('fidget:bridge', 'page');
  });

  it('fails a call the glasses never answer after 3 s, and goes on with the next', async () => {
    vi.useFakeTimers();
    try {
      const fake = fakeSdk();
      fake.answer('textContainerUpgrade', HANG);
      const bridge = openBridge(fake);
      const first = bridge.text(1, 'title', 'Maya', 4);
      const failed = expect(first).rejects.toThrow();
      const second = bridge.text(1, 'title', 'Maya, Sam', 4);
      await vi.advanceTimersByTimeAsync(CALL_TIMEOUT_MS);
      await failed;
      await vi.advanceTimersByTimeAsync(10);
      await second;
      expect(fake.calls).toHaveLength(2);
      expect(warn).toHaveBeenCalledWith('fidget:bridge', 'text');
    } finally {
      vi.useRealTimers();
    }
  });

  it('runs storage and the microphone in the same queue as drawing: no two calls to the glasses at once', async () => {
    const fake = fakeSdk();
    const bridge = openBridge(fake);
    await Promise.all([
      bridge.page(page),
      bridge.set('fidget.trail', '[]'),
      bridge.text(1, 'title', 'Maya', 4),
      bridge.get('fidget.tour'),
      bridge.mic(true),
      bridge.picture(4, 'fidget', new Uint8Array([1])),
    ]);
    expect(fake.calls.map((c) => c.name)).toEqual([
      'createStartUpPageContainer', 'setLocalStorage', 'textContainerUpgrade', 'getLocalStorage', 'audioControl', 'updateImageRawData',
    ]);
    expect(fake.maxOpen).toBe(1);
  });
});

describe('input', () => {
  function listen(): { fake: FakeSdk; inputs: Input[] } {
    const fake = fakeSdk();
    const inputs: Input[] = [];
    openBridge(fake).onInput((input) => inputs.push(input));
    return { fake, inputs };
  }

  it('maps each system event to its input', () => {
    const { fake, inputs } = listen();
    fake.emit({ sysEvent: new Sys_ItemEvent({ eventType: 0 }) });
    fake.emit({ sysEvent: new Sys_ItemEvent({}) });
    fake.emit({ sysEvent: new Sys_ItemEvent({ eventType: 3 }) });
    fake.emit({ sysEvent: new Sys_ItemEvent({ eventType: 9 }) });
    fake.emit({ sysEvent: new Sys_ItemEvent({ eventType: 10 }) });
    fake.emit({ sysEvent: new Sys_ItemEvent({ eventType: 4 }) });
    fake.emit({ sysEvent: new Sys_ItemEvent({ eventType: 5 }) });
    expect(inputs).toEqual([
      { t: 'tap' },
      { t: 'tap' },
      { t: 'double' },
      { t: 'hold', on: true },
      { t: 'hold', on: false },
      { t: 'front', on: true },
      { t: 'front', on: false },
    ]);
  });

  it('maps swipes, menu picks and wearing', () => {
    const { fake, inputs } = listen();
    fake.emit({ textEvent: new Text_ItemEvent({ containerID: 2, eventType: 1 }) });
    fake.emit({ textEvent: new Text_ItemEvent({ containerID: 2, eventType: 2 }) });
    fake.emit({ menuItemClickEvent: new MenuItemClickEvent({ itemID: 2 }) });
    fake.status(new DeviceStatus({ sn: 'G2', isWearing: true }));
    fake.status(new DeviceStatus({ sn: 'G2', isWearing: false }));
    expect(inputs).toEqual([
      { t: 'up' },
      { t: 'down' },
      { t: 'menu', id: 2 },
      { t: 'worn', on: true },
      { t: 'worn', on: false },
    ]);
  });

  it('ignores events it has no input for', () => {
    const { fake, inputs } = listen();
    fake.emit({ sysEvent: new Sys_ItemEvent({ eventType: 8 }) });
    fake.emit({ sysEvent: new Sys_ItemEvent({ eventType: 6 }) });
    fake.emit({ textEvent: new Text_ItemEvent({ containerID: 2, eventType: 0 }) });
    fake.emit({ menuItemClickEvent: new MenuItemClickEvent({}) });
    expect(inputs).toEqual([]);
  });

  it('passes wearing on only when it changes', () => {
    const { fake, inputs } = listen();
    fake.status(new DeviceStatus({ sn: 'G2', isWearing: true, batteryLevel: 80 }));
    fake.status(new DeviceStatus({ sn: 'G2', isWearing: true, batteryLevel: 79 }));
    fake.status(new DeviceStatus({ sn: 'G2', isWearing: false }));
    fake.status(new DeviceStatus({ sn: 'G2', isWearing: false, isCharging: true }));
    expect(inputs).toEqual([{ t: 'worn', on: true }, { t: 'worn', on: false }]);
  });

  it('counts glasses that never report wearing as worn: not worn only after worn was seen once', () => {
    const { fake, inputs } = listen();
    fake.status(new DeviceStatus({ sn: 'G2', isWearing: false, batteryLevel: 80 }));
    fake.status(new DeviceStatus({ sn: 'G2', batteryLevel: 79 }));
    expect(inputs).toEqual([]);
    fake.status(new DeviceStatus({ sn: 'G2', isWearing: true }));
    fake.status(new DeviceStatus({ sn: 'G2', isWearing: false }));
    expect(inputs).toEqual([{ t: 'worn', on: true }, { t: 'worn', on: false }]);
  });
});

describe('audio', () => {
  it('hands each frame on with who was speaking', () => {
    const fake = fakeSdk();
    const heard: [number[], string][] = [];
    openBridge(fake).onAudio((pcm, role) => heard.push([[...pcm], role]));
    const frame = (speakerRole: AudioSpeakerRole) => ({ audioEvent: new AudioEvent({ audioPcm: new Uint8Array([1, 2]), speakerRole }) });
    fake.emit(frame('self' as AudioSpeakerRole));
    fake.emit(frame('other' as AudioSpeakerRole));
    fake.emit(frame('unknown' as AudioSpeakerRole));
    fake.emit(frame('whisper' as AudioSpeakerRole));
    expect(heard).toEqual([
      [[1, 2], 'self'],
      [[1, 2], 'other'],
      [[1, 2], 'unknown'],
      [[1, 2], 'unknown'],
    ]);
  });

  it('opens the glasses microphone and closes it', async () => {
    const fake = fakeSdk();
    const bridge = openBridge(fake);
    expect(await bridge.mic(true)).toBe(true);
    expect(await bridge.mic(false)).toBe(true);
    expect(fake.calls.map((c) => c.args)).toEqual([[true, AudioInputSource.Glasses], [false]]);
  });

  it('answers false when the glasses refuse the microphone', async () => {
    const fake = fakeSdk();
    const bridge = openBridge(fake);
    fake.answer('audioControl', new Error('no microphone'));
    expect(await bridge.mic(true)).toBe(false);
    fake.answer('audioControl', false);
    expect(await bridge.mic(true)).toBe(false);
  });
});

describe('storage and exit', () => {
  it('reads and writes the glasses storage', async () => {
    const fake = fakeSdk();
    const bridge = openBridge(fake);
    fake.answer('getLocalStorage', 'abc');
    expect(await bridge.get('key')).toBe('abc');
    await bridge.set('key', 'xyz');
    expect(fake.calls.map((c) => [c.name, c.args])).toEqual([
      ['getLocalStorage', ['key']],
      ['setLocalStorage', ['key', 'xyz']],
    ]);
  });

  it('reads an empty string when storage fails', async () => {
    const fake = fakeSdk();
    fake.answer('getLocalStorage', new Error('no storage'));
    expect(await openBridge(fake).get('key')).toBe('');
  });

  it('asks the glasses whether to close', async () => {
    const fake = fakeSdk();
    await openBridge(fake).exit();
    expect(fake.calls).toEqual([{ name: 'shutDownPageContainer', args: [1] }]);
  });
});
