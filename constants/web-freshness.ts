import { Platform } from 'react-native';

import { detectNewerWebBuild, extractExpoScriptPaths } from '@/constants/game-utils';

export const WEB_RELOAD_GUARD_KEY = 'wordfrog_reloaded_web_build';
export const WEB_BUILD_CHECK_TIMEOUT_MS = 6000;

/**
 * Returns normalized pathnames for all Expo web script bundles currently loaded in the document.
 */
export function getLoadedExpoScriptPaths(): string[] {
  if (
    Platform.OS !== 'web' ||
    typeof document === 'undefined' ||
    typeof document.querySelectorAll !== 'function'
  ) {
    return [];
  }

  const baseOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://wordfrog.superjeffc.com';

  return Array.from(document.querySelectorAll('script[src*="/_expo/static/js/web/"]'))
    .map((el) => {
      const src = el.getAttribute('src') || '';
      try {
        return new URL(src, baseOrigin).pathname;
      } catch {
        return src;
      }
    })
    .filter(Boolean);
}

/**
 * Reloads the web page at most once per build signature using sessionStorage to prevent loops.
 */
export function triggerGuardedWebReload(buildKey: string): boolean {
  if (
    Platform.OS !== 'web' ||
    typeof window === 'undefined' ||
    typeof window.location?.reload !== 'function'
  ) {
    return false;
  }

  try {
    if (typeof sessionStorage !== 'undefined') {
      if (sessionStorage.getItem(WEB_RELOAD_GUARD_KEY) === buildKey) {
        return false;
      }
      sessionStorage.setItem(WEB_RELOAD_GUARD_KEY, buildKey);
    }
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }

  window.location.reload();
  return true;
}

/**
 * Fetches fresh `/` HTML (with timeout + cache bypass) and compares its content-hashed
 * Expo script paths against the currently loaded scripts.
 * Returns a build signature string when a newer deployment is live, or null otherwise.
 */
export async function checkForNewerWebBuild(
  options: { timeoutMs?: number } = {}
): Promise<string | null> {
  const loadedScriptPaths = getLoadedExpoScriptPaths();
  if (loadedScriptPaths.length === 0) {
    return null;
  }

  const timeoutMs = options.timeoutMs ?? WEB_BUILD_CHECK_TIMEOUT_MS;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const htmlResponse = await fetch(`/?t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'text/html',
        'Cache-Control': 'no-cache',
      },
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (htmlResponse.ok && typeof htmlResponse.text === 'function') {
      const html = await htmlResponse.text();
      const remoteScriptPaths = extractExpoScriptPaths(html);
      return detectNewerWebBuild(loadedScriptPaths, remoteScriptPaths);
    }
  } catch {
    // Ignore transient network errors / aborts during web freshness check
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }

  return null;
}

/**
 * Returns true if an error or promise rejection looks like a failed dynamic JS chunk fetch
 * (common when a long-lived PWA navigates to another tab after a new deploy replaced chunk hashes).
 */
export function isChunkLoadError(reason: unknown): boolean {
  if (!reason) return false;
  const message =
    typeof reason === 'string'
      ? reason
      : typeof (reason as { message?: unknown }).message === 'string'
      ? String((reason as { message?: unknown }).message)
      : '';
  const name =
    typeof (reason as { name?: unknown }).name === 'string'
      ? String((reason as { name?: unknown }).name)
      : '';

  if (name === 'ChunkLoadError') return true;
  if (!message) return false;

  return (
    /\/_expo\/static\/js\/web\//i.test(message) ||
    /loading chunk .* failed/i.test(message) ||
    /failed to fetch dynamically imported module/i.test(message) ||
    /importing a module script failed/i.test(message) ||
    /failed to load script/i.test(message)
  );
}
