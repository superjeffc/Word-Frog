/**
 * Seasonal decoration schedule for Word Frog.
 *
 * The small Christmas decoration stays active through December 31, 2026
 * (in the user's local timezone) and turns off automatically on January 1, 2027.
 */

export const CHRISTMAS_SEASON_YEAR = 2026;
/** JavaScript 0-indexed month (11 = December). */
export const CHRISTMAS_SEASON_MONTH = 11;

export function isChristmasSeason(date: Date = new Date()): boolean {
  if (Number.isNaN(date.getTime())) {
    return false;
  }
  return (
    date.getFullYear() === CHRISTMAS_SEASON_YEAR &&
    date.getMonth() === CHRISTMAS_SEASON_MONTH
  );
}

/**
 * Returns milliseconds until 00:00:01 of the next local calendar day so
 * long-lived tabs/apps cleanly turn off seasonal decorations right after midnight.
 */
export function getMsUntilNextLocalMidnight(now: Date = new Date()): number {
  if (Number.isNaN(now.getTime())) {
    return 60 * 60 * 1000;
  }
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    1,
    0
  );
  return Math.max(1000, nextMidnight.getTime() - now.getTime());
}
