import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render } from '@testing-library/react-native';

import {
  LAST_FROG_NAME_KEY,
  PROFANITY_ERROR_MESSAGE,
} from '@/constants/player-identity';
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
    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ word: 'planet' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ word: 'tadpole' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ word: 'amphibian' }),
      });
    global.fetch = mockFetch as any;

    expect(await getRandomWord('short')).toBe('PLANET');
    expect(mockFetch).toHaveBeenNthCalledWith(
      1,
      'https://word-frog-dictionary-api.superjeffc.workers.dev/random?minLength=5&maxLength=6'
    );

    expect(await getRandomWord('medium')).toBe('TADPOLE');
    expect(mockFetch).toHaveBeenNthCalledWith(
      2,
      'https://word-frog-dictionary-api.superjeffc.workers.dev/random?minLength=7&maxLength=8'
    );

    expect(await getRandomWord('long')).toBe('AMPHIBIAN');
    expect(mockFetch).toHaveBeenNthCalledWith(
      3,
      'https://word-frog-dictionary-api.superjeffc.workers.dev/random?minLength=9'
    );
  });

  it('returns a 5+ letter fallback word on network error', async () => {
    global.fetch = jest.fn().mockRejectedValueOnce(new Error('Network error')) as any;

    const result = await getRandomWord();
    expect(['WATER', 'GREEN', 'CROAK', 'GARDEN', 'PLANET', 'MEADOW', 'TADPOLE', 'RAINBOW']).toContain(
      result
    );
    expect(result.length).toBeGreaterThanOrEqual(5);
    expect(console.error).toHaveBeenCalled();
  });

  it('returns a 5+ letter fallback word on non-ok status', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 500,
    }) as any;

    const result = await getRandomWord();
    expect(['WATER', 'GREEN', 'CROAK', 'GARDEN', 'PLANET', 'MEADOW', 'TADPOLE', 'RAINBOW']).toContain(
      result
    );
    expect(result.length).toBeGreaterThanOrEqual(5);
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
    expect(getByText('5–6')).toBeTruthy();
    expect(getByText('7–8')).toBeTruthy();
    expect(getByText('9+')).toBeTruthy();
    expect(queryByText('4–5')).toBeNull();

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

  it('clears an incorrect guess via the CLEAR button in practice mode', async () => {
    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/random')) {
        return { ok: true, json: async () => ({ word: 'planet' }) };
      }
      if (url.includes('/validate')) {
        return { ok: true, json: async () => ({ valid: false }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    }) as any;

    const { findByText, getByLabelText, getByTestId, getByText, queryByTestId } = await render(
      <PracticeScreen />
    );
    await findByText('6 letters. Starts with "P"');
    expect(getByTestId('keyboard-dock')).toBeTruthy();
    expect(queryByTestId('clear-guess-btn')).toBeNull();

    await fireEvent.press(getByText('Z'));
    await fireEvent.press(getByText('Q'));
    await fireEvent.press(getByText('ENTER'));
    await findByText('"PZQ" isn\'t in our dictionary.');

    await fireEvent.press(getByTestId('clear-guess-btn'));
    expect(getByLabelText('Letter 1: P, revealed')).toBeTruthy();
    expect(getByLabelText('Letter 2: blank, active')).toBeTruthy();
    expect(queryByTestId('clear-guess-btn')).toBeNull();
  });

  it('rejects profane usernames in Practice mode NameModal', async () => {
    await AsyncStorage.clear();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ word: 'planet' }),
    }) as any;

    const { findByTestId, findByText, getByPlaceholderText, getByText } = await render(
      <PracticeScreen />
    );
    await findByText('6 letters. Starts with "P"');

    await fireEvent.press(getByText('Setup Name'));
    await fireEvent.changeText(getByPlaceholderText('Enter Name (max 12 chars)'), 'b1tch');
    await fireEvent.press(getByText('SAVE'));

    expect(await findByTestId('name-modal-error')).toBeTruthy();
    expect(getByText(PROFANITY_ERROR_MESSAGE)).toBeTruthy();
    expect(await AsyncStorage.getItem(LAST_FROG_NAME_KEY)).toBeNull();
  });
});
