import {
  ImageRawDataUpdateResult,
  StartUpPageCreateResult,
  type DeviceStatus,
  type EvenHubEvent,
} from '@evenrealities/even_hub_sdk';
import type { SdkLike } from '../src/bridge';

export type CallName =
  | 'createStartUpPageContainer'
  | 'rebuildPageContainer'
  | 'textContainerUpgrade'
  | 'updateImageRawData'
  | 'audioControl'
  | 'getLocalStorage'
  | 'setLocalStorage'
  | 'shutDownPageContainer';

export interface Call { name: CallName; args: unknown[] }

/** An answer that never comes, as from glasses out of range. */
export const HANG = Symbol('hang');

export interface FakeSdk extends SdkLike {
  calls: Call[];             // every call, in the order it reached the SDK
  maxOpen: number;           // the most calls that were waiting for an answer at the same time
  answer(name: CallName, value: unknown): void;   // the next call of that name answers this; an Error rejects
  emit(event: EvenHubEvent): void;
  status(status: DeviceStatus): void;
}

const success: Record<CallName, unknown> = {
  createStartUpPageContainer: StartUpPageCreateResult.success,
  rebuildPageContainer: true,
  textContainerUpgrade: true,
  updateImageRawData: ImageRawDataUpdateResult.success,
  audioControl: true,
  getLocalStorage: '',
  setLocalStorage: true,
  shutDownPageContainer: true,
};

export function fakeSdk(): FakeSdk {
  const queued = new Map<CallName, unknown[]>();
  const hubListeners: ((event: EvenHubEvent) => void)[] = [];
  const statusListeners: ((status: DeviceStatus) => void)[] = [];
  let open = 0;

  function call<T>(name: CallName, args: unknown[]): Promise<T> {
    fake.calls.push({ name, args });
    open += 1;
    fake.maxOpen = Math.max(fake.maxOpen, open);
    const next = queued.get(name)?.shift();
    const value = next === undefined ? success[name] : next;
    return new Promise<T>((resolve, reject) => {
      if (value === HANG) return;
      setTimeout(() => {
        open -= 1;
        if (value instanceof Error) reject(value);
        else resolve(value as T);
      }, 0);
    });
  }

  const fake: FakeSdk = {
    calls: [],
    maxOpen: 0,
    createStartUpPageContainer: (container) => call('createStartUpPageContainer', [container]),
    rebuildPageContainer: (container) => call('rebuildPageContainer', [container]),
    textContainerUpgrade: (container) => call('textContainerUpgrade', [container]),
    updateImageRawData: (data) => call('updateImageRawData', [data]),
    audioControl: (isOpen, source) => call('audioControl', source === undefined ? [isOpen] : [isOpen, source]),
    getLocalStorage: (key) => call('getLocalStorage', [key]),
    setLocalStorage: (key, value) => call('setLocalStorage', [key, value]),
    shutDownPageContainer: (exitMode) => call('shutDownPageContainer', [exitMode]),
    onEvenHubEvent(callback) {
      hubListeners.push(callback);
      return () => hubListeners.splice(hubListeners.indexOf(callback), 1);
    },
    onDeviceStatusChanged(callback) {
      statusListeners.push(callback);
      return () => statusListeners.splice(statusListeners.indexOf(callback), 1);
    },
    answer(name, value) {
      const list = queued.get(name) ?? [];
      list.push(value);
      queued.set(name, list);
    },
    emit(event) {
      for (const listener of hubListeners) listener(event);
    },
    status(status) {
      for (const listener of statusListeners) listener(status);
    },
  };
  return fake;
}
