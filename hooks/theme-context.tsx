import { createContext, useContext } from 'react';

import { isChristmasSeason } from '@/constants/seasonal-theme';
import { Palettes, type AppPalette } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_PREFERENCE_KEY = 'word_frog_theme_preference';

export interface ThemeContextValue {
  preference: ThemePreference;
  scheme: 'light' | 'dark';
  palette: AppPalette;
  isChristmas: boolean;
  setPreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  const systemScheme = useColorScheme();

  if (ctx) {
    return ctx;
  }

  // Graceful fallback when components render standalone (e.g. unit tests)
  const fallbackScheme: 'light' | 'dark' = systemScheme === 'dark' ? 'dark' : 'light';
  return {
    preference: 'system',
    scheme: fallbackScheme,
    palette: Palettes[fallbackScheme],
    isChristmas: isChristmasSeason(),
    setPreference: () => {},
    toggleTheme: () => {},
  };
}
