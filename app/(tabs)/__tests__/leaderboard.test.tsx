import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render } from '@testing-library/react-native';

import {
  clearActivePlayerName,
  resolvePlayerName,
  saveActivePlayerName,
} from '@/constants/player-identity';
import LeaderboardScreen from '../leaderboard';

let mockFocusEffectCallback: (() => void | (() => void)) | null = null;

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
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
});
