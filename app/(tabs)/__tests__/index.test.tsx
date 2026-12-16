import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { AppState, Linking, Platform, type AppStateStatus } from 'react-native';

import { CAT_CREW_APP_URL, YUT_APP_URL } from '@/components/game/more-games-promo';

import {
  hasIdentitySolvedDate,
  LAST_FROG_NAME_KEY,
  PROFANITY_ERROR_MESSAGE,
} from '@/constants/player-identity';
import App from '../index';

let mockFocusEffectCallback: (() => void | (() => void)) | null = null;
let mockFocusEffectCleanup: (() => void) | null = null;
let mockIsTabFocused = true;

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
  useFocusEffect: (cb: () => void | (() => void)) => {
    const ReactModule = jest.requireActual<typeof import('react')>('react');
    ReactModule.useEffect(() => {
      mockFocusEffectCallback = cb;
      if (mockIsTabFocused) {
        const cleanup = cb();
        mockFocusEffectCleanup = typeof cleanup === 'function' ? cleanup : null;
      }
      return () => {
        if (mockFocusEffectCleanup) {
          mockFocusEffectCleanup();
          mockFocusEffectCleanup = null;
        }
        mockFocusEffectCallback = null;
      };
    }, [cb]);
  },
}));

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => '11111111-1111-1111-1111-111111111111'),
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

describe('Daily Puzzle Screen (index) daily reset refresh', () => {
  let originalFetch: typeof global.fetch;
  let currentDate = '2026-11-28';
  let appStateListeners: ((state: AppStateStatus) => void)[];

  const blurTab = async () => {
    await act(async () => {
      mockIsTabFocused = false;
      if (mockFocusEffectCleanup) {
        mockFocusEffectCleanup();
        mockFocusEffectCleanup = null;
      }
    });
  };

  const focusTab = async () => {
    await act(async () => {
      mockIsTabFocused = true;
      if (mockFocusEffectCallback) {
        const cleanup = mockFocusEffectCallback();
        mockFocusEffectCleanup = typeof cleanup === 'function' ? cleanup : null;
      }
    });
  };

  const emitAppState = async (nextState: AppStateStatus) => {
    await act(async () => {
      for (const listener of [...appStateListeners]) {
        listener(nextState);
      }
    });
  };

  const createMockFetch = (options: {
    wordsByDate: Record<string, string | Error>;
    validWords?: string[];
    leaderboardByDate?: Record<string, { username: string; score: number }[]>;
    onSubmit?: (body: any) => void;
  }) => {
    return jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('/version.json')) {
        return {
          ok: true,
          json: async () => ({ version: '0.0.0' }),
        };
      }

      if (url.includes('/getword?date=')) {
        const date = new URL(url).searchParams.get('date') ?? '';
        const wordOrError = options.wordsByDate[date];
        if (wordOrError instanceof Error) {
          throw wordOrError;
        }
        if (!wordOrError) {
          return { ok: false, status: 500, json: async () => ({}) };
        }
        return {
          ok: true,
          json: async () => ({ word: wordOrError }),
        };
      }

      if (url.includes('/leaderboard?date=')) {
        const date = new URL(url).searchParams.get('date') ?? '';
        return {
          ok: true,
          json: async () => ({ players: options.leaderboardByDate?.[date] ?? [] }),
        };
      }

      if (url.includes('/validate')) {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        const valid = options.validWords?.includes(body.word) ?? true;
        return {
          ok: true,
          json: async () => ({ valid }),
        };
      }

      if (url.includes('/submit')) {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        options.onSubmit?.(body);
        return {
          ok: true,
          status: 201,
          json: async () => ({ success: true }),
        };
      }

      return { ok: false, status: 404, json: async () => ({}) };
    });
  };

  beforeEach(async () => {
    originalFetch = global.fetch;
    currentDate = '2026-11-28';
    mockIsTabFocused = true;
    mockFocusEffectCallback = null;
    mockFocusEffectCleanup = null;
    appStateListeners = [];

    await AsyncStorage.clear();

    jest.spyOn(Date.prototype, 'toLocaleDateString').mockImplementation(() => currentDate);
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      appStateListeners.push(handler);
      return {
        remove: () => {
          appStateListeners = appStateListeners.filter((item) => item !== handler);
        },
      } as any;
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('does not refetch or reset game progress when refocusing on the same day', async () => {
    await AsyncStorage.setItem('last_frog_name', 'Alice#ABC123');
    const mockFetch = createMockFetch({
      wordsByDate: { '2026-11-28': 'frog' },
      validWords: ['FUN'],
    });
    global.fetch = mockFetch as any;

    const { findByText, getByText } = await render(<App />);
    await findByText('4 letters. Starts with "F"');

    // Submit one valid guess ("FUN") to advance the game
    await fireEvent.press(getByText('U'));
    await fireEvent.press(getByText('N'));
    await fireEvent.press(getByText('ENTER'));

    await findByText('Nice! Next letter: R');
    expect(getByText('FUN')).toBeTruthy();

    const getWordCallsBefore = mockFetch.mock.calls.filter(([url]) =>
      String(url).includes('/getword')
    ).length;
    expect(getWordCallsBefore).toBe(1);

    // Switch away and return on the same day
    await blurTab();
    await focusTab();

    const getWordCallsAfter = mockFetch.mock.calls.filter(([url]) =>
      String(url).includes('/getword')
    ).length;
    expect(getWordCallsAfter).toBe(1);
    expect(getByText('Nice! Next letter: R')).toBeTruthy();
    expect(getByText('FUN')).toBeTruthy();
  });

  it('refreshes from already-solved state when returning to the tab on a new day', async () => {
    await AsyncStorage.setItem('last_frog_name', 'Alice#ABC123');
    await AsyncStorage.setItem('last_solved_date', '2026-11-28');
    const mockFetch = createMockFetch({
      wordsByDate: {
        '2026-11-28': 'frog',
        '2026-11-29': 'planet',
      },
    });
    global.fetch = mockFetch as any;

    const { findByText, queryByText } = await render(<App />);
    await findByText("You have already solved today's puzzle!");

    // Midnight rollover while user is on another tab, then switch back to Home
    await blurTab();
    currentDate = '2026-11-29';
    await focusTab();

    await findByText('6 letters. Starts with "P"');
    expect(queryByText("You have already solved today's puzzle!")).toBeNull();
    expect(
      mockFetch.mock.calls.some(([url]) => String(url).includes('/getword?date=2026-11-29'))
    ).toBe(true);
  });

  it('auto-refreshes an in-progress puzzle and resets game state on a new day', async () => {
    await AsyncStorage.setItem('last_frog_name', 'Alice#ABC123');
    const mockFetch = createMockFetch({
      wordsByDate: {
        '2026-11-28': 'frog',
        '2026-11-29': 'planet',
      },
      validWords: ['FUN'],
    });
    global.fetch = mockFetch as any;

    const { findByText, getByText, queryByText } = await render(<App />);
    await findByText('4 letters. Starts with "F"');

    // Make progress on day 1
    await fireEvent.press(getByText('U'));
    await fireEvent.press(getByText('N'));
    await fireEvent.press(getByText('ENTER'));
    await findByText('Nice! Next letter: R');
    expect(getByText('FUN')).toBeTruthy();

    // Rollover to day 2 and refocus tab
    await blurTab();
    currentDate = '2026-11-29';
    await focusTab();

    await findByText('6 letters. Starts with "P"');
    expect(queryByText('FUN')).toBeNull();
    expect(queryByText('Words Used:')).toBeNull();
    expect(getByText(/Turn: 1 \|/)).toBeTruthy();
  });

  it('refreshes when the app returns to foreground while already on the Home tab (and ignores background AppState when unfocused)', async () => {
    await AsyncStorage.setItem('last_frog_name', 'Alice#ABC123');
    const mockFetch = createMockFetch({
      wordsByDate: {
        '2026-11-28': 'frog',
        '2026-11-29': 'planet',
      },
    });
    global.fetch = mockFetch as any;

    const { findByText } = await render(<App />);
    await findByText('4 letters. Starts with "F"');

    // While blurred (user is on another tab), foregrounding the app should not refresh Home early
    await blurTab();
    currentDate = '2026-11-29';
    await emitAppState('active');
    expect(
      mockFetch.mock.calls.some(([url]) => String(url).includes('/getword?date=2026-11-29'))
    ).toBe(false);

    // Focus Home again on day 1 date first so we can test AppState refresh while focused
    currentDate = '2026-11-28';
    await focusTab();
    expect(
      mockFetch.mock.calls.some(([url]) => String(url).includes('/getword?date=2026-11-29'))
    ).toBe(false);

    // Advance date while Home stays focused, then bring app to active
    currentDate = '2026-11-29';
    await emitAppState('active');

    await findByText('6 letters. Starts with "P"');
  });

  it('refreshes on web visibilitychange when returning to a visible tab on a new day', async () => {
    const originalOS = Platform.OS;
    const originalDocument = (global as any).document;
    const originalWindow = (global as any).window;

    const docListeners: Record<string, (() => void)[]> = {};
    const winListeners: Record<string, (() => void)[]> = {};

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
      addEventListener: jest.fn((event: string, cb: () => void) => {
        winListeners[event] = [...(winListeners[event] || []), cb];
      }),
      removeEventListener: jest.fn((event: string, cb: () => void) => {
        winListeners[event] = (winListeners[event] || []).filter((item) => item !== cb);
      }),
    };

    try {
      await AsyncStorage.setItem('last_frog_name', 'Alice#ABC123');
      const mockFetch = createMockFetch({
        wordsByDate: {
          '2026-11-28': 'frog',
          '2026-11-29': 'planet',
          '2026-11-30': 'garden',
        },
      });
      global.fetch = mockFetch as any;

      const { findByText, unmount } = await render(<App />);
      await findByText('4 letters. Starts with "F"');

      // Tab hidden -> date changes -> tab becomes visible again
      currentDate = '2026-11-29';
      (global as any).document.visibilityState = 'hidden';
      await act(async () => {
        (docListeners['visibilitychange'] || []).forEach((cb) => cb());
      });
      expect(
        mockFetch.mock.calls.some(([url]) => String(url).includes('/getword?date=2026-11-29'))
      ).toBe(false);

      (global as any).document.visibilityState = 'visible';
      await act(async () => {
        (docListeners['visibilitychange'] || []).forEach((cb) => cb());
      });

      await findByText('6 letters. Starts with "P"');

      // Window regains focus on another new day while already visible
      currentDate = '2026-11-30';
      await act(async () => {
        (winListeners['focus'] || []).forEach((cb) => cb());
      });

      await findByText('6 letters. Starts with "G"');

      await unmount();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
      (global as any).document = originalDocument;
      (global as any).window = originalWindow;
    }
  });

  it('keeps the existing puzzle and retries on next focus if rollover fetch fails', async () => {
    await AsyncStorage.setItem('last_frog_name', 'Alice#ABC123');
    let day2ShouldFail = true;
    const mockFetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/version.json')) {
        return { ok: true, json: async () => ({ version: '0.0.0' }) };
      }
      if (url.includes('/getword?date=2026-11-28')) {
        return { ok: true, json: async () => ({ word: 'frog' }) };
      }
      if (url.includes('/getword?date=2026-11-29')) {
        if (day2ShouldFail) {
          throw new Error('Offline');
        }
        return { ok: true, json: async () => ({ word: 'planet' }) };
      }
      if (url.includes('/leaderboard?date=')) {
        return { ok: true, json: async () => ({ players: [] }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    global.fetch = mockFetch as any;

    const { findByText } = await render(<App />);
    await findByText('4 letters. Starts with "F"');

    // First rollover attempt fails offline -> previous puzzle remains intact
    await blurTab();
    currentDate = '2026-11-29';
    await focusTab();

    await findByText('4 letters. Starts with "F"');

    // Next focus once back online succeeds
    day2ShouldFail = false;
    await blurTab();
    await focusTab();

    await findByText('6 letters. Starts with "P"');
  });

  it('pins leaderboard submission and solved status to the loaded puzzle date if solved after midnight without refocusing', async () => {
    await AsyncStorage.setItem('last_frog_name', 'Alice#ABC123');
    const submittedPayloads: any[] = [];
    const mockFetch = createMockFetch({
      wordsByDate: {
        '2026-11-28': 'frog',
        '2026-11-29': 'planet',
      },
      onSubmit: (body) => submittedPayloads.push(body),
    });
    global.fetch = mockFetch as any;

    const { findByText, getByText } = await render(<App />);
    await findByText('4 letters. Starts with "F"');

    // Midnight passes while player stays uninterrupted on the Home screen and finishes yesterday's word
    currentDate = '2026-11-29';
    await fireEvent.press(getByText('R'));
    await fireEvent.press(getByText('O'));
    await fireEvent.press(getByText('G'));
    await fireEvent.press(getByText('ENTER'));

    await waitFor(() => {
      expect(submittedPayloads.length).toBe(1);
    });

    expect(submittedPayloads[0].date).toBe('2026-11-28');
    expect(submittedPayloads[0].turns).toBe(1);
    expect(submittedPayloads[0].hints).toBe(0);
    expect(typeof submittedPayloads[0].elapsed_seconds).toBe('number');
    expect(await hasIdentitySolvedDate('Alice#ABC123', '2026-11-28')).toBe(true);
    expect(await hasIdentitySolvedDate('Alice#ABC123', '2026-11-29')).toBe(false);

    // Next time they switch back to Home, today's fresh puzzle loads (not locked out!)
    await blurTab();
    await focusTab();

    await findByText('6 letters. Starts with "P"');
  });

  it('preserves exact player tag and solved status when deleting and recreating the same name locally', async () => {
    await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Jeff#AB12CD');
    const submittedPayloads: any[] = [];
    const mockFetch = createMockFetch({
      wordsByDate: { '2026-11-28': 'frog' },
      leaderboardByDate: {
        '2026-11-28': [],
      },
      onSubmit: (body) => submittedPayloads.push(body),
    });
    global.fetch = mockFetch as any;

    const { findByText, getByPlaceholderText, getByText } = await render(<App />);
    await findByText('4 letters. Starts with "F"');

    // Solve as Jeff#AB12CD
    await fireEvent.press(getByText('R'));
    await fireEvent.press(getByText('O'));
    await fireEvent.press(getByText('G'));
    await fireEvent.press(getByText('ENTER'));

    await waitFor(() => {
      expect(submittedPayloads.length).toBe(1);
    });
    expect(submittedPayloads[0].username).toBe('Jeff#AB12CD');

    // Delete name via "Not you?" -> confirm in-app modal
    await fireEvent.press(getByText('Not you?'));
    await fireEvent.press(await findByText('Change'));
    await findByText('No name set');
    expect(await AsyncStorage.getItem(LAST_FROG_NAME_KEY)).toBeNull();

    // Recreate "Jeff" via "Setup Name"
    await fireEvent.press(getByText('Setup Name'));
    await fireEvent.changeText(getByPlaceholderText('Enter Name (max 12 chars)'), 'Jeff');
    await fireEvent.press(getByText('SAVE'));

    await findByText("You have already solved today's puzzle!");
    // Exact original Jeff#AB12CD ID is restored so leaderboard stays tied to this player
    expect(await AsyncStorage.getItem(LAST_FROG_NAME_KEY)).toBe('Jeff#AB12CD');
  });

  it('does not lock out another Jeff on a different device when a different Jeff#TAG is on the leaderboard', async () => {
    await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Jeff#LOCAL2');
    const mockFetch = createMockFetch({
      wordsByDate: { '2026-11-28': 'frog' },
      leaderboardByDate: {
        '2026-11-28': [
          { username: 'Jeff#OTHER1', score: 309.5 },
          { username: 'Jeff', score: 205.0 },
        ],
      },
    });
    global.fetch = mockFetch as any;

    const { findByText, queryByText } = await render(<App />);
    await findByText('4 letters. Starts with "F"');

    // Wait for background leaderboard verification to complete
    await waitFor(() => {
      expect(
        mockFetch.mock.calls.some(([url]) => String(url).includes('/leaderboard?date=2026-11-28'))
      ).toBe(true);
    });

    // Give background check a tick to settle and verify this Jeff is NOT falsely marked as solved
    await act(async () => {
      await Promise.resolve();
    });
    expect(queryByText("You have already solved today's puzzle!")).toBeNull();
    expect(await hasIdentitySolvedDate('Jeff#LOCAL2', '2026-11-28')).toBe(false);
  });

  it('detects already-solved status from the server when the exact name#TAG matches', async () => {
    await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Jeff#SAME01');
    const mockFetch = createMockFetch({
      wordsByDate: { '2026-11-28': 'frog' },
      leaderboardByDate: {
        '2026-11-28': [{ username: 'Jeff#SAME01', score: 309.5 }],
      },
    });
    global.fetch = mockFetch as any;

    const { findByText } = await render(<App />);
    await findByText("You have already solved today's puzzle!");
    expect(await hasIdentitySolvedDate('Jeff#SAME01', '2026-11-28')).toBe(true);
  });

  it('persists and restores in-progress daily puzzle progress across remounts', async () => {
    await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Alice#ABC123');
    const mockFetch = createMockFetch({
      wordsByDate: { '2026-11-28': 'frog' },
      validWords: ['FUN'],
    });
    global.fetch = mockFetch as any;

    const firstRender = await render(<App />);
    await firstRender.findByText('4 letters. Starts with "F"');

    await fireEvent.press(firstRender.getByText('U'));
    await fireEvent.press(firstRender.getByText('N'));
    await fireEvent.press(firstRender.getByText('ENTER'));
    await firstRender.findByText('Nice! Next letter: R');
    await firstRender.unmount();

    // Remount on the same day -> progress is restored instead of reset
    const secondRender = await render(<App />);
    await secondRender.findByText('Welcome back! Prefix: "FR"');
    expect(secondRender.getByText('FUN')).toBeTruthy();
    expect(secondRender.getByText(/Turn: 2 \|/)).toBeTruthy();
  });

  it('shows an error card with TRY AGAIN when initial daily fetch fails and recovers on retry', async () => {
    await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Alice#ABC123');
    let shouldFail = true;
    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/version.json')) {
        return { ok: true, json: async () => ({ version: '0.0.0' }) };
      }
      if (url.includes('/getword?date=')) {
        if (shouldFail) throw new Error('Offline');
        return { ok: true, json: async () => ({ word: 'frog' }) };
      }
      if (url.includes('/leaderboard?date=')) {
        return { ok: true, json: async () => ({ players: [] }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    }) as any;

    const { findByTestId, findByText, getByText } = await render(<App />);
    await findByTestId('daily-load-error');

    shouldFail = false;
    await fireEvent.press(getByText('TRY AGAIN'));
    await findByText('4 letters. Starts with "F"');
  });

  it('keeps typed letters in place on dictionary rejection so a typo can be fixed with backspace', async () => {
    await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Alice#ABC123');
    const mockFetch = createMockFetch({
      wordsByDate: { '2026-11-28': 'frog' },
      validWords: ['FUN'],
    });
    global.fetch = mockFetch as any;

    const { findByText, getByLabelText, getByText } = await render(<App />);
    await findByText('4 letters. Starts with "F"');

    // Type "FUX" (not in dictionary)
    await fireEvent.press(getByText('U'));
    await fireEvent.press(getByText('X'));
    await fireEvent.press(getByText('ENTER'));

    await findByText('"FUX" isn\'t in our dictionary.');
    // Typed letters remain so one backspace + 'N' fixes it to "FUN"
    expect(getByLabelText('Letter 3: X, typed')).toBeTruthy();

    await fireEvent.press(getByLabelText('Backspace'));
    await fireEvent.press(getByText('N'));
    await fireEvent.press(getByText('ENTER'));
    await findByText('Nice! Next letter: R');
  });

  it('shows a CLEAR button for typed/incorrect guesses that clears typed letters while keeping the revealed prefix', async () => {
    await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Alice#ABC123');
    const mockFetch = createMockFetch({
      wordsByDate: { '2026-11-28': 'frog' },
      validWords: ['FUN'],
    });
    global.fetch = mockFetch as any;

    const { findByText, getByLabelText, getByTestId, getByText, queryByTestId } = await render(
      <App />
    );
    await findByText('4 letters. Starts with "F"');
    expect(getByTestId('keyboard-dock')).toBeTruthy();
    expect(queryByTestId('clear-guess-btn')).toBeNull();

    // Submit an invalid guess ("FUX")
    await fireEvent.press(getByText('U'));
    await fireEvent.press(getByText('X'));
    await fireEvent.press(getByText('ENTER'));

    await findByText('"FUX" isn\'t in our dictionary.');
    expect(getByTestId('clear-guess-btn')).toBeTruthy();

    // Tap CLEAR -> clears "UX", keeps revealed "F", hides CLEAR, and resets error message
    await fireEvent.press(getByTestId('clear-guess-btn'));
    expect(getByLabelText('Letter 1: F, revealed')).toBeTruthy();
    expect(getByLabelText('Letter 2: blank, active')).toBeTruthy();
    expect(queryByTestId('clear-guess-btn')).toBeNull();
    await findByText('4 letters. Starts with "F"');
  });

  it('allows reopening How to Play from the header button and shows semver update banner for 1.1.10', async () => {
    await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Alice#ABC123');
    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/version.json')) {
        return { ok: true, json: async () => ({ version: '1.1.10' }) };
      }
      if (url.includes('/getword?date=')) {
        return { ok: true, json: async () => ({ word: 'frog' }) };
      }
      if (url.includes('/leaderboard?date=')) {
        return { ok: true, json: async () => ({ players: [] }) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    }) as any;

    const { findByText, getByTestId } = await render(<App />);
    await findByText('4 letters. Starts with "F"');
    await findByText('Update available (v1.1.10)');

    await fireEvent.press(getByTestId('header-rules-btn'));
    await findByText('How to Play');
    await fireEvent.press(getByTestId('rules-modal-close-btn'));
  });

  it('does not hijack Cmd/Ctrl browser shortcuts on web physical keyboard', async () => {
    const originalOS = Platform.OS;
    const originalDocument = (global as any).document;
    const originalWindow = (global as any).window;
    const winListeners: Record<string, ((e: any) => void)[]> = {};

    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    (global as any).document = {
      visibilityState: 'visible',
      activeElement: { tagName: 'BODY' },
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    };
    (global as any).window = {
      addEventListener: jest.fn((event: string, cb: (e: any) => void) => {
        winListeners[event] = [...(winListeners[event] || []), cb];
      }),
      removeEventListener: jest.fn((event: string, cb: (e: any) => void) => {
        winListeners[event] = (winListeners[event] || []).filter((item) => item !== cb);
      }),
    };

    try {
      await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Alice#ABC123');
      global.fetch = createMockFetch({
        wordsByDate: { '2026-11-28': 'frog' },
      }) as any;

      const { findByText, queryByLabelText, unmount } = await render(<App />);
      await findByText('4 letters. Starts with "F"');

      const preventDefault = jest.fn();
      await act(async () => {
        (winListeners['keydown'] || []).forEach((cb) =>
          cb({ key: 'r', metaKey: true, ctrlKey: false, altKey: false, preventDefault })
        );
      });

      expect(preventDefault).not.toHaveBeenCalled();
      expect(queryByLabelText('Letter 2: R, typed')).toBeNull();
      await unmount();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
      (global as any).document = originalDocument;
      (global as any).window = originalWindow;
    }
  });

  it('auto-reloads a stale web/PWA session on day rollover when a newer Expo bundle is deployed', async () => {
    const originalOS = Platform.OS;
    const originalDocument = (global as any).document;
    const originalWindow = (global as any).window;
    const originalSessionStorage = (global as any).sessionStorage;

    const docListeners: Record<string, (() => void)[]> = {};
    const reloadMock = jest.fn();
    const sessionStore: Record<string, string> = {};
    let remoteEntryScript = '/_expo/static/js/web/entry-oldhash111.js';

    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    (global as any).document = {
      visibilityState: 'visible',
      querySelectorAll: jest.fn(() => [
        { getAttribute: () => '/_expo/static/js/web/entry-oldhash111.js' },
      ]),
      addEventListener: jest.fn((event: string, cb: () => void) => {
        docListeners[event] = [...(docListeners[event] || []), cb];
      }),
      removeEventListener: jest.fn((event: string, cb: () => void) => {
        docListeners[event] = (docListeners[event] || []).filter((item) => item !== cb);
      }),
    };
    (global as any).window = {
      location: { origin: 'https://wordfrog.superjeffc.com', reload: reloadMock },
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    };
    (global as any).sessionStorage = {
      getItem: jest.fn((k: string) => sessionStore[k] ?? null),
      setItem: jest.fn((k: string, v: string) => {
        sessionStore[k] = v;
      }),
    };

    try {
      await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Alice#ABC123');
      global.fetch = jest.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith('/?t=')) {
          return {
            ok: true,
            text: async () => `<script defer src="${remoteEntryScript}"></script>`,
          };
        }
        if (url.includes('/version.json')) {
          return { ok: true, json: async () => ({ version: '1.0.9', webVersion: '1.1.0' }) };
        }
        if (url.includes('/getword?date=')) {
          const date = new URL(url).searchParams.get('date');
          return { ok: true, json: async () => ({ word: date === '2026-11-28' ? 'water' : 'planet' }) };
        }
        if (url.includes('/leaderboard?date=')) {
          return { ok: true, json: async () => ({ players: [] }) };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      }) as any;

      const { findByText, unmount } = await render(<App />);
      await findByText('5 letters. Starts with "W"');
      expect(reloadMock).not.toHaveBeenCalled();

      // New deploy ships overnight, then user wakes suspended PWA on the next morning
      remoteEntryScript = '/_expo/static/js/web/entry-newhash222.js';
      currentDate = '2026-11-29';
      await act(async () => {
        (docListeners['visibilitychange'] || []).forEach((cb) => cb());
      });

      await waitFor(() => {
        expect(reloadMock).toHaveBeenCalledTimes(1);
      });

      await unmount();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
      (global as any).document = originalDocument;
      (global as any).window = originalWindow;
      (global as any).sessionStorage = originalSessionStorage;
    }
  });

  it('shows New version available banner on web when a newer bundle is live on initial load without forcing reload', async () => {
    const originalOS = Platform.OS;
    const originalDocument = (global as any).document;
    const originalWindow = (global as any).window;
    const reloadMock = jest.fn();

    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    (global as any).document = {
      visibilityState: 'visible',
      querySelectorAll: jest.fn(() => [
        { getAttribute: () => '/_expo/static/js/web/entry-oldhash111.js' },
      ]),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    };
    (global as any).window = {
      location: { origin: 'https://wordfrog.superjeffc.com', reload: reloadMock },
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    };

    try {
      await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Alice#ABC123');
      global.fetch = jest.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith('/?t=')) {
          return {
            ok: true,
            text: async () =>
              '<script defer src="/_expo/static/js/web/entry-newhash222.js"></script>',
          };
        }
        if (url.includes('/version.json')) {
          return { ok: true, json: async () => ({ version: '1.0.9', webVersion: '1.1.0' }) };
        }
        if (url.includes('/getword?date=')) {
          return { ok: true, json: async () => ({ word: 'water' }) };
        }
        if (url.includes('/leaderboard?date=')) {
          return { ok: true, json: async () => ({ players: [] }) };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      }) as any;

      const { findByText, unmount } = await render(<App />);
      await findByText('New version available');
      expect(reloadMock).not.toHaveBeenCalled();

      await unmount();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
      (global as any).document = originalDocument;
      (global as any).window = originalWindow;
    }
  });

  it('rejects profane usernames in NameModal before accepting them', async () => {
    const mockFetch = createMockFetch({
      wordsByDate: { '2026-11-28': 'frog' },
    });
    global.fetch = mockFetch as any;

    const { findByTestId, findByText, getByPlaceholderText, getByTestId, getByText } =
      await render(<App />);
    await findByText('4 letters. Starts with "F"');
    // Close initial rules modal
    await fireEvent.press(getByTestId('rules-modal-close-btn'));

    await fireEvent.press(getByText('Setup Name'));
    await fireEvent.changeText(getByPlaceholderText('Enter Name (max 12 chars)'), 'Sh1tHead');
    await fireEvent.press(getByText('SAVE'));

    expect(await findByTestId('name-modal-error')).toBeTruthy();
    expect(getByText(PROFANITY_ERROR_MESSAGE)).toBeTruthy();
    expect(await AsyncStorage.getItem(LAST_FROG_NAME_KEY)).toBeNull();

    // Changing to a clean name succeeds
    await fireEvent.changeText(getByPlaceholderText('Enter Name (max 12 chars)'), 'Cassie');
    await fireEvent.press(getByText('SAVE'));

    await waitFor(async () => {
      expect(await AsyncStorage.getItem(LAST_FROG_NAME_KEY)).toMatch(/^Cassie#[A-Z0-9]{6}$/);
    });
  });

  it('rejects profane usernames on the win-screen leaderboard form before calling /submit', async () => {
    const submittedPayloads: any[] = [];
    const mockFetch = createMockFetch({
      wordsByDate: { '2026-11-28': 'frog' },
      onSubmit: (body) => submittedPayloads.push(body),
    });
    global.fetch = mockFetch as any;

    const { findByTestId, findByText, getByPlaceholderText, getByTestId, getByText } =
      await render(<App />);
    await findByText('4 letters. Starts with "F"');
    await fireEvent.press(getByTestId('rules-modal-close-btn'));

    // Solve the word without a saved name (triggers 1 anonymous UUID autoSubmitScore)
    await fireEvent.press(getByText('R'));
    await fireEvent.press(getByText('O'));
    await fireEvent.press(getByText('G'));
    await fireEvent.press(getByText('ENTER'));

    await findByText('SUBMIT SCORE');
    await waitFor(() => {
      expect(submittedPayloads).toHaveLength(1);
    });

    // Attempt to submit a profane name -> blocked client-side without calling /submit
    await fireEvent.changeText(getByPlaceholderText('Enter Name for Leaderboard'), 'f.u.c.k');
    await fireEvent.press(getByText('SUBMIT SCORE'));

    expect(await findByTestId('leaderboard-name-error')).toBeTruthy();
    expect(submittedPayloads).toHaveLength(1);
    expect(await AsyncStorage.getItem(LAST_FROG_NAME_KEY)).toBeNull();

    // Switch to a clean name and submit -> calls /submit and saves name
    await fireEvent.changeText(getByPlaceholderText('Enter Name for Leaderboard'), 'Peacock');
    await fireEvent.press(getByText('SUBMIT SCORE'));

    await waitFor(() => {
      expect(submittedPayloads).toHaveLength(2);
    });
    expect(submittedPayloads[1].username).toMatch(/^Peacock#[A-Z0-9]{6}$/);
  });

  it('clears a legacy profane saved name on solve instead of auto-submitting profanity', async () => {
    await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Asshole#OLD123');
    const submittedPayloads: any[] = [];
    const mockFetch = createMockFetch({
      wordsByDate: { '2026-11-28': 'frog' },
      onSubmit: (body) => submittedPayloads.push(body),
    });
    global.fetch = mockFetch as any;

    const { findByTestId, findByText, getByText } = await render(<App />);
    await findByText('4 letters. Starts with "F"');

    await fireEvent.press(getByText('R'));
    await fireEvent.press(getByText('O'));
    await fireEvent.press(getByText('G'));
    await fireEvent.press(getByText('ENTER'));

    await findByText('SUBMIT SCORE');
    expect(await findByTestId('leaderboard-name-error')).toBeTruthy();
    await waitFor(() => {
      expect(submittedPayloads).toHaveLength(1);
    });
    // Submitted anonymously with UUID instead of the profane saved name
    expect(submittedPayloads[0].username).toBe('11111111-1111-1111-1111-111111111111');
    expect(await AsyncStorage.getItem(LAST_FROG_NAME_KEY)).toBeNull();
  });

  it('shows links to Yut and Cat Crew only after winning the daily game', async () => {
    await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Alice#ABC123');
    const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as any);
    global.fetch = createMockFetch({
      wordsByDate: { '2026-11-28': 'frog' },
    }) as any;

    const { findByTestId, findByText, getByText, queryByTestId } = await render(<App />);
    await findByText('4 letters. Starts with "F"');
    expect(queryByTestId('more-games-promo')).toBeNull();
    expect(queryByTestId('yut-promo-link')).toBeNull();
    expect(queryByTestId('cat-crew-promo-link')).toBeNull();

    // Solve today's puzzle
    await fireEvent.press(getByText('R'));
    await fireEvent.press(getByText('O'));
    await fireEvent.press(getByText('G'));
    await fireEvent.press(getByText('ENTER'));

    const yutLink = await findByTestId('yut-promo-link');
    const catCrewLink = await findByTestId('cat-crew-promo-link');
    expect(yutLink).toBeTruthy();
    expect(catCrewLink).toBeTruthy();

    await fireEvent.press(yutLink);
    expect(openUrlSpy).toHaveBeenCalledWith(YUT_APP_URL);

    await fireEvent.press(catCrewLink);
    expect(openUrlSpy).toHaveBeenCalledWith(CAT_CREW_APP_URL);
  });

  it('shows Yut and Cat Crew links on the already-solved daily screen and handles openURL failure cleanly', async () => {
    await AsyncStorage.setItem(LAST_FROG_NAME_KEY, 'Alice#ABC123');
    await AsyncStorage.setItem('last_solved_date', '2026-11-28');
    const openUrlSpy = jest
      .spyOn(Linking, 'openURL')
      .mockRejectedValueOnce(new Error('Cannot open URL'))
      .mockRejectedValueOnce(new Error('Cannot open URL'));
    global.fetch = createMockFetch({
      wordsByDate: { '2026-11-28': 'frog' },
    }) as any;

    const { findByTestId, findByText } = await render(<App />);
    await findByText("You have already solved today's puzzle!");

    const yutLink = await findByTestId('yut-promo-link');
    await fireEvent.press(yutLink);
    expect(openUrlSpy).toHaveBeenCalledWith(YUT_APP_URL);
    await findByText('Could not open Yut link.');

    const catCrewLink = await findByTestId('cat-crew-promo-link');
    await fireEvent.press(catCrewLink);
    expect(openUrlSpy).toHaveBeenCalledWith(CAT_CREW_APP_URL);
    await findByText('Could not open Cat Crew link.');
  });
});
