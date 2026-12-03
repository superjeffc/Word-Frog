export type WordLengthFilter = 'any' | 'short' | 'medium' | 'long';

export interface WordLengthRange {
  key: WordLengthFilter;
  label: string;
  minLength?: number;
  maxLength?: number;
}

export const WORD_LENGTH_FILTERS: WordLengthRange[] = [
  { key: 'any', label: 'Any' },
  { key: 'short', label: '4–5', minLength: 4, maxLength: 5 },
  { key: 'medium', label: '6–7', minLength: 6, maxLength: 7 },
  { key: 'long', label: '8+', minLength: 8 },
];

export function matchesLengthFilter(word: string, filter: WordLengthFilter): boolean {
  const len = word.length;
  switch (filter) {
    case 'short':
      return len >= 4 && len <= 5;
    case 'medium':
      return len >= 6 && len <= 7;
    case 'long':
      return len >= 8;
    default:
      return true;
  }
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

export function calculateScoreDetails(
  wordLength: number,
  turnCount: number,
  hintCount: number,
  elapsedSeconds: number
): ScoreBreakdown {
  const safeSeconds = Math.max(0, elapsedSeconds);
  const maxGuesses = wordLength || 1;

  const turnScore = Math.max(0, maxGuesses - turnCount) * 100;
  const timeBonus = 10 / (1 + Math.log10(safeSeconds + 1));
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
