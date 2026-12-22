import { Platform } from 'react-native';

import { DICTIONARY_API_BASE_URL } from '@/constants/dictionary-api';
import { formatElapsedTime } from '@/constants/game-utils';

export const RUSH_INITIAL_SECONDS = 60;
export const RUSH_MAX_SECONDS = 60;
export const RUSH_PEEK_COST_SECONDS = 4;
export const RUSH_SKIP_COST_SECONDS = 8;

export const RUSH_BASE_WORD_POINTS = 100;
export const RUSH_EARLY_LEAP_POINTS_PER_LETTER = 25;
export const RUSH_STREAK_BONUS_STEP = 25;
export const RUSH_MAX_STREAK_BONUS_STEPS = 5;

export const WORD_OF_DAY_API_BASE_URL = 'https://wordfrogwordoftheday.superjeffc.com';
export const LEADERBOARD_API_BASE_URL = 'https://wordfrogleaderboard.superjeffc.com';

const RUSH_FETCH_TIMEOUT_MS = 10000;

export type RushMode = 'daily' | 'random';

export interface RushWordHistoryItem {
  word: string;
  outcome: 'solved' | 'skipped' | 'timeout';
  points: number;
  guesses: number;
}

export interface RushWordPointsBreakdown {
  totalPoints: number;
  basePoints: number;
  leapBonus: number;
  streakBonus: number;
}

const FALLBACK_RUSH_POOLS = {
  len5: [
    'WATER', 'GREEN', 'CROAK', 'MARSH', 'RIVER', 'LOTUS', 'CRISP', 'BLOOM',
    'FLAME', 'SPARK', 'CLOUD', 'STONE', 'TRAIL', 'SWIFT', 'GLEAM', 'PLUCK',
  ],
  len6: [
    'GARDEN', 'PLANET', 'MEADOW', 'RIPPLE', 'STREAM', 'SPRING', 'BRIDGE', 'SUNSET',
    'PUZZLE', 'HARBOR', 'FROGGY', 'BREEZE', 'CANOPY', 'PEBBLE', 'SILVER', 'BRIGHT',
  ],
  len7: [
    'TADPOLE', 'ORCHARD', 'RAINBOW', 'WETLAND', 'CRICKET', 'BLOSSOM', 'COMPASS', 'LANTERN',
    'LEAPING', 'LILYPAD', 'FEATHER', 'JOURNEY', 'GLACIER', 'THUNDER', 'WHISPER', 'HARVEST',
  ],
  len8Plus: [
    'BULLFROG', 'WOODLAND', 'WATERWAY', 'SUNLIGHT', 'HIGHLAND', 'BLUEBIRD', 'FIREFLY', 'STARLIGHT',
    'AMPHIBIAN', 'MARSHLAND', 'DRAGONFLY', 'WATERFALL', 'MOONLIGHT', 'SUNFLOWER', 'WILDFLOWER', 'STREAMLINE',
  ],
} as const;

const ALL_FALLBACK_RUSH_WORDS: readonly string[] = [
  ...FALLBACK_RUSH_POOLS.len5,
  ...FALLBACK_RUSH_POOLS.len6,
  ...FALLBACK_RUSH_POOLS.len7,
  ...FALLBACK_RUSH_POOLS.len8Plus,
];

function hashSeedString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Time bonus earned on each solved word in Rush mode.
 * Escalates difficulty by tapering bonus slightly after 10 and 20 words.
 */
export function getRushTimeBonus(solvedCountAfterWord: number): number {
  if (solvedCountAfterWord <= 10) return 8;
  if (solvedCountAfterWord <= 20) return 6;
  return 4;
}

/**
 * Calculates points awarded for solving a word in Rush mode.
 * Rewards early leaps (unrevealed letters left) and consecutive solves without skipping.
 */
export function calculateRushWordPoints(params: {
  wordLength: number;
  revealedBeforeWin: number;
  newStreak: number;
}): RushWordPointsBreakdown {
  const safeLen = Math.max(1, params.wordLength);
  const clampedRevealed = Math.max(1, Math.min(safeLen, params.revealedBeforeWin));
  const unrevealedLetters = Math.max(0, safeLen - clampedRevealed);
  const streakSteps = Math.min(
    RUSH_MAX_STREAK_BONUS_STEPS,
    Math.max(0, params.newStreak - 1)
  );

  const basePoints = RUSH_BASE_WORD_POINTS;
  const leapBonus = unrevealedLetters * RUSH_EARLY_LEAP_POINTS_PER_LETTER;
  const streakBonus = streakSteps * RUSH_STREAK_BONUS_STEP;

  return {
    totalPoints: basePoints + leapBonus + streakBonus,
    basePoints,
    leapBonus,
    streakBonus,
  };
}

/**
 * Formats integer Rush scores with thousands separators deterministically across platforms.
 */
export function formatRushScore(score: number): string {
  const rounded = Math.max(0, Math.round(Number.isFinite(score) ? score : 0));
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Formats remaining Rush countdown milliseconds (shows tenths under 10s).
 */
export function formatRushTimer(remainingMs: number): string {
  const clamped = Math.max(0, remainingMs);
  if (clamped === 0) return '0.0s';
  if (clamped < 10000) {
    return `${(clamped / 1000).toFixed(1)}s`;
  }
  return `${Math.ceil(clamped / 1000)}s`;
}

/**
 * Generates a deterministic escalating word deck for a given YYYY-MM-DD date
 * used as an offline/pre-deploy fallback when /getrush is unreachable.
 */
export function buildFallbackRushDeck(dateKey: string, count = 40): string[] {
  const rng = createMulberry32(hashSeedString(`${dateKey}:rush:fallback:v1`));
  const ordered = [
    ...shuffleWithRng(FALLBACK_RUSH_POOLS.len5, rng).slice(0, 8),
    ...shuffleWithRng(FALLBACK_RUSH_POOLS.len6, rng).slice(0, 10),
    ...shuffleWithRng(FALLBACK_RUSH_POOLS.len7, rng).slice(0, 10),
    ...shuffleWithRng(FALLBACK_RUSH_POOLS.len8Plus, rng).slice(0, 14),
  ];
  const seen = new Set<string>();
  const deck: string[] = [];
  for (const w of ordered) {
    if (!seen.has(w)) {
      seen.add(w);
      deck.push(w);
      if (deck.length >= count) break;
    }
  }
  return deck;
}

/**
 * Fetches today's synchronized Daily Rush word deck from word-of-the-day-worker,
 * falling back deterministically if offline or before worker deployment.
 */
export async function fetchDailyRushDeck(
  localDate: string
): Promise<{ words: string[]; fromFallback: boolean }> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), RUSH_FETCH_TIMEOUT_MS) : null;

  try {
    const response = await fetch(`${WORD_OF_DAY_API_BASE_URL}/getrush?date=${localDate}`, {
      ...(controller ? { signal: controller.signal } : {}),
      ...(Platform.OS === 'web' ? { cache: 'no-store' as RequestCache } : {}),
    });

    if (!response.ok) {
      throw new Error(`Rush deck fetch failed: ${response.status}`);
    }

    const json = await response.json();
    const rawWords: unknown[] = Array.isArray(json?.words) ? json.words : [];
    const seen = new Set<string>();
    const cleaned: string[] = [];
    for (const item of rawWords) {
      if (typeof item !== 'string') continue;
      const w = item.trim().toUpperCase();
      if (/^[A-Z]{4,}$/.test(w) && !seen.has(w)) {
        seen.add(w);
        cleaned.push(w);
      }
    }

    if (cleaned.length >= 10) {
      return { words: cleaned, fromFallback: false };
    }
    throw new Error('Rush deck too small');
  } catch (error) {
    console.error('Error fetching Daily Rush deck:', error);
    return { words: buildFallbackRushDeck(localDate), fromFallback: true };
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }
}

/**
 * Fetches a single random word for Random Rush (or overflow beyond the 40-word daily deck),
 * gently escalating word length with wordIndex.
 */
export async function fetchRandomRushWord(
  usedTargets: Set<string>,
  wordIndex: number
): Promise<string> {
  const params = new URLSearchParams();
  if (wordIndex < 4) {
    params.set('minLength', '5');
    params.set('maxLength', '6');
  } else if (wordIndex < 10) {
    params.set('minLength', '5');
    params.set('maxLength', '7');
  } else if (wordIndex < 18) {
    params.set('minLength', '6');
    params.set('maxLength', '8');
  } else {
    params.set('minLength', '6');
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(`${DICTIONARY_API_BASE_URL}/random?${params.toString()}`);
      if (!response.ok) break;
      const json = await response.json();
      const word = String(json?.word || '').trim().toUpperCase();
      if (/^[A-Z]{4,}$/.test(word) && !usedTargets.has(word)) {
        return word;
      }
    } catch {
      break;
    }
  }

  const unusedFallback = ALL_FALLBACK_RUSH_WORDS.filter((w) => !usedTargets.has(w));
  const pool = unusedFallback.length > 0 ? unusedFallback : ALL_FALLBACK_RUSH_WORDS;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Builds a spoiler-free share card for Daily Rush or Random Rush.
 */
export function buildRushShareText(params: {
  mode: RushMode;
  date?: string;
  score: number;
  wordsSolved: number;
  bestStreak: number;
  peeks: number;
  skips: number;
  durationSeconds: number;
}): string {
  const header =
    params.mode === 'daily'
      ? `⚡ #WordFrog Daily Rush (${params.date || new Date().toLocaleDateString('en-CA')})`
      : '⚡ #WordFrog Random Rush';

  const frogIcons =
    params.wordsSolved > 0
      ? `${'🐸'.repeat(Math.min(params.wordsSolved, 10))}${
          params.wordsSolved > 10 ? ` +${params.wordsSolved - 10}` : ''
        }`
      : '🪷';

  const extras: string[] = [];
  if (params.peeks > 0) extras.push(`Peeks: ${params.peeks}`);
  if (params.skips > 0) extras.push(`Skips: ${params.skips}`);
  const extrasLine = extras.length > 0 ? `\n${extras.join(' | ')}` : '';

  return (
    `${header}\n` +
    `${frogIcons}\n` +
    `Words: ${params.wordsSolved} | Best Streak: ${params.bestStreak} | Time: ${formatElapsedTime(
      params.durationSeconds,
      'short'
    )}${extrasLine}\n` +
    `Score: ${formatRushScore(params.score)} pts\n\n` +
    `Play at wordfrog.superjeffc.com/rush`
  );
}
