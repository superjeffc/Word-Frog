import { Platform } from 'react-native';

import {
  checkForNewerWebBuild,
  getLoadedExpoScriptPaths,
  isChunkLoadError,
  triggerGuardedWebReload,
  WEB_RELOAD_GUARD_KEY,
} from '@/constants/web-freshness';

describe('web-freshness helpers', () => {
  const originalOS = Platform.OS;
  const originalDocument = (global as any).document;
  const originalWindow = (global as any).window;
  const originalSessionStorage = (global as any).sessionStorage;
  const originalFetch = global.fetch;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    (global as any).document = originalDocument;
    (global as any).window = originalWindow;
    (global as any).sessionStorage = originalSessionStorage;
    global.fetch = originalFetch;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('extracts normalized loaded Expo web script paths on web only', () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    expect(getLoadedExpoScriptPaths()).toEqual([]);

    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    (global as any).window = { location: { origin: 'https://wordfrog.superjeffc.com' } };
    (global as any).document = {
      querySelectorAll: jest.fn(() => [
        { getAttribute: () => '/_expo/static/js/web/entry-aaa111.js' },
        { getAttribute: () => 'https://wordfrog.superjeffc.com/_expo/static/js/web/leaderboard-bbb222.js' },
      ]),
    };

    expect(getLoadedExpoScriptPaths()).toEqual([
      '/_expo/static/js/web/entry-aaa111.js',
      '/_expo/static/js/web/leaderboard-bbb222.js',
    ]);
  });

  it('reloads at most once per build key using sessionStorage guard', () => {
    const reloadMock = jest.fn();
    const store: Record<string, string> = {};

    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    (global as any).window = { location: { reload: reloadMock } };
    (global as any).sessionStorage = {
      getItem: jest.fn((k: string) => store[k] ?? null),
      setItem: jest.fn((k: string, v: string) => {
        store[k] = v;
      }),
    };

    expect(triggerGuardedWebReload('build-v2')).toBe(true);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    expect(store[WEB_RELOAD_GUARD_KEY]).toBe('build-v2');

    // Same build key does not trigger a reload loop
    expect(triggerGuardedWebReload('build-v2')).toBe(false);
    expect(reloadMock).toHaveBeenCalledTimes(1);

    // Newer build key reloads once more
    expect(triggerGuardedWebReload('build-v3')).toBe(true);
    expect(reloadMock).toHaveBeenCalledTimes(2);
  });

  it('detects newer web builds and safely aborts stalled checks on timeout', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    (global as any).window = { location: { origin: 'https://wordfrog.superjeffc.com' } };
    (global as any).document = {
      querySelectorAll: jest.fn(() => [
        { getAttribute: () => '/_expo/static/js/web/entry-old111.js' },
      ]),
    };

    global.fetch = jest.fn(async () => ({
      ok: true,
      text: async () => '<script defer src="/_expo/static/js/web/entry-new222.js"></script>',
    })) as any;

    const sig = await checkForNewerWebBuild();
    expect(sig).toContain('entry-new222.js');

    // Stalled fetch aborts cleanly after timeoutMs and returns null instead of hanging
    jest.useFakeTimers();
    global.fetch = jest.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        })
    ) as any;

    const pending = checkForNewerWebBuild({ timeoutMs: 250 });
    jest.advanceTimersByTime(250);
    await expect(pending).resolves.toBeNull();
  });

  it('identifies dynamic chunk load errors accurately', () => {
    expect(isChunkLoadError(new Error('Loading chunk 42 failed'))).toBe(true);
    expect(
      isChunkLoadError(new Error('Failed to fetch dynamically imported module https://x/_expo/static/js/web/a.js'))
    ).toBe(true);
    expect(isChunkLoadError({ name: 'ChunkLoadError', message: 'oops' })).toBe(true);
    expect(isChunkLoadError(new Error('Regular network error'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
});
