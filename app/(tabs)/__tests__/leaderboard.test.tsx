import React from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import {
  clearActivePlayerName,
  resolvePlayerName,
  saveActivePlayerName,
} from '@/constants/player-identity';
import LeaderboardScreen from '../leaderboard';

let mockFocusEffectCallback: (() => void | (() => void)) | null = null;
let mockSearchParams: Record<string, string | undefined> = {};

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
  useLocalSearchParams: () => mockSearchParams,
  useFocusEffect: (cb: () => void | (() => void)) => {
    const ReactModule = jest.requireActual<typeof import('react')>('react');
    ReactModule.useEffect(() => {
      mockFocusEffectCallback = cb;
      const cleanup = cb();
      return () => {
        if (typeof cleanup === 'function') cleanup();
        mockFocusEffectCallback = null;
      };
    }, [cb]);
  },
}));

jest.mock('@/components/seo-head', () => ({
  SeoHead: () => null,
}));

jest.mock('@/components/ui/app-icon', () => ({
  AppIcon: () => null,
}));

describe('LeaderboardScreen player identity matching', () => {
  let originalFetch: typeof global.fetch;

  beforeEach(async () => {
    originalFetch = global.fetch;
    mockFocusEffectCallback = null;
    mockSearchParams = {};
    await AsyncStorage.clear();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('highlights only the matching Jeff#TAG and stays tied after deleting and recreating Jeff', async () => {
    await saveActivePlayerName('Jeff#AAA111');

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        players: [
          { username: 'Jeff#AAA111', score: 309.5 },
          { username: 'Jeff#BBB222', score: 205.2 },
        ],
        stats: { total_today: 2, total_all_time: 10 },
      }),
    }) as any;

    const { findAllByText, queryAllByText } = await render(<LeaderboardScreen />);

    // Both Jeffs appear, but only Jeff#AAA111 gets the YOU badge
    const jeffRows = await findAllByText('Jeff');
    expect(jeffRows).toHaveLength(2);
    expect(await findAllByText('YOU')).toHaveLength(1);

    // Delete active name ("Not you?") and refocus Leaderboard -> YOU badge clears
    await clearActivePlayerName();
    await act(async () => {
      mockFocusEffectCallback?.();
    });
    expect(queryAllByText('YOU')).toHaveLength(0);

    // Recreate "Jeff" -> restores Jeff#AAA111 -> YOU badge returns on the exact same row
    const recreated = await resolvePlayerName('Jeff');
    expect(recreated?.finalName).toBe('Jeff#AAA111');
    await saveActivePlayerName(recreated!.finalName);

    await act(async () => {
      mockFocusEffectCallback?.();
    });
    expect(await findAllByText('YOU')).toHaveLength(1);
  });

  it('displays a pinned Your Rank card when the player finishes outside the top 10', async () => {
    await saveActivePlayerName('Jeff#OUT123');

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        players: [{ username: 'Alice#TOP001', score: 409.12 }],
        stats: { total_today: 25, total_all_time: 100 },
        user_rank: { rank: 14, username: 'Jeff#OUT123', score: 205.5 },
      }),
    }) as any;

    const { findByTestId, findByText } = await render(<LeaderboardScreen />);
    await findByTestId('pinned-user-rank');
    expect(await findByText('#14')).toBeTruthy();
    expect(await findByText('205.50')).toBeTruthy();
  });

  it('shows a dedicated error state with TRY AGAIN on fetch failure instead of an empty board', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    global.fetch = jest.fn().mockRejectedValue(new Error('Network down')) as any;

    const { findByTestId, findByText, queryByText } = await render(<LeaderboardScreen />);
    await findByTestId('leaderboard-error-state');
    expect(await findByText('TRY AGAIN')).toBeTruthy();
    expect(queryByText('No solves yet today!')).toBeNull();
  });

  it('expands a leaderboard row on press to show exact turns, time, hints, and exact score', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        players: [
          {
            username: 'Alice#TOP001',
            score: 304.3883,
            turns: 2,
            elapsed_seconds: 18,
            hints: 0,
          },
        ],
        stats: { total_today: 1, total_all_time: 10 },
      }),
    }) as any;

    const { findByTestId, findByText, queryByTestId } = await render(<LeaderboardScreen />);
    const row = await findByTestId('leaderboard-row-top-0-Alice#TOP001');
    expect(queryByTestId('leaderboard-details-top-0-Alice#TOP001')).toBeNull();

    // Tap row -> expands turn & time details
    await fireEvent.press(row);
    await findByTestId('leaderboard-details-top-0-Alice#TOP001');
    expect(await findByText('18s')).toBeTruthy();
    expect(await findByText('None')).toBeTruthy();
    expect(await findByText('304.3883')).toBeTruthy();

    // Tap again -> collapses
    await fireEvent.press(row);
    expect(queryByTestId('leaderboard-details-top-0-Alice#TOP001')).toBeNull();
  });

  it('estimates turns and time on press for legacy rows without stored stats', async () => {
    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/getword?date=')) {
        return { ok: true, json: async () => ({ word: 'speed' }) };
      }
      return {
        ok: true,
        json: async () => ({
          players: [{ username: 'Legacy#OLD001', score: 305.0 }],
          stats: { total_today: 1, total_all_time: 10 },
        }),
      };
    }) as any;

    const { findByTestId, findByText } = await render(<LeaderboardScreen />);
    const row = await findByTestId('leaderboard-row-top-0-Legacy#OLD001');
    await fireEvent.press(row);

    await findByTestId('leaderboard-details-top-0-Legacy#OLD001');
    expect(await findByText('2')).toBeTruthy();
    expect(await findByText('9s')).toBeTruthy();
    expect(await findByText('Estimated from score (older app submission)')).toBeTruthy();
  });

  it('aborts a stalled leaderboard fetch after timeout instead of spinning forever', async () => {
    jest.useFakeTimers();
    jest.spyOn(console, 'error').mockImplementation(() => {});

    global.fetch = jest.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        })
    ) as any;

    try {
      const { findByTestId, findByText, unmount } = await render(<LeaderboardScreen />);

      await act(async () => {
        jest.advanceTimersByTime(10000);
      });

      await findByTestId('leaderboard-error-state');
      expect(await findByText('TRY AGAIN')).toBeTruthy();
      await unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it('allows tapping Refresh while loading to abort a stuck request and load fresh scores', async () => {
    let callCount = 0;
    let firstAborted = false;

    global.fetch = jest.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      callCount += 1;
      if (callCount === 1) {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            firstAborted = true;
            reject(new Error('Aborted'));
          });
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          players: [{ username: 'Recovered#WIN123', score: 405.12, turns: 2, elapsed_seconds: 12, hints: 0 }],
          stats: { total_today: 1, total_all_time: 11 },
        }),
      });
    }) as any;

    const { getByTestId, findByText, unmount } = await render(<LeaderboardScreen />);

    await waitFor(() => {
      expect(callCount).toBe(1);
    });

    await fireEvent.press(getByTestId('leaderboard-refresh-btn'));

    expect(firstAborted).toBe(true);
    expect(await findByText('Recovered')).toBeTruthy();
    await unmount();
  });

  it('recovers a stalled or outdated leaderboard on web visibilitychange resume', async () => {
    const originalOS = Platform.OS;
    const originalDocument = (global as any).document;
    const originalWindow = (global as any).window;
    const docListeners: Record<string, (() => void)[]> = {};
    const winListeners: Record<string, ((e?: any) => void)[]> = {};

    let nowMs = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => nowMs);

    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    (global as any).document = {
      visibilityState: 'visible',
      addEventListener: jest.fn((event: string, cb: () => void) => {
        docListeners[event] = [...(docListeners[event] || []), cb];
      }),
      removeEventListener: jest.fn((event: string, cb: () => void) => {
        docListeners[event] = (docListeners[event] || []).filter((item) => item !== cb);
      }),
    };
    (global as any).window = {
      addEventListener: jest.fn((event: string, cb: (e?: any) => void) => {
        winListeners[event] = [...(winListeners[event] || []), cb];
      }),
      removeEventListener: jest.fn((event: string, cb: (e?: any) => void) => {
        winListeners[event] = (winListeners[event] || []).filter((item) => item !== cb);
      }),
    };

    let callCount = 0;
    let firstAborted = false;
    global.fetch = jest.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      callCount += 1;
      if (callCount === 1) {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            firstAborted = true;
            reject(new Error('Aborted'));
          });
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          players: [{ username: 'ResumedFrog#ABC123', score: 310.0, turns: 3, elapsed_seconds: 20, hints: 0 }],
          stats: { total_today: 1, total_all_time: 12 },
        }),
      });
    }) as any;

    try {
      const { findByText, unmount } = await render(<LeaderboardScreen />);

      await waitFor(() => {
        expect(callCount).toBe(1);
      });

      // Simulate hours passing in background, then user reopens PWA on Leaderboard
      nowMs += 3 * 60 * 60 * 1000;
      await act(async () => {
        (docListeners['visibilitychange'] || []).forEach((cb) => cb());
      });

      expect(firstAborted).toBe(true);
      expect(await findByText('ResumedFrog')).toBeTruthy();
      await unmount();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
      (global as any).document = originalDocument;
      (global as any).window = originalWindow;
    }
  });

  it('switches to Daily Rush leaderboard tab and expands Rush run metrics', async () => {
    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/rush-leaderboard')) {
        return {
          ok: true,
          json: async () => ({
            players: [
              {
                username: 'SpeedyFrog#RUS123',
                score: 1425,
                words_solved: 7,
                best_streak: 5,
                guesses: 19,
                peeks: 1,
                skips: 0,
                duration_seconds: 104,
              },
            ],
            stats: { total_today: 8, total_all_time: 120 },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          players: [{ username: 'DailyFrog#DAY001', score: 305.5, turns: 2, elapsed_seconds: 14, hints: 0 }],
          stats: { total_today: 5, total_all_time: 80 },
        }),
      };
    }) as any;

    const { findByTestId, findByText, getByTestId, unmount } = await render(<LeaderboardScreen />);

    expect(await findByText('DailyFrog')).toBeTruthy();

    await fireEvent.press(getByTestId('leaderboard-tab-rush'));

    expect(await findByText('SpeedyFrog')).toBeTruthy();
    expect(await findByText('1,425')).toBeTruthy();
    expect(await findByText('7w')).toBeTruthy();
    expect(await findByText('Rush Runs Today')).toBeTruthy();

    const rushRow = await findByTestId('leaderboard-row-top-0-SpeedyFrog#RUS123');
    await fireEvent.press(rushRow);
    await findByTestId('leaderboard-details-top-0-SpeedyFrog#RUS123');
    expect(await findByText('1m 44s')).toBeTruthy();
    expect(await findByText('Peeks: 1 · Skips: 0')).toBeTruthy();

    await unmount();
  });
});
