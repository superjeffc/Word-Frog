import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

import { Palettes } from '@/constants/theme';
import {
  THEME_PREFERENCE_KEY,
  ThemeContext,
  type ThemeContextValue,
  type ThemePreference,
} from '@/hooks/theme-context';
import { useChristmasSeason } from '@/hooks/use-christmas-season';
import { useColorScheme } from '@/hooks/use-color-scheme';

export function ThemePreferenceProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const isChristmas = useChristmasSeason();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_PREFERENCE_KEY)
      .then((stored) => {
        if (!active) return;
        if (stored === 'light' || stored === 'dark' || stored === 'system') {
          setPreferenceState(stored);
        }
      })
      .catch(() => {
        // Ignore storage read errors
      });
    return () => {
      active = false;
    };
  }, []);

  const scheme: 'light' | 'dark' =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    AsyncStorage.setItem(THEME_PREFERENCE_KEY, next).catch(() => {
      // Ignore storage write errors
    });
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemePreference = scheme === 'dark' ? 'light' : 'dark';
    setPreference(next);
  }, [scheme, setPreference]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      scheme,
      palette: Palettes[scheme],
      isChristmas,
      setPreference,
      toggleTheme,
    }),
    [preference, scheme, isChristmas, setPreference, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
