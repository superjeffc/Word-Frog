import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import {
  checkForNewerWebBuild,
  isChunkLoadError,
  triggerGuardedWebReload,
} from '@/constants/web-freshness';

const FRESHNESS_CHECK_THROTTLE_MS = 5 * 60 * 1000;
const LONG_BACKGROUND_MS = 60 * 1000;
const DAILY_AUTO_RELOAD_HIDDEN_MS = 5 * 60 * 1000;
const PRACTICE_AUTO_RELOAD_HIDDEN_MS = 30 * 60 * 1000;

function getNormalizedPathname(): string {
  if (typeof window === 'undefined' || !window.location?.pathname) {
    return '/';
  }
  const normalized = window.location.pathname.replace(/\/+$/, '');
  return normalized || '/';
}

function shouldAutoReloadOnResume(params: {
  pathname: string;
  isDayRollover: boolean;
  persisted: boolean;
  hiddenDurationMs: number;
}): boolean {
  const { pathname, isDayRollover, persisted, hiddenDurationMs } = params;
  if (isDayRollover || persisted) return true;
  if (pathname === '/leaderboard' || pathname === '/about') return true;
  if (pathname === '/' && hiddenDurationMs >= DAILY_AUTO_RELOAD_HIDDEN_MS) return true;
  return hiddenDurationMs >= PRACTICE_AUTO_RELOAD_HIDDEN_MS;
}

/**
 * App-wide web/PWA session guard mounted in the root layout so stale deployments
 * and failed dynamic route chunks are recovered automatically across every tab
 * (not just while the Daily tab is focused).
 */
export function useWebSessionFreshness(): void {
  const sessionDateRef = useRef<string>(new Date().toLocaleDateString('en-CA'));
  const hiddenAtRef = useRef<number | null>(null);
  const lastCheckAtRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }

    let active = true;

    const checkAndReloadIfStale = async ({
      force = false,
      persisted = false,
      hiddenDurationMs = 0,
    }: {
      force?: boolean;
      persisted?: boolean;
      hiddenDurationMs?: number;
    }) => {
      if (!active || inFlightRef.current) return;

      const today = new Date().toLocaleDateString('en-CA');
      const isDayRollover = sessionDateRef.current !== today;
      const pathname = getNormalizedPathname();

      if (
        !shouldAutoReloadOnResume({
          pathname,
          isDayRollover,
          persisted,
          hiddenDurationMs,
        })
      ) {
        return;
      }

      const now = Date.now();
      const shouldBypassThrottle =
        force || isDayRollover || persisted || hiddenDurationMs >= LONG_BACKGROUND_MS;

      if (!shouldBypassThrottle && now - lastCheckAtRef.current < FRESHNESS_CHECK_THROTTLE_MS) {
        return;
      }

      inFlightRef.current = true;
      lastCheckAtRef.current = now;

      try {
        const newerBuildSig = await checkForNewerWebBuild();
        if (!active) return;

        if (isDayRollover) {
          sessionDateRef.current = today;
        }

        if (newerBuildSig) {
          triggerGuardedWebReload(newerBuildSig);
        }
      } finally {
        inFlightRef.current = false;
      }
    };

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
        return;
      }
      if (document.visibilityState === 'visible') {
        const hiddenDurationMs = hiddenAtRef.current ? Date.now() - hiddenAtRef.current : 0;
        hiddenAtRef.current = null;
        checkAndReloadIfStale({
          force: hiddenDurationMs >= LONG_BACKGROUND_MS,
          persisted: false,
          hiddenDurationMs,
        });
      }
    };

    const handlePageShow = (event?: Event) => {
      const persisted = Boolean((event as { persisted?: boolean } | undefined)?.persisted);
      const hiddenDurationMs = hiddenAtRef.current ? Date.now() - hiddenAtRef.current : 0;
      hiddenAtRef.current = null;
      checkAndReloadIfStale({
        force: persisted,
        persisted,
        hiddenDurationMs,
      });
    };

    const handleFocusOrOnline = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      const hiddenDurationMs = hiddenAtRef.current ? Date.now() - hiddenAtRef.current : 0;
      hiddenAtRef.current = null;
      checkAndReloadIfStale({
        force: false,
        persisted: false,
        hiddenDurationMs,
      });
    };

    const handleUnhandledRejection = (event?: Event) => {
      const reason = (event as { reason?: unknown } | undefined)?.reason;
      if (isChunkLoadError(reason)) {
        triggerGuardedWebReload('chunk-error');
      }
    };

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('pageshow', handlePageShow);
      window.addEventListener('focus', handleFocusOrOnline);
      window.addEventListener('online', handleFocusOrOnline);
      window.addEventListener('unhandledrejection', handleUnhandledRejection);
    }

    return () => {
      active = false;
      if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (typeof window.removeEventListener === 'function') {
        window.removeEventListener('pageshow', handlePageShow);
        window.removeEventListener('focus', handleFocusOrOnline);
        window.removeEventListener('online', handleFocusOrOnline);
        window.removeEventListener('unhandledrejection', handleUnhandledRejection);
      }
    };
  }, []);
}
