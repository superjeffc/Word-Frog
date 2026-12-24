import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import { saveActivePlayerName } from '@/constants/player-identity';
import RushScreen from '../rush';

const mockNavigate = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(),
}));

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => '22222222-2222-2222-2222-222222222222'),
}));

jest.mock('expo-router', () => ({
  router: { navigate: (...args: any[]) => mockNavigate(...args) },
  useFocusEffect: (cb: () => void | (() => void)) => {
    const ReactModule = jest.requireActual<typeof import('react')>('react');
    ReactModule.useEffect(() => {
      const cleanup = cb();
      return () => {
        if (typeof cleanup === 'function') cleanup();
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

describe('RushScreen gameplay & Daily Rush leaderboard flow', () => {
  let originalFetch: typeof global.fetch;

  beforeEach(async () => {
    originalFetch = global.fetch;
    mockNavigate.mockReset();
    await AsyncStorage.clear();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('starts Daily Rush from briefing card, solves a word, refills time, and advances to next word', async () => {
    jest.useFakeTimers();
    await saveActivePlayerName('Alice#ABC123');

    const rushDeck = [
      'WATER', 'MARSH', 'CRISP', 'BLOOM', 'FLAME',
      'GARDEN', 'PLANET', 'MEADOW', 'RIPPLE', 'STREAM',
    ];

    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/getrush')) {
        return { ok: true, json: async () => ({ date: '2026-12-22', words: rushDeck }) };
      }
      if (url.includes('/rush-leaderboard')) {
        return { ok: true, json: async () => ({ players: [], stats: { total_today: 0, total_all_time: 0 } }) };
      }
      if (url.includes('/validate')) {
        return { ok: true, json: async () => ({ valid: true }) };
      }
      if (url.includes('/rush-submit')) {
        return { ok: true, status: 201, json: async () => ({ success: true }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    }) as any;

    const { findByTestId, findByText, getByTestId, getByText, unmount } = await render(
      <RushScreen />
    );

    await findByTestId('rush-start-card');
    await fireEvent.press(getByTestId('rush-start-btn'));

    await findByTestId('rush-hud');
    await findByText('5 letters. Starts with "W"');
    expect(getByTestId('rush-keyboard-dock').props.style).toEqual(
      expect.objectContaining({
        paddingHorizontal: 10,
        paddingTop: 6,
        paddingBottom: 44,
      })
    );

    // Type exact word WATER on turn 1 (4 unrevealed letters -> 100 + 100 = 200 pts)
    await fireEvent.press(getByText('A'));
    await fireEvent.press(getByText('T'));
    await fireEvent.press(getByText('E'));
    await fireEvent.press(getByText('R'));
    await fireEvent.press(getByText('ENTER'));

    await findByText(/SOLVED! \+200 pts/);
    expect(getByTestId('rush-score-value').props.children).toBe('200');
    expect(getByTestId('rush-words-value').props.children).toBe(1);

    // Advance past 420ms celebration transition -> moves to MARSH
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    await findByText('5 letters. Starts with "M"');

    // Use Peek (-4s) -> reveals 'A'
    await fireEvent.press(getByTestId('rush-peek-btn'));
    await findByText('Peek: "A" (-4s)');

    // Use Skip (-8s) -> moves to CRISP
    await fireEvent.press(getByTestId('rush-skip-btn'));
    await findByText('5 letters. Starts with "C"');

    // Let timer expire -> finishes run and submits score
    await act(async () => {
      jest.advanceTimersByTime(65000);
    });

    await findByTestId('rush-recap-card');
    expect(getByTestId('rush-final-score').props.children).toBe('200');
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/rush-submit'),
        expect.objectContaining({ method: 'POST' })
      );
    });

    // Tapping Rush Ranks navigates to leaderboard with tab=rush
    await fireEvent.press(getByTestId('rush-view-leaderboard-btn'));
    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: '/leaderboard',
      params: { tab: 'rush' },
    });

    await unmount();
  });

  it('allows switching to Random Rush for unlimited unranked blitz play', async () => {
    await saveActivePlayerName('Bob#XYZ789');

    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/rush-leaderboard')) {
        return { ok: true, json: async () => ({ players: [], stats: { total_today: 0, total_all_time: 0 } }) };
      }
      if (url.includes('/random')) {
        return { ok: true, json: async () => ({ word: 'LOTUS' }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    }) as any;

    const { findByTestId, findByText, getByTestId, unmount } = await render(<RushScreen />);

    await findByTestId('rush-start-card');
    await fireEvent.press(getByTestId('rush-mode-random'));
    await findByText('START RANDOM RUSH');

    await fireEvent.press(getByTestId('rush-start-btn'));
    await findByTestId('rush-hud');
    await findByText('5 letters. Starts with "L"');

    await unmount();
  });
});
