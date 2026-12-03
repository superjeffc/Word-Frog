import {
  buildLeapProgressBar,
  buildShareText,
  calculateScoreDetails,
  formatDisplayDate,
  formatElapsedTime,
  getTimeUntilLocalMidnight,
  isNewerVersion,
  matchesLengthFilter,
} from '../game-utils';

describe('game-utils', () => {
  describe('isNewerVersion', () => {
    it('compares semantic versions numerically rather than lexicographically', () => {
      expect(isNewerVersion('1.0.10', '1.0.9')).toBe(true);
      expect(isNewerVersion('1.1.0', '1.0.9')).toBe(true);
      expect(isNewerVersion('2.0.0', '1.9.9')).toBe(true);
      expect(isNewerVersion('1.0.9', '1.0.9')).toBe(false);
      expect(isNewerVersion('1.0.8', '1.0.9')).toBe(false);
      expect(isNewerVersion('v1.0.10', '1.0.9')).toBe(true);
      expect(isNewerVersion('', '1.0.9')).toBe(false);
    });
  });

  describe('formatElapsedTime', () => {
    it('uses proper singular/plural in long style and compact format in short style', () => {
      expect(formatElapsedTime(0, 'long')).toBe('0 seconds');
      expect(formatElapsedTime(1, 'long')).toBe('1 second');
      expect(formatElapsedTime(12, 'long')).toBe('12 seconds');
      expect(formatElapsedTime(65, 'long')).toBe('1m 05s');
      expect(formatElapsedTime(1, 'short')).toBe('1s');
      expect(formatElapsedTime(65, 'short')).toBe('1m 05s');
      expect(formatElapsedTime(-5, 'short')).toBe('0s');
    });
  });

  describe('calculateScoreDetails', () => {
    it('computes turn score, time bonus, and clean 2-decimal display while preserving 4-decimal raw score', () => {
      const details = calculateScoreDetails(5, 1, 0, 9);
      // turnScore = (5 - 1) * 100 = 400; timeBonus = 10 / (1 + log10(10)) = 5
      expect(details.turnScore).toBe(400);
      expect(details.timeBonus).toBeCloseTo(5, 5);
      expect(details.hintPenalty).toBe(0);
      expect(details.scoreRaw).toBe('405.0000');
      expect(details.scoreDisplay).toBe('405.00');
    });

    it('applies hint penalty so hinted solves always rank below no-hint solves', () => {
      const hinted = calculateScoreDetails(5, 1, 1, 0);
      expect(hinted.hintPenalty).toBe(650);
      expect(hinted.score).toBeLessThan(0);
    });
  });

  describe('buildLeapProgressBar & buildShareText', () => {
    it('renders spoiler-free visual frog progress bar', () => {
      expect(buildLeapProgressBar(5, 1, 0)).toBe('🐸⬜⬜⬜⬜');
      expect(buildLeapProgressBar(6, 3, 0)).toBe('🟩🟩🐸⬜⬜⬜');
      expect(buildLeapProgressBar(4, 2, 2)).toBe('🟩🐸⬜⬜ 💡×2');
    });

    it('builds clean share text with no awkward "second(s)" phrasing', () => {
      const share = buildShareText({
        mode: 'daily',
        date: '2026-12-03',
        wordLength: 5,
        revealedBeforeWin: 2,
        turnCount: 2,
        hintCount: 0,
        elapsedSeconds: 18,
        scoreDisplay: '304.38',
      });
      expect(share).toContain('#WordFrog (2026-12-03)');
      expect(share).toContain('🟩🐸⬜⬜⬜');
      expect(share).toContain('Turns: 2 | Time: 18s');
      expect(share).toContain('Score: 304.38');
      expect(share).not.toContain('second(s)');
    });
  });

  describe('matchesLengthFilter', () => {
    it('filters short, medium, long, and any lengths accurately', () => {
      expect(matchesLengthFilter('FROG', 'short')).toBe(true);
      expect(matchesLengthFilter('WATER', 'short')).toBe(true);
      expect(matchesLengthFilter('PLANET', 'short')).toBe(false);
      expect(matchesLengthFilter('PLANET', 'medium')).toBe(true);
      expect(matchesLengthFilter('TADPOLE', 'medium')).toBe(true);
      expect(matchesLengthFilter('AMPHIBIAN', 'long')).toBe(true);
      expect(matchesLengthFilter('FROG', 'any')).toBe(true);
    });
  });

  describe('date & countdown helpers', () => {
    it('formats countdown to local midnight as HH:MM:SS', () => {
      const almostMidnight = new Date(2026, 11, 3, 23, 58, 30);
      expect(getTimeUntilLocalMidnight(almostMidnight)).toBe('00:01:30');
    });

    it('formats ISO date string cleanly', () => {
      expect(formatDisplayDate('2026-12-03')).toContain('2026');
      expect(formatDisplayDate('invalid')).toBe('invalid');
    });
  });
});
