import AsyncStorage from '@react-native-async-storage/async-storage';

import { getIdentityKey } from '@/constants/player-identity';
import type { RushMode, RushWordHistoryItem } from '@/constants/rush-utils';

export const DAILY_PROGRESS_KEY = 'word_frog_daily_progress_v1';
export const DAILY_COMPLETIONS_KEY = 'word_frog_daily_completions_v1';
export const PLAYER_STATS_KEY = 'word_frog_player_stats_v1';
export const PRACTICE_STATS_KEY = 'word_frog_practice_stats_v1';
export const RUSH_PROGRESS_KEY = 'word_frog_rush_progress_v1';
export const RUSH_COMPLETIONS_KEY = 'word_frog_rush_completions_v1';
export const RUSH_STATS_KEY = 'word_frog_rush_stats_v1';

const GUEST_KEY = '__guest__';

export interface DailyProgressState {
  date: string;
  targetWord: string;
  revealedPrefix: string;
  usedWords: string[];
  turnCount: number;
  hintCount: number;
  hintedLettersCount: number;
  startedAtMs: number | null;
  requestedWords: string[];
}

export interface DailyCompletionSummary {
  date: string;
  word: string;
  turnCount: number;
  hintCount: number;
  revealedBeforeWin: number;
  elapsedSeconds: number;
  score: number;
  scoreDisplay: string;
}

export interface SolveRecord {
  date: string;
  turnCount: number;
  hintCount: number;
  score: number;
  wordLength: number;
}

export interface ComputedPlayerStats {
  gamesPlayed: number;
  currentStreak: number;
  bestStreak: number;
  averageTurns: number;
  bestScore: number | null;
  noHintRate: number;
  turnDistribution: Record<string, number>;
}

export interface PracticeStats {
  currentStreak: number;
  bestStreak: number;
  totalSolved: number;
}

export interface RushProgressState {
  date: string;
  deck: string[];
  wordIndex: number;
  revealedPrefix: string;
  usedWords: string[];
  wordGuesses: number;
  score: number;
  wordsSolved: number;
  currentStreak: number;
  bestStreak: number;
  totalGuesses: number;
  peeks: number;
  skips: number;
  startedAtMs: number;
  endsAtMs: number;
  history: RushWordHistoryItem[];
}

export interface RushCompletionSummary {
  mode: RushMode;
  date: string;
  score: number;
  wordsSolved: number;
  bestStreak: number;
  guesses: number;
  peeks: number;
  skips: number;
  durationSeconds: number;
  history: RushWordHistoryItem[];
}

export interface RushPlayerStats {
  dailyRunsPlayed: number;
  bestDailyScore: number;
  bestDailyWords: number;
  bestRandomScore: number;
  bestRandomWords: number;
  bestStreak: number;
  totalWordsSolved: number;
}

const EMPTY_RUSH_STATS: RushPlayerStats = {
  dailyRunsPlayed: 0,
  bestDailyScore: 0,
  bestDailyWords: 0,
  bestRandomScore: 0,
  bestRandomWords: 0,
  bestStreak: 0,
  totalWordsSolved: 0,
};

function resolveStatsBucket(identityName?: string): string {
  const key = identityName ? getIdentityKey(identityName) : '';
  return key || GUEST_KEY;
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// --- In-progress Daily Run Persistence ---

export async function loadDailyProgress(targetDate: string): Promise<DailyProgressState | null> {
  const saved = await readJson<DailyProgressState | null>(DAILY_PROGRESS_KEY, null);
  if (!saved || saved.date !== targetDate || !saved.targetWord) {
    return null;
  }
  return saved;
}

export async function saveDailyProgress(progress: DailyProgressState): Promise<void> {
  try {
    await AsyncStorage.setItem(DAILY_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota/write errors
  }
}

export async function clearDailyProgress(): Promise<void> {
  try {
    await AsyncStorage.removeItem(DAILY_PROGRESS_KEY);
  } catch {
    // Ignore
  }
}

// --- Daily Completion Summaries (for Already Solved card) ---

type CompletionStore = Record<string, Record<string, DailyCompletionSummary>>;

export async function saveDailyCompletion(
  identityName: string,
  summary: DailyCompletionSummary
): Promise<void> {
  try {
    const store = await readJson<CompletionStore>(DAILY_COMPLETIONS_KEY, {});
    const bucket = resolveStatsBucket(identityName);
    const existingBucket = store[bucket] || {};
    existingBucket[summary.date] = summary;

    // Keep last 30 days per bucket to bound storage size
    const sortedDates = Object.keys(existingBucket).sort().slice(-30);
    const trimmed: Record<string, DailyCompletionSummary> = {};
    for (const d of sortedDates) {
      trimmed[d] = existingBucket[d];
    }

    store[bucket] = trimmed;
    await AsyncStorage.setItem(DAILY_COMPLETIONS_KEY, JSON.stringify(store));
  } catch {
    // Ignore
  }
}

export async function loadDailyCompletion(
  identityName: string,
  targetDate: string
): Promise<DailyCompletionSummary | null> {
  const store = await readJson<CompletionStore>(DAILY_COMPLETIONS_KEY, {});
  const bucket = resolveStatsBucket(identityName);
  if (store[bucket]?.[targetDate]) {
    return store[bucket][targetDate];
  }
  // Fallback to guest completion from the same day if they solved before naming
  if (bucket !== GUEST_KEY && store[GUEST_KEY]?.[targetDate]) {
    return store[GUEST_KEY][targetDate];
  }
  return null;
}

// --- Personal Streaks & Stats ---

type StatsStore = Record<string, SolveRecord[]>;

function parseIsoDayNumber(dateStr: string): number | null {
  const parts = dateStr.split('-').map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
}

export function computeStatsFromRecords(
  records: SolveRecord[],
  todayDate: string
): ComputedPlayerStats {
  const turnDistribution: Record<string, number> = {
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5': 0,
    '6+': 0,
  };

  if (records.length === 0) {
    return {
      gamesPlayed: 0,
      currentStreak: 0,
      bestStreak: 0,
      averageTurns: 0,
      bestScore: null,
      noHintRate: 0,
      turnDistribution,
    };
  }

  // Deduplicate by date keeping latest record per date
  const byDate = new Map<string, SolveRecord>();
  for (const r of records) {
    byDate.set(r.date, r);
  }
  const unique = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

  let totalTurns = 0;
  let noHintCount = 0;
  let bestScore = -Infinity;

  for (const rec of unique) {
    totalTurns += rec.turnCount;
    if (rec.hintCount === 0) noHintCount += 1;
    if (rec.score > bestScore) bestScore = rec.score;

    const bucket = rec.turnCount >= 6 ? '6+' : String(Math.max(1, rec.turnCount));
    turnDistribution[bucket] = (turnDistribution[bucket] || 0) + 1;
  }

  // Calculate streaks from day numbers
  const dayNumbers = unique
    .map((r) => parseIsoDayNumber(r.date))
    .filter((d): d is number => d !== null);

  let bestStreak = 0;
  let run = 0;
  for (let i = 0; i < dayNumbers.length; i++) {
    if (i === 0 || dayNumbers[i] === dayNumbers[i - 1] + 1) {
      run += 1;
    } else if (dayNumbers[i] !== dayNumbers[i - 1]) {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
  }

  // Current streak is active if last solve is today or yesterday
  const todayDay = parseIsoDayNumber(todayDate);
  let currentStreak = 0;
  if (todayDay !== null && dayNumbers.length > 0) {
    const lastDay = dayNumbers[dayNumbers.length - 1];
    if (lastDay === todayDay || lastDay === todayDay - 1) {
      currentStreak = 1;
      for (let i = dayNumbers.length - 2; i >= 0; i--) {
        if (dayNumbers[i] === dayNumbers[i + 1] - 1) {
          currentStreak += 1;
        } else {
          break;
        }
      }
    }
  }

  return {
    gamesPlayed: unique.length,
    currentStreak,
    bestStreak,
    averageTurns: Number((totalTurns / unique.length).toFixed(1)),
    bestScore: Number.isFinite(bestScore) ? bestScore : null,
    noHintRate: Math.round((noHintCount / unique.length) * 100),
    turnDistribution,
  };
}

export async function recordDailySolveStats(
  identityName: string,
  record: SolveRecord
): Promise<void> {
  try {
    const store = await readJson<StatsStore>(PLAYER_STATS_KEY, {});
    const bucket = resolveStatsBucket(identityName);
    const list = store[bucket] || [];
    const filtered = list.filter((r) => r.date !== record.date);
    filtered.push(record);
    store[bucket] = filtered.slice(-365);
    await AsyncStorage.setItem(PLAYER_STATS_KEY, JSON.stringify(store));
  } catch {
    // Ignore
  }
}

export async function loadPlayerStats(
  identityName: string,
  todayDate: string
): Promise<ComputedPlayerStats> {
  const store = await readJson<StatsStore>(PLAYER_STATS_KEY, {});
  const bucket = resolveStatsBucket(identityName);
  const records = store[bucket] || [];
  return computeStatsFromRecords(records, todayDate);
}

// --- Practice Session Stats ---

export async function loadPracticeStats(): Promise<PracticeStats> {
  return readJson<PracticeStats>(PRACTICE_STATS_KEY, {
    currentStreak: 0,
    bestStreak: 0,
    totalSolved: 0,
  });
}

export async function recordPracticeResult(solved: boolean): Promise<PracticeStats> {
  const current = await loadPracticeStats();
  const next: PracticeStats = solved
    ? {
        currentStreak: current.currentStreak + 1,
        bestStreak: Math.max(current.bestStreak, current.currentStreak + 1),
        totalSolved: current.totalSolved + 1,
      }
    : {
        currentStreak: 0,
        bestStreak: current.bestStreak,
        totalSolved: current.totalSolved,
      };

  try {
    await AsyncStorage.setItem(PRACTICE_STATS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

// --- Daily Rush Progress, Completion & Stats ---

export async function loadRushProgress(targetDate: string): Promise<RushProgressState | null> {
  const saved = await readJson<RushProgressState | null>(RUSH_PROGRESS_KEY, null);
  if (!saved || saved.date !== targetDate || !Array.isArray(saved.deck) || saved.deck.length === 0) {
    return null;
  }
  return saved;
}

export async function saveRushProgress(progress: RushProgressState): Promise<void> {
  try {
    await AsyncStorage.setItem(RUSH_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota/write errors
  }
}

export async function clearRushProgress(): Promise<void> {
  try {
    await AsyncStorage.removeItem(RUSH_PROGRESS_KEY);
  } catch {
    // Ignore
  }
}

type RushCompletionStore = Record<string, Record<string, RushCompletionSummary>>;

export async function saveRushCompletion(
  identityName: string,
  summary: RushCompletionSummary
): Promise<void> {
  try {
    const store = await readJson<RushCompletionStore>(RUSH_COMPLETIONS_KEY, {});
    const bucket = resolveStatsBucket(identityName);
    const existingBucket = store[bucket] || {};
    existingBucket[summary.date] = summary;

    const sortedDates = Object.keys(existingBucket).sort().slice(-30);
    const trimmed: Record<string, RushCompletionSummary> = {};
    for (const d of sortedDates) {
      trimmed[d] = existingBucket[d];
    }

    store[bucket] = trimmed;
    await AsyncStorage.setItem(RUSH_COMPLETIONS_KEY, JSON.stringify(store));
  } catch {
    // Ignore
  }
}

export async function loadRushCompletion(
  identityName: string,
  targetDate: string
): Promise<RushCompletionSummary | null> {
  const store = await readJson<RushCompletionStore>(RUSH_COMPLETIONS_KEY, {});
  const bucket = resolveStatsBucket(identityName);
  if (store[bucket]?.[targetDate]) {
    return store[bucket][targetDate];
  }
  if (bucket !== GUEST_KEY && store[GUEST_KEY]?.[targetDate]) {
    return store[GUEST_KEY][targetDate];
  }
  return null;
}

type RushStatsStore = Record<string, RushPlayerStats>;

export async function loadRushStats(identityName: string): Promise<RushPlayerStats> {
  const store = await readJson<RushStatsStore>(RUSH_STATS_KEY, {});
  const bucket = resolveStatsBucket(identityName);
  const found = store[bucket];
  if (!found) return { ...EMPTY_RUSH_STATS };
  return { ...EMPTY_RUSH_STATS, ...found };
}

export async function recordRushStats(
  identityName: string,
  summary: Pick<RushCompletionSummary, 'mode' | 'score' | 'wordsSolved' | 'bestStreak'>
): Promise<RushPlayerStats> {
  const store = await readJson<RushStatsStore>(RUSH_STATS_KEY, {});
  const bucket = resolveStatsBucket(identityName);
  const current: RushPlayerStats = { ...EMPTY_RUSH_STATS, ...(store[bucket] || {}) };

  const next: RushPlayerStats = {
    dailyRunsPlayed:
      summary.mode === 'daily' ? current.dailyRunsPlayed + 1 : current.dailyRunsPlayed,
    bestDailyScore:
      summary.mode === 'daily'
        ? Math.max(current.bestDailyScore, summary.score)
        : current.bestDailyScore,
    bestDailyWords:
      summary.mode === 'daily'
        ? Math.max(current.bestDailyWords, summary.wordsSolved)
        : current.bestDailyWords,
    bestRandomScore:
      summary.mode === 'random'
        ? Math.max(current.bestRandomScore, summary.score)
        : current.bestRandomScore,
    bestRandomWords:
      summary.mode === 'random'
        ? Math.max(current.bestRandomWords, summary.wordsSolved)
        : current.bestRandomWords,
    bestStreak: Math.max(current.bestStreak, summary.bestStreak),
    totalWordsSolved: current.totalWordsSolved + summary.wordsSolved,
  };

  store[bucket] = next;
  try {
    await AsyncStorage.setItem(RUSH_STATS_KEY, JSON.stringify(store));
  } catch {
    // Ignore
  }
  return next;
}
