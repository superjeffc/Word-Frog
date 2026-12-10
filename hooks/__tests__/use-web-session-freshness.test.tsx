import React from 'react';
import { Platform } from 'react-native';
import { act, render, waitFor } from '@testing-library/react-native';

import { useWebSessionFreshness } from '@/hooks/use-web-session-freshness';

function FreshnessHost() {
  useWebSessionFreshness();
  return null;
}

describe('useWebSessionFreshness', () => {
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
    jest.restoreAllMocks();
  });

  it('auto-reloads on resume from background on /leaderboard when a newer deploy is live', async () => {
    const docListeners: Record<string, ((e?: any) => void)[]> = {};
    const winListeners: Record<string, ((e?: any) => void)[]> = {};
    const reloadMock = jest.fn();
    const sessionStore: Record<string, string> = {};

    let visibilityState = 'visible';
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    (global as any).document = {
      get visibilityState() {
        return visibilityState;
      },
      querySelectorAll: jest.fn(() => [
        { getAttribute: () => '/_expo/static/js/web/entry-old111.js' },
      ]),
      addEventListener: jest.fn((event: string, cb: (e?: any) => void) => {
        docListeners[event] = [...(docListeners[event] || []), cb];
      }),
      removeEventListener: jest.fn((event: string, cb: (e?: any) => void) => {
        docListeners[event] = (docListeners[event] || []).filter((item) => item !== cb);
      }),
    };
    (global as any).window = {
      location: {
        origin: 'https://wordfrog.superjeffc.com',
        pathname: '/leaderboard',
        reload: reloadMock,
      },
      addEventListener: jest.fn((event: string, cb: (e?: any) => void) => {
        winListeners[event] = [...(winListeners[event] || []), cb];
      }),
      removeEventListener: jest.fn((event: string, cb: (e?: any) => void) => {
        winListeners[event] = (winListeners[event] || []).filter((item) => item !== cb);
      }),
    };
    (global as any).sessionStorage = {
      getItem: jest.fn((k: string) => sessionStore[k] ?? null),
      setItem: jest.fn((k: string, v: string) => {
        sessionStore[k] = v;
      }),
    };

    let nowMs = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => nowMs);

    global.fetch = jest.fn(async () => ({
      ok: true,
      text: async () => '<script defer src="/_expo/static/js/web/entry-new222.js"></script>',
    })) as any;

    const { unmount } = await render(<FreshnessHost />);

    // User minimizes PWA on /leaderboard for 3 hours, then reopens it
    visibilityState = 'hidden';
    await act(async () => {
      (docListeners['visibilitychange'] || []).forEach((cb) => cb());
    });

    nowMs += 3 * 60 * 60 * 1000;
    visibilityState = 'visible';
    await act(async () => {
      (docListeners['visibilitychange'] || []).forEach((cb) => cb());
    });

    await waitFor(() => {
      expect(reloadMock).toHaveBeenCalledTimes(1);
    });

    await unmount();
  });

  it('reloads once when an unhandled dynamic chunk load rejection occurs', async () => {
    const winListeners: Record<string, ((e?: any) => void)[]> = {};
    const reloadMock = jest.fn();
    const sessionStore: Record<string, string> = {};

    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    (global as any).document = {
      visibilityState: 'visible',
      querySelectorAll: jest.fn(() => []),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    };
    (global as any).window = {
      location: {
        origin: 'https://wordfrog.superjeffc.com',
        pathname: '/leaderboard',
        reload: reloadMock,
      },
      addEventListener: jest.fn((event: string, cb: (e?: any) => void) => {
        winListeners[event] = [...(winListeners[event] || []), cb];
      }),
      removeEventListener: jest.fn((event: string, cb: (e?: any) => void) => {
        winListeners[event] = (winListeners[event] || []).filter((item) => item !== cb);
      }),
    };
    (global as any).sessionStorage = {
      getItem: jest.fn((k: string) => sessionStore[k] ?? null),
      setItem: jest.fn((k: string, v: string) => {
        sessionStore[k] = v;
      }),
    };

    const { unmount } = await render(<FreshnessHost />);

    await act(async () => {
      (winListeners['unhandledrejection'] || []).forEach((cb) =>
        cb({
          reason: new Error(
            'Failed to fetch dynamically imported module /_expo/static/js/web/index-oldhash.js'
          ),
        })
      );
    });

    expect(reloadMock).toHaveBeenCalledTimes(1);
    await unmount();
  });
});
