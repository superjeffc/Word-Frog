import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import {
  getMsUntilNextLocalMidnight,
  isChristmasSeason,
} from '@/constants/seasonal-theme';

/**
 * Tracks whether the temporary December 2026 Christmas decoration is active.
 *
 * On web (static SSG output), starts as `false` during SSR and initial client
 * hydration to prevent React hydration mismatches across dates/timezones, then
 * resolves on mount. Re-checks on local midnight rollover and app/tab resume
 * so decorations automatically disappear once January begins.
 */
export function useChristmasSeason(): boolean {
  const [isActive, setIsActive] = useState<boolean>(() =>
    Platform.OS === 'web' ? false : isChristmasSeason()
  );

  useEffect(() => {
    let midnightTimer: ReturnType<typeof setTimeout> | null = null;

    const clearTimer = () => {
      if (midnightTimer !== null) {
        clearTimeout(midnightTimer);
        midnightTimer = null;
      }
    };

    const syncSeason = () => {
      const now = new Date();
      const activeNow = isChristmasSeason(now);
      setIsActive(activeNow);
      clearTimer();

      if (activeNow) {
        midnightTimer = setTimeout(syncSeason, getMsUntilNextLocalMidnight(now));
      }
    };

    syncSeason();

    if (Platform.OS === 'web') {
      const handleVisibilityOrFocus = () => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          syncSeason();
        }
      };

      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', handleVisibilityOrFocus);
      }
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('focus', handleVisibilityOrFocus);
        window.addEventListener('pageshow', handleVisibilityOrFocus);
      }

      return () => {
        clearTimer();
        if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
          document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
        }
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
          window.removeEventListener('focus', handleVisibilityOrFocus);
          window.removeEventListener('pageshow', handleVisibilityOrFocus);
        }
      };
    }

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        syncSeason();
      }
    });

    return () => {
      clearTimer();
      subscription.remove();
    };
  }, []);

  return isActive;
}
