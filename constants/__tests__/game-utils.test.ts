import {
  buildLeapProgressBar,
  buildShareText,
  calculateScoreDetails,
  detectNewerWebBuild,
  extractExpoScriptPaths,
  formatDisplayDate,
  formatElapsedTime,
  getTimeUntilLocalMidnight,
  isNewerVersion,
  matchesLengthFilter,
  resolveLeaderboardSolveDetails,
  WORD_LENGTH_FILTERS,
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

      // Even a high-turn slow no-hint solve stays positive and beats a Turn-1 hinted solve
      const slowNoHint = calculateScoreDetails(6, 25, 0, 86400);
      expect(slowNoHint.score).toBeGreaterThan(0);
      expect(slowNoHint.score).toBeGreaterThan(hinted.score);
    });

    it('uses non-overlapping reciprocal bands (M=100) for turns at or beyond wordLength', () => {
      // 6-letter word: Turn 6 -> (50, 100], Turn 7 -> (33.33, 50], Turn 8 -> (25, 33.33]
      const turn5Slow = calculateScoreDetails(6, 5, 0, 86400);
      const turn6Instant = calculateScoreDetails(6, 6, 0, 0);
      const turn6Slow = calculateScoreDetails(6, 6, 0, 86400);
      const turn7Instant = calculateScoreDetails(6, 7, 0, 0);
      const turn7Slow = calculateScoreDetails(6, 7, 0, 86400);
      const turn8Instant = calculateScoreDetails(6, 8, 0, 0);

      expect(turn6Instant.turnScore).toBeCloseTo(50, 5);
      expect(turn6Instant.timeBonus).toBeCloseTo(50, 5);
      expect(turn6Instant.scoreDisplay).toBe('100.00');

      expect(turn7Instant.turnScore).toBeCloseTo(100 / 3, 5);
      expect(turn7Instant.timeBonus).toBeCloseTo(50 / 3, 5);
      expect(turn7Instant.scoreDisplay).toBe('50.00');

      expect(turn8Instant.scoreDisplay).toBe('33.33');

      // Fewer turns strictly outrank more turns even if the earlier turn took 24 hours and the next took 0s
      expect(turn5Slow.score).toBeGreaterThan(turn6Instant.score);
      expect(turn6Slow.score).toBeGreaterThan(turn7Instant.score);
      expect(turn7Slow.score).toBeGreaterThan(turn8Instant.score);

      // Faster solves still beat slower solves within the same turn tier
      const turn6Fast = calculateScoreDetails(6, 6, 0, 30);
      expect(turn6Fast.score).toBeCloseTo(70.0695, 3);
      expect(turn6Fast.score).toBeGreaterThan(turn6Slow.score);
    });

    it('preserves strict turn ordering for hinted solves across wordLength boundary', () => {
      const hintedTurn5Slow = calculateScoreDetails(6, 5, 1, 86400);
      const hintedTurn6Fast = calculateScoreDetails(6, 6, 1, 0);
      const hintedTurn6Slow = calculateScoreDetails(6, 6, 1, 86400);
      const hintedTurn7Fast = calculateScoreDetails(6, 7, 1, 0);

      expect(hintedTurn5Slow.score).toBeLessThan(0);
      expect(hintedTurn5Slow.score).toBeGreaterThan(hintedTurn6Fast.score);
      expect(hintedTurn6Slow.score).toBeGreaterThan(hintedTurn7Fast.score);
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

  describe('matchesLengthFilter & WORD_LENGTH_FILTERS', () => {
    it('exposes 5+ letter filter buckets matching the actual word pool', () => {
      expect(WORD_LENGTH_FILTERS).toEqual([
        { key: 'any', label: 'Any' },
        { key: 'short', label: '5–6', minLength: 5, maxLength: 6 },
        { key: 'medium', label: '7–8', minLength: 7, maxLength: 8 },
        { key: 'long', label: '9+', minLength: 9 },
      ]);
    });

    it('filters short (5-6), medium (7-8), long (9+), and any lengths accurately', () => {
      expect(matchesLengthFilter('FROG', 'short')).toBe(false);
      expect(matchesLengthFilter('WATER', 'short')).toBe(true);
      expect(matchesLengthFilter('PLANET', 'short')).toBe(true);
      expect(matchesLengthFilter('TADPOLE', 'short')).toBe(false);

      expect(matchesLengthFilter('PLANET', 'medium')).toBe(false);
      expect(matchesLengthFilter('TADPOLE', 'medium')).toBe(true);
      expect(matchesLengthFilter('SUNLIGHT', 'medium')).toBe(true);
      expect(matchesLengthFilter('AMPHIBIAN', 'medium')).toBe(false);

      expect(matchesLengthFilter('SUNLIGHT', 'long')).toBe(false);
      expect(matchesLengthFilter('AMPHIBIAN', 'long')).toBe(true);
      expect(matchesLengthFilter('WATER', 'any')).toBe(true);
    });
  });

  describe('extractExpoScriptPaths & detectNewerWebBuild', () => {
    it('extracts deduplicated, sorted Expo web bundle paths from HTML', () => {
      const html = `
        <link rel="preload" href="/_expo/static/js/web/entry-aaa111.js" />
        <script defer src="/_expo/static/js/web/index-bbb222.js"></script>
        <script defer src="/_expo/static/js/web/entry-aaa111.js"></script>
      `;
      expect(extractExpoScriptPaths(html)).toEqual([
        '/_expo/static/js/web/entry-aaa111.js',
        '/_expo/static/js/web/index-bbb222.js',
      ]);
    });

    it('detects when a loaded Expo chunk hash changes in a newer deploy', () => {
      const loaded = [
        '/_expo/static/js/web/__common-1111aa.js',
        '/_expo/static/js/web/entry-2222bb.js',
        '/_expo/static/js/web/index-3333cc.js',
      ];
      expect(detectNewerWebBuild(loaded, [...loaded])).toBeNull();
      expect(
        detectNewerWebBuild(loaded, [
          '/_expo/static/js/web/__common-1111aa.js',
          '/_expo/static/js/web/entry-9999ff.js',
          '/_expo/static/js/web/index-3333cc.js',
        ])
      ).toContain('entry-9999ff.js');
    });

    it('does not falsely trigger on unloaded route chunks when shared chunks match', () => {
      const loadedFromPracticeRoute = [
        '/_expo/static/js/web/__common-1111aa.js',
        '/_expo/static/js/web/entry-2222bb.js',
        '/_expo/static/js/web/practice-4444dd.js',
      ];
      const homeHtmlScripts = [
        '/_expo/static/js/web/__common-1111aa.js',
        '/_expo/static/js/web/entry-2222bb.js',
        '/_expo/static/js/web/index-3333cc.js',
      ];
      expect(detectNewerWebBuild(loadedFromPracticeRoute, homeHtmlScripts)).toBeNull();
      expect(detectNewerWebBuild([], homeHtmlScripts)).toBeNull();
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

  describe('resolveLeaderboardSolveDetails', () => {
    it('returns exact recorded stats when turns and elapsed_seconds are stored', () => {
      const details = resolveLeaderboardSolveDetails(
        { score: 304.3883, turns: 2, elapsed_seconds: 18, hints: 0 },
        5
      );
      expect(details).toEqual({
        turnsLabel: '2',
        timeLabel: '18s',
        hintsLabel: 'None',
        usedHints: false,
        isEstimated: false,
      });
    });

    it('reconstructs turns and time from score for legacy no-hint solves', () => {
      const generated = calculateScoreDetails(5, 2, 0, 18);
      const details = resolveLeaderboardSolveDetails({ score: generated.score }, 5);
      expect(details.turnsLabel).toBe('2');
      expect(details.timeLabel).toBe('18s');
      expect(details.hintsLabel).toBe('None');
      expect(details.isEstimated).toBe(true);
    });

    it('reconstructs exact turns and time for reciprocal overflow scores without stored fields', () => {
      const generated = calculateScoreDetails(5, 6, 0, 45);
      const details = resolveLeaderboardSolveDetails({ score: generated.score }, 5);
      expect(details.turnsLabel).toBe('6');
      expect(details.timeLabel).toBe('45s');
      expect(details.hintsLabel).toBe('None');
      expect(details.isEstimated).toBe(true);

      const exactBoundary = calculateScoreDetails(6, 6, 0, 0);
      const boundaryDetails = resolveLeaderboardSolveDetails({ score: exactBoundary.score }, 6);
      expect(boundaryDetails.turnsLabel).toBe('6');
      expect(boundaryDetails.timeLabel).toBe('0s');
    });

    it('shows wordLength+ turns when legacy no-hint score has zero turn score', () => {
      // Legacy pre-reciprocal score for 45s with 0 turnScore: 10 / (1 + log10(46)) ≈ 3.7555
      const legacyZeroTurnScore = 10 / (1 + Math.log10(46));
      const details = resolveLeaderboardSolveDetails({ score: legacyZeroTurnScore }, 5);
      expect(details.turnsLabel).toBe('5+');
      expect(details.timeLabel).toBe('45s');
      expect(details.isEstimated).toBe(true);
    });

    it('recovers time and hint flag for legacy negative hinted scores', () => {
      const generated = calculateScoreDetails(5, 2, 1, 18);
      const details = resolveLeaderboardSolveDetails({ score: generated.score }, 5);
      expect(details.turnsLabel).toBe('—');
      expect(details.timeLabel).toBe('18s');
      expect(details.hintsLabel).toBe('Used');
      expect(details.usedHints).toBe(true);
      expect(details.isEstimated).toBe(true);
    });
  });
});
