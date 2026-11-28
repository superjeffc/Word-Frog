import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';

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
});
