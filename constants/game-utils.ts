export type WordLengthFilter = 'any' | 'short' | 'medium' | 'long';

export interface WordLengthRange {
  key: WordLengthFilter;
  label: string;
  minLength?: number;
  maxLength?: number;
}

export const WORD_LENGTH_FILTERS: WordLengthRange[] = [
  { key: 'any', label: 'Any' },
  { key: 'short', label: '5–6', minLength: 5, maxLength: 6 },
  { key: 'medium', label: '7–8', minLength: 7, maxLength: 8 },
  { key: 'long', label: '9+', minLength: 9 },
];

export function matchesLengthFilter(word: string, filter: WordLengthFilter): boolean {
  const len = word.length;
  switch (filter) {
    case 'short':
      return len >= 5 && len <= 6;
    case 'medium':
      return len >= 7 && len <= 8;
    case 'long':
      return len >= 9;
    default:
      return true;
  }
}

/**
 * Extracts content-hashed Expo web script bundle paths from HTML markup.
 */
export function extractExpoScriptPaths(html: string): string[] {
  const matches = html.match(/\/_expo\/static\/js\/web\/[^"'\s<>]+\.js/g);
  if (!matches) return [];
  return Array.from(new Set(matches)).sort();
}

/**
 * Compares currently loaded Expo web script paths against freshly fetched `/` HTML
 * script paths to detect whether a newer web deployment is live.
 * Returns a stable signature for the newer deploy, or null if up to date (or not a static Expo build).
 */
export function detectNewerWebBuild(
  loadedScriptPaths: string[],
  remoteScriptPaths: string[]
): string | null {
  if (loadedScriptPaths.length === 0 || remoteScriptPaths.length === 0) {
    return null;
  }
  const loadedSet = new Set(loadedScriptPaths);
  const stripHash = (path: string) => path.replace(/-[^-/.]+\.js$/i, '');
  const loadedPrefixes = new Set(loadedScriptPaths.map(stripHash));

  const hasChangedBundle = remoteScriptPaths.some((remotePath) => {
    const prefix = stripHash(remotePath);
    return loadedPrefixes.has(prefix) && !loadedSet.has(remotePath);
  });

  return hasChangedBundle ? remoteScriptPaths.join('|') : null;
}

/**
 * Compares dotted semantic version strings numerically (e.g. "1.0.10" > "1.0.9").
 */
export function isNewerVersion(remote: string, current: string): boolean {
  if (!remote || !current) return false;
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => {
        const n = parseInt(part, 10);
        return Number.isFinite(n) ? n : 0;
      });

  const r = parse(remote);
  const c = parse(current);
  const maxLen = Math.max(r.length, c.length);
  for (let i = 0; i < maxLen; i++) {
    const rv = r[i] ?? 0;
    const cv = c[i] ?? 0;
    if (rv > cv) return true;
    if (rv < cv) return false;
  }
  return false;
}

/**
 * Formats elapsed seconds with clean singular/plural or compact notation.
 */
export function formatElapsedTime(
  totalSeconds: number,
  style: 'long' | 'short' = 'short'
): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;

  if (style === 'short') {
    return mins === 0 ? `${secs}s` : `${mins}m ${secs.toString().padStart(2, '0')}s`;
  }

  if (mins === 0) {
    return secs === 1 ? '1 second' : `${secs} seconds`;
  }
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
}

export interface ScoreBreakdown {
  score: number;
  /** Full 4-decimal precision for leaderboard submission / tie-breaking */
  scoreRaw: string;
  /** Clean 2-decimal display value for UI */
  scoreDisplay: string;
  turnScore: number;
  timeBonus: number;
  hintPenalty: number;
}

const OVERFLOW_TURN_BAND_SCALE = 100;

export function calculateScoreDetails(
  wordLength: number,
  turnCount: number,
  hintCount: number,
  elapsedSeconds: number
): ScoreBreakdown {
  const safeSeconds = Math.max(0, elapsedSeconds);
  const maxGuesses = wordLength || 1;
  const speedFactor = 1 / (1 + Math.log10(safeSeconds + 1));

  let turnScore: number;
  let timeBonus: number;

  if (turnCount < maxGuesses) {
    turnScore = (maxGuesses - turnCount) * 100;
    timeBonus = 10 * speedFactor;
  } else {
    // Reciprocal bands (100/(e+2), 100/(e+1)] guarantee every extra turn
    // strictly outranks the next regardless of time while staying positive (> 0)
    // so no-hint solves always beat hinted solves (< 0).
    const extraTurns = turnCount - maxGuesses;
    const bandFloor = OVERFLOW_TURN_BAND_SCALE / (extraTurns + 2);
    const bandCeiling = OVERFLOW_TURN_BAND_SCALE / (extraTurns + 1);
    turnScore = bandFloor;
    timeBonus = (bandCeiling - bandFloor) * speedFactor;
  }

  let hintPenalty = 0;
  let finalScore = turnScore + timeBonus;

  if (hintCount > 0) {
    const basePenalty = maxGuesses * 100 + 100;
    const perHintPenalty = hintCount * 50;
    hintPenalty = basePenalty + perHintPenalty;
    finalScore = finalScore - hintPenalty;
  }

  return {
    score: finalScore,
    scoreRaw: finalScore.toFixed(4),
    scoreDisplay: finalScore.toFixed(2),
    turnScore,
    timeBonus,
    hintPenalty,
  };
}

/**
 * Builds a spoiler-free visual frog-leap progress bar for sharing.
 * Example (6-letter word, 2 letters revealed before winning leap): "🟩🟩🐸⬜⬜⬜"
 */
export function buildLeapProgressBar(
  wordLength: number,
  revealedBeforeWin: number,
  hintCount: number
): string {
  const safeLen = Math.max(1, wordLength);
  const clampedRevealed = Math.max(1, Math.min(safeLen, revealedBeforeWin));
  const tiles: string[] = [];

  for (let i = 0; i < safeLen; i++) {
    if (i < clampedRevealed - 1) {
      tiles.push('🟩');
    } else if (i === clampedRevealed - 1) {
      tiles.push('🐸');
    } else {
      tiles.push('⬜');
    }
  }

  const hintSuffix = hintCount > 0 ? ` 💡×${hintCount}` : '';
  return `${tiles.join('')}${hintSuffix}`;
}

export function buildShareText(params: {
  mode: 'daily' | 'practice';
  date?: string;
  wordLength: number;
  revealedBeforeWin: number;
  turnCount: number;
  hintCount: number;
  elapsedSeconds: number;
  scoreDisplay: string;
}): string {
  const header =
    params.mode === 'daily'
      ? `#WordFrog (${params.date || new Date().toLocaleDateString('en-CA')})`
      : '#WordFrog Practice';
  const bar = buildLeapProgressBar(
    params.wordLength,
    params.revealedBeforeWin,
    params.hintCount
  );
  const timeStr = formatElapsedTime(params.elapsedSeconds, 'short');
  const hintsLine = params.hintCount > 0 ? `\nHints: ${params.hintCount}` : '';

  return (
    `${header}\n` +
    `${bar}\n` +
    `Turns: ${params.turnCount} | Time: ${timeStr}${hintsLine}\n` +
    `Score: ${params.scoreDisplay}\n\n` +
    `Play at wordfrog.superjeffc.com`
  );
}

/**
 * Returns formatted HH:MM:SS countdown until next local midnight.
 */
export function getTimeUntilLocalMidnight(now: Date = new Date()): string {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextMidnight.getTime() - now.getTime()) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${hrs.toString().padStart(2, '0')}:${mins
    .toString()
    .padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Formats a YYYY-MM-DD date string into a friendly label like "Dec 3, 2026".
 */
export function formatDisplayDate(isoDate: string): string {
  const parts = isoDate.split('-').map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return isoDate;
  }
  const [year, month, day] = parts;
  const date = new Date(year, month - 1, day);
  try {
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return isoDate;
  }
}

export interface LeaderboardSolveDetails {
  turnsLabel: string;
  timeLabel: string;
  hintsLabel: string;
  usedHints: boolean;
  isEstimated: boolean;
}

/**
 * Resolves turns, elapsed time, and hints for a leaderboard entry.
 * Prefers exact stored fields from D1, and falls back to mathematical
 * reconstruction from score + wordLength for legacy rows.
 */
export function resolveLeaderboardSolveDetails(
  entry: {
    score: number;
    turns?: number | null;
    elapsed_seconds?: number | null;
    hints?: number | null;
  },
  wordLength?: number | null
): LeaderboardSolveDetails {
  const hasStoredTurns = typeof entry.turns === 'number' && Number.isFinite(entry.turns);
  const hasStoredTime =
    typeof entry.elapsed_seconds === 'number' && Number.isFinite(entry.elapsed_seconds);
  const hasStoredHints = typeof entry.hints === 'number' && Number.isFinite(entry.hints);

  if (hasStoredTurns && hasStoredTime) {
    const hints = hasStoredHints ? Math.max(0, Math.round(entry.hints!)) : entry.score < 0 ? 1 : 0;
    return {
      turnsLabel: String(Math.max(1, Math.round(entry.turns!))),
      timeLabel: formatElapsedTime(Math.max(0, Math.round(entry.elapsed_seconds!)), 'short'),
      hintsLabel: hasStoredHints ? (hints === 0 ? 'None' : String(hints)) : hints > 0 ? 'Used' : 'None',
      usedHints: hints > 0,
      isEstimated: false,
    };
  }

  // Fallback estimation for legacy rows without stored turns/elapsed_seconds
  const score = Number.isFinite(entry.score) ? entry.score : 0;
  const usedHints = hasStoredHints ? entry.hints! > 0 : score < 0;
  const isReciprocalOverflowScore =
    !usedHints && score > 10.001 && score <= OVERFLOW_TURN_BAND_SCALE;

  let estimatedSeconds: number | null = hasStoredTime
    ? Math.max(0, Math.round(entry.elapsed_seconds!))
    : null;
  if (estimatedSeconds === null && score !== 0) {
    if (isReciprocalOverflowScore) {
      const extraTurns = Math.max(
        0,
        Math.floor(OVERFLOW_TURN_BAND_SCALE / score + 1e-9) - 1
      );
      const bandFloor = OVERFLOW_TURN_BAND_SCALE / (extraTurns + 2);
      const bandCeiling = OVERFLOW_TURN_BAND_SCALE / (extraTurns + 1);
      const bandWidth = bandCeiling - bandFloor;
      const speedFactor = bandWidth > 0 ? (score - bandFloor) / bandWidth : 0;
      if (speedFactor > 0.0001 && speedFactor <= 1.0001) {
        const clampedSpeed = Math.min(1, speedFactor);
        const seconds = Math.round(Math.pow(10, 1 / clampedSpeed - 1) - 1);
        if (Number.isFinite(seconds) && seconds >= 0 && seconds <= 86400 * 7) {
          estimatedSeconds = seconds;
        }
      }
    } else {
      const baseStep = score < 0 ? 50 : 100;
      const timeBonus = score - Math.floor(score / baseStep) * baseStep;
      if (timeBonus > 0.001 && timeBonus <= 10.001) {
        const clampedBonus = Math.min(10, timeBonus);
        const seconds = Math.round(Math.pow(10, 10 / clampedBonus - 1) - 1);
        if (Number.isFinite(seconds) && seconds >= 0 && seconds <= 86400 * 7) {
          estimatedSeconds = seconds;
        }
      }
    }
  }

  let turnsLabel = '—';
  if (hasStoredTurns) {
    turnsLabel = String(Math.max(1, Math.round(entry.turns!)));
  } else if (!usedHints && score > 0 && wordLength && wordLength > 0) {
    if (isReciprocalOverflowScore) {
      const extraTurns = Math.max(
        0,
        Math.floor(OVERFLOW_TURN_BAND_SCALE / score + 1e-9) - 1
      );
      turnsLabel = String(wordLength + extraTurns);
    } else {
      const turnScore = Math.floor(score / 100) * 100;
      if (turnScore >= 100) {
        const inferredTurns = wordLength - Math.round(turnScore / 100);
        if (inferredTurns >= 1) {
          turnsLabel = String(inferredTurns);
        }
      } else {
        turnsLabel = `${wordLength}+`;
      }
    }
  }

  const hintsLabel = hasStoredHints
    ? entry.hints! === 0
      ? 'None'
      : String(Math.round(entry.hints!))
    : usedHints
    ? 'Used'
    : 'None';

  return {
    turnsLabel,
    timeLabel: estimatedSeconds !== null ? formatElapsedTime(estimatedSeconds, 'short') : '—',
    hintsLabel,
    usedHints,
    isEstimated: true,
  };
}
