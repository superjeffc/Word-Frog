import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render } from '@testing-library/react-native';

import PracticeScreen, { getRandomWord } from '../practice';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-router', () => ({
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

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(),
}));

jest.mock('@/components/seo-head', () => ({
  SeoHead: () => null,
}));

jest.mock('@/components/ui/app-icon', () => ({
  AppIcon: () => null,
}));

jest.mock('@/components/word-request-modal', () => ({
  WordRequestModal: () => null,
}));

describe('getRandomWord', () => {
  let originalFetch: typeof global.fetch;

  beforeEach(() => {
    originalFetch = global.fetch;
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('fetches a random word successfully', async () => {
    const mockFetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ word: 'test' }),
    });
    global.fetch = mockFetch as any;

    const result = await getRandomWord();
    expect(result).toBe('TEST');
    expect(mockFetch).toHaveBeenCalledWith(
      'https://word-frog-dictionary-api.superjeffc.workers.dev/random'
    );
  });

  it('passes length query params when a word length filter is selected', async () => {
    const mockFetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ word: 'planet' }),
    });
    global.fetch = mockFetch as any;

    const result = await getRandomWord('medium');
    expect(result).toBe('PLANET');
    expect(mockFetch).toHaveBeenCalledWith(
      'https://word-frog-dictionary-api.superjeffc.workers.dev/random?minLength=6&maxLength=7'
    );
  });

  it('returns a fallback word on network error', async () => {
    global.fetch = jest.fn().mockRejectedValueOnce(new Error('Network error')) as any;

    const result = await getRandomWord();
    expect(['FROG', 'LEAP', 'POND', 'TOAD', 'WATER', 'GREEN', 'JUMP', 'CROAK']).toContain(result);
    expect(console.error).toHaveBeenCalled();
  });

  it('returns a fallback word on non-ok status', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 500,
    }) as any;

    const result = await getRandomWord();
    expect(['FROG', 'LEAP', 'POND', 'TOAD', 'WATER', 'GREEN', 'JUMP', 'CROAK']).toContain(result);
    expect(console.error).toHaveBeenCalled();
  });
});

describe('PracticeScreen UX flows', () => {
  let originalFetch: typeof global.fetch;

  beforeEach(async () => {
    originalFetch = global.fetch;
    await AsyncStorage.clear();
    await AsyncStorage.setItem('last_frog_name', 'Alice#ABC123');
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('allows skipping and revealing a practice word and shows practice-accurate hint copy', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ word: 'planet' }),
    }) as any;

    const { findByText, getByTestId, getByText, queryByText } = await render(<PracticeScreen />);
    await findByText('6 letters. Starts with "P"');

    // Hint dialog in practice mode does not mention leaderboard rankings
    await fireEvent.press(getByText('GET HINT'));
    await findByText('Use a Hint?');
    expect(queryByText(/rank below players/i)).toBeNull();
    await fireEvent.press(getByTestId('confirm-modal-cancel'));

    // Skip & reveal flow
    await fireEvent.press(getByTestId('practice-skip-btn'));
    await findByText('Skip & Reveal Word?');
    await fireEvent.press(getByText('Reveal Word'));
    await findByText('The word was "PLANET".');
    expect(getByText('PLAY AGAIN')).toBeTruthy();
  });
});
