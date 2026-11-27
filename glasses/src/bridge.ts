import {
  AudioInputSource,
  CreateStartUpPageContainer,
  ImageContainerProperty,
  ImageRawDataUpdate,
  ImageRawDataUpdateResult,
  MenuContainerProperty,
  MenuItemProperty,
  OsEventTypeList,
  RebuildPageContainer,
  StartUpPageCreateResult,
  TextContainerProperty,
  TextContainerUpgrade,
  waitForEvenAppBridge,
  type EvenAppBridge,
  type EvenHubEvent,
} from '@evenrealities/even_hub_sdk';
import type { Bridge, Input, Level, Page } from './types';

// The SDK methods the bridge uses, so a test can pass a fake.
export type SdkLike = Pick<
  EvenAppBridge,
  | 'createStartUpPageContainer'
  | 'rebuildPageContainer'
  | 'textContainerUpgrade'
  | 'updateImageRawData'
  | 'audioControl'
  | 'getLocalStorage'
  | 'setLocalStorage'
  | 'shutDownPageContainer'
  | 'onEvenHubEvent'
  | 'onDeviceStatusChanged'
>;

type Role = 'self' | 'other' | 'unknown';

// An empty box is sent holding a single space.
const shown = (text: string): string => (text === '' ? ' ' : text);

function container(page: Page): Partial<CreateStartUpPageContainer> {
  const capture = page.texts.find((box) => box.capture) ?? page.texts[0];
  const fields: Partial<CreateStartUpPageContainer> = {
    containerTotalNum: page.texts.length + page.pictures.length,
    textObject: page.texts.map(
      (box) =>
        new TextContainerProperty({
          xPosition: box.x,
          yPosition: box.y,
          width: box.w,
          height: box.h,
          borderWidth: box.border?.width ?? 0,
          borderColor: box.border?.color ?? 0,
          borderRadius: box.border?.radius ?? 0,
          paddingLength: box.border?.padding ?? 0,
          containerID: box.id,
          containerName: box.name,
          isEventCapture: box === capture ? 1 : 0,
          zOrderIndex: box.z,
          content: shown(box.text),
          textColor: box.level,
        }),
    ),
    imageObject: page.pictures.map(
      (box) =>
        new ImageContainerProperty({
          xPosition: box.x,
          yPosition: box.y,
          width: box.w,
          height: box.h,
          containerID: box.id,
          containerName: box.name,
          zOrderIndex: box.z,
        }),
    ),
  };
  if (page.menu.length > 0) {
    fields.menuObject = new MenuContainerProperty({
      menuItems: page.menu.map((item) => new MenuItemProperty({ itemID: item.id, itemName: item.name })),
    });
  }
  return fields;
}

function input(event: EvenHubEvent): Input | null {
  if (event.sysEvent) {
    switch (event.sysEvent.eventType ?? OsEventTypeList.CLICK_EVENT) {
      case OsEventTypeList.CLICK_EVENT: return { t: 'tap' };
      case OsEventTypeList.DOUBLE_CLICK_EVENT: return { t: 'double' };
      case OsEventTypeList.LONG_PRESS_EVENT: return { t: 'hold', on: true };
      case OsEventTypeList.LONG_PRESS_RELEASE_EVENT: return { t: 'hold', on: false };
      case OsEventTypeList.FOREGROUND_ENTER_EVENT: return { t: 'front', on: true };
      case OsEventTypeList.FOREGROUND_EXIT_EVENT: return { t: 'front', on: false };
      default: return null;
    }
  }
  if (event.textEvent) {
    switch (event.textEvent.eventType) {
      case OsEventTypeList.SCROLL_TOP_EVENT: return { t: 'up' };
      case OsEventTypeList.SCROLL_BOTTOM_EVENT: return { t: 'down' };
      default: return null;
    }
  }
  if (event.menuItemClickEvent) {
    const id = event.menuItemClickEvent.itemID;
    return id === undefined ? null : { t: 'menu', id };
  }
  return null;
}

/** A call the glasses have not answered in this long has failed: glasses out of range must not block the queue for good. */
export const CALL_TIMEOUT_MS = 3000;

/** The call's answer, or a rejection once it has waited too long. */
function inTime<T>(call: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('fidget:bridge no answer')), CALL_TIMEOUT_MS);
  });
  return Promise.race([call, late]).finally(() => clearTimeout(timer));
}

export function openBridge(sdk: SdkLike): Bridge {
  const inputs: ((input: Input) => void)[] = [];
  const audio: ((pcm: Uint8Array, role: Role) => void)[] = [];
  let created = false;
  let tail: Promise<unknown> = Promise.resolve();

  // Every call to the glasses runs one at a time, each after the one before has answered or timed out: drawing, storage
  // and the microphone alike, since calls that overlap can drop the connection. A failure never stops the queue.
  function queued<T>(job: () => Promise<T>): Promise<T> {
    const run = tail.then(() => inTime(job()));
    tail = run.catch(() => undefined);
    return run;
  }

  // A drawing call the glasses refuse is logged and fails, so the renderer knows the lens no longer shows what it wrote.
  function draw(name: 'page' | 'text' | 'picture', job: () => Promise<boolean>): Promise<void> {
    return queued(async () => {
      const ok = await job().catch(() => false);
      if (ok) return;
      console.warn('fidget:bridge', name);
      throw new Error(`fidget:bridge ${name}`);
    }).catch((err: unknown) => {
      if (err instanceof Error && err.message === 'fidget:bridge no answer') console.warn('fidget:bridge', name);
      throw err;
    });
  }

  function emit(value: Input): void {
    for (const fn of inputs) fn(value);
  }

  sdk.onEvenHubEvent((event) => {
    if (event.audioEvent) {
      const said = event.audioEvent.speakerRole as string;
      const role: Role = said === 'self' || said === 'other' ? said : 'unknown';
      for (const fn of audio) fn(event.audioEvent.audioPcm, role);
      return;
    }
    const value = input(event);
    if (value) emit(value);
  });

  // Every status push carries the wearing flag (the SDK fills a missing one with false), so only a change is passed on.
  // Glasses that never report wearing (wear detection off, or a host that leaves the flag out) count as worn: not worn
  // is passed on only once worn has been seen.
  let worn: boolean | null = null;
  sdk.onDeviceStatusChanged((status) => {
    const on = status.isWearing === true;
    if (on === worn || (!on && worn === null)) return;
    worn = on;
    emit({ t: 'worn', on });
  });

  return {
    page(page) {
      return draw('page', async () => {
        const fields = container(page);
        if (!created) {
          created = true;
          // After a reload the glasses refuse a second start-up page; the same page then goes as a rebuild.
          const result = await sdk.createStartUpPageContainer(new CreateStartUpPageContainer(fields)).catch(() => null);
          if (result === StartUpPageCreateResult.success) return true;
        }
        return sdk.rebuildPageContainer(new RebuildPageContainer(fields));
      });
    },

    text(id: number, name: string, text: string, level: Level) {
      return draw('text', () =>
        sdk.textContainerUpgrade(new TextContainerUpgrade({ containerID: id, containerName: name, content: shown(text), textColor: level })),
      );
    },

    picture(id, name, png) {
      return draw('picture', async () => {
        const result = await sdk.updateImageRawData(
          new ImageRawDataUpdate({ containerID: id, containerName: name, imageData: Array.from(png) }),
        );
        return result === ImageRawDataUpdateResult.success;
      });
    },

    mic(on) {
      return queued(() => (on ? sdk.audioControl(true, AudioInputSource.Glasses) : sdk.audioControl(false)))
        .then((ok) => ok === true, () => false);
    },

    get(key) {
      return queued(() => sdk.getLocalStorage(key)).then((value) => (typeof value === 'string' ? value : ''), () => '');
    },

    set(key, value) {
      return queued(() => sdk.setLocalStorage(key, value)).then(
        (ok) => {
          if (!ok) console.warn('fidget:bridge', 'set');
        },
        () => console.warn('fidget:bridge', 'set'),
      );
    },

    exit() {
      return queued(() => sdk.shutDownPageContainer(1)).then(
        (ok) => {
          if (!ok) console.warn('fidget:bridge', 'exit');
        },
        () => console.warn('fidget:bridge', 'exit'),
      );
    },

    onInput(fn) {
      inputs.push(fn);
    },

    onAudio(fn) {
      audio.push(fn);
    },

    user() {
      // The name on the Even account; empty where the app cannot read it.
      const info = (sdk as Partial<{ getUserInfo(): Promise<{ name?: unknown } | null> }>).getUserInfo;
      if (info === undefined) return Promise.resolve('');
      return queued(() => info.call(sdk)).then((u) => (typeof u?.name === 'string' ? u.name : ''), () => '');
    },
  };
}

export async function realBridge(): Promise<Bridge> {
  return openBridge(await waitForEvenAppBridge());
}
