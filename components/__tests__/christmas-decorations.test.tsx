import React from 'react';
import { Platform } from 'react-native';
import { act, render } from '@testing-library/react-native';

import { ChristmasLights } from '@/components/christmas-lights';
import { FrogMascot } from '@/components/frog-mascot';
import { ThemePreferenceProvider } from '@/hooks/theme-provider';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

describe('Christmas seasonal decorations', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('shows the fairy lights and frog Santa hat during December 2026', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 12, 12, 0, 0));

    const { getByTestId, unmount } = await render(
      <ThemePreferenceProvider>
        <ChristmasLights />
        <FrogMascot variant="head" size={60} />
      </ThemePreferenceProvider>
    );

    expect(getByTestId('christmas-lights', { includeHiddenElements: true })).toBeTruthy();
    expect(getByTestId('christmas-santa-hat', { includeHiddenElements: true })).toBeTruthy();
    await unmount();
  });

  it('hides the fairy lights and frog Santa hat starting January 1, 2027', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2027, 0, 1, 0, 0, 1));

    const { queryByTestId, unmount } = await render(
      <ThemePreferenceProvider>
        <ChristmasLights />
        <FrogMascot variant="full" size={40} />
      </ThemePreferenceProvider>
    );

    expect(queryByTestId('christmas-lights', { includeHiddenElements: true })).toBeNull();
    expect(queryByTestId('christmas-santa-hat', { includeHiddenElements: true })).toBeNull();
    await unmount();
  });

  it('automatically removes the decorations after crossing local midnight into January 2027', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 31, 23, 59, 55));

    const { getByTestId, queryByTestId, unmount } = await render(
      <ThemePreferenceProvider>
        <ChristmasLights />
        <FrogMascot variant="head" size={48} />
      </ThemePreferenceProvider>
    );

    expect(getByTestId('christmas-lights', { includeHiddenElements: true })).toBeTruthy();
    expect(getByTestId('christmas-santa-hat', { includeHiddenElements: true })).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(6500);
    });

    expect(queryByTestId('christmas-lights', { includeHiddenElements: true })).toBeNull();
    expect(queryByTestId('christmas-santa-hat', { includeHiddenElements: true })).toBeNull();
    await unmount();
  });

  it('activates cleanly on web after mount without throwing when window/document events exist', async () => {
    const originalOS = Platform.OS;
    const originalDocument = (global as any).document;
    const originalWindow = (global as any).window;
    const docListeners: Record<string, (() => void)[]> = {};

    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 24, 18, 0, 0));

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
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    };

    try {
      const { getByTestId, queryByTestId, unmount } = await render(
        <ThemePreferenceProvider>
          <ChristmasLights />
          <FrogMascot variant="head" size={48} />
        </ThemePreferenceProvider>
      );

      expect(getByTestId('christmas-lights', { includeHiddenElements: true })).toBeTruthy();
      expect(getByTestId('christmas-santa-hat', { includeHiddenElements: true })).toBeTruthy();

      // Simulate returning to the web tab in January
      jest.setSystemTime(new Date(2027, 0, 1, 9, 0, 0));
      await act(async () => {
        (docListeners['visibilitychange'] || []).forEach((cb) => cb());
      });

      expect(queryByTestId('christmas-lights', { includeHiddenElements: true })).toBeNull();
      expect(queryByTestId('christmas-santa-hat', { includeHiddenElements: true })).toBeNull();
      await unmount();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
      (global as any).document = originalDocument;
      (global as any).window = originalWindow;
    }
  });
});
