import {
  getMsUntilNextLocalMidnight,
  isChristmasSeason,
} from '../seasonal-theme';

describe('seasonal-theme', () => {
  describe('isChristmasSeason', () => {
    it('is inactive right before December 2026', () => {
      expect(isChristmasSeason(new Date(2026, 10, 30, 23, 59, 59, 999))).toBe(false);
    });

    it('is active throughout December 2026 (Dec 1 through Dec 31)', () => {
      expect(isChristmasSeason(new Date(2026, 11, 1, 0, 0, 0, 0))).toBe(true);
      expect(isChristmasSeason(new Date(2026, 11, 12, 0, 45, 0))).toBe(true);
      expect(isChristmasSeason(new Date(2026, 11, 25, 12, 0, 0))).toBe(true);
      expect(isChristmasSeason(new Date(2026, 11, 31, 23, 59, 59, 999))).toBe(true);
    });

    it('automatically turns off on January 1, 2027 and later years', () => {
      expect(isChristmasSeason(new Date(2027, 0, 1, 0, 0, 0, 0))).toBe(false);
      expect(isChristmasSeason(new Date(2027, 11, 25, 12, 0, 0))).toBe(false);
      expect(isChristmasSeason(new Date(2025, 11, 25, 12, 0, 0))).toBe(false);
    });

    it('returns false for invalid dates', () => {
      expect(isChristmasSeason(new Date('invalid'))).toBe(false);
    });
  });

  describe('getMsUntilNextLocalMidnight', () => {
    it('computes milliseconds until 00:00:01 the next day', () => {
      const almostMidnight = new Date(2026, 11, 31, 23, 59, 55, 0);
      expect(getMsUntilNextLocalMidnight(almostMidnight)).toBe(6000);
    });

    it('enforces a minimum delay of 1000ms', () => {
      const startOfDay = new Date(2026, 11, 12, 0, 0, 0, 0);
      expect(getMsUntilNextLocalMidnight(startOfDay)).toBeGreaterThanOrEqual(1000);
    });
  });
});
