import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  clearDailyProgress,
  computeStatsFromRecords,
  loadDailyCompletion,
  loadDailyProgress,
  loadPlayerStats,
  loadPracticeStats,
  recordDailySolveStats,
  recordPracticeResult,
  saveDailyCompletion,
  saveDailyProgress,
} from '../game-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

describe('game-storage', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  describe('in-progress daily run persistence', () => {
    it('saves, restores for matching date, and ignores stale dates', async () => {
      await saveDailyProgress({
        date: '2026-12-03',
        targetWord: 'PLANET',
        revealedPrefix: 'PL',
        usedWords: ['POND'],
        turnCount: 1,
        hintCount: 0,
        hintedLettersCount: 0,
        startedAtMs: 1700000000000,
        requestedWords: [],
      });

      const restored = await loadDailyProgress('2026-12-03');
      expect(restored?.revealedPrefix).toBe('PL');
      expect(restored?.usedWords).toEqual(['POND']);

      const stale = await loadDailyProgress('2026-12-04');
      expect(stale).toBeNull();

      await clearDailyProgress();
      expect(await loadDailyProgress('2026-12-03')).toBeNull();
    });
  });

  describe('daily completion summaries', () => {
    it('persists summaries per player identity and falls back to guest summary', async () => {
      const summary = {
        date: '2026-12-03',
        word: 'FROG',
        turnCount: 2,
        hintCount: 0,
        revealedBeforeWin: 2,
        elapsedSeconds: 14,
        score: 204.59,
        scoreDisplay: '204.59',
      };

      await saveDailyCompletion('', summary);
      expect(await loadDailyCompletion('Jeff#ABC123', '2026-12-03')).toEqual(summary);

      const namedSummary = { ...summary, turnCount: 1, scoreDisplay: '305.00' };
      await saveDailyCompletion('Jeff#ABC123', namedSummary);
      expect(await loadDailyCompletion('Jeff#ABC123', '2026-12-03')).toEqual(namedSummary);
    });
  });

  describe('personal streaks and turn distribution', () => {
    it('computes current streak, best streak, averages, and turn distribution', () => {
      const stats = computeStatsFromRecords(
        [
          { date: '2026-11-28', turnCount: 2, hintCount: 0, score: 305, wordLength: 5 },
          { date: '2026-11-29', turnCount: 3, hintCount: 0, score: 204, wordLength: 5 },
          { date: '2026-12-01', turnCount: 1, hintCount: 0, score: 408, wordLength: 5 },
          { date: '2026-12-02', turnCount: 4, hintCount: 1, score: -490, wordLength: 5 },
          { date: '2026-12-03', turnCount: 7, hintCount: 0, score: 5, wordLength: 5 },
        ],
        '2026-12-03'
      );

      expect(stats.gamesPlayed).toBe(5);
      expect(stats.currentStreak).toBe(3); // Dec 1, 2, 3
      expect(stats.bestStreak).toBe(3);
      expect(stats.bestScore).toBe(408);
      expect(stats.noHintRate).toBe(80);
      expect(stats.turnDistribution['1']).toBe(1);
      expect(stats.turnDistribution['2']).toBe(1);
      expect(stats.turnDistribution['3']).toBe(1);
      expect(stats.turnDistribution['4']).toBe(1);
      expect(stats.turnDistribution['6+']).toBe(1);
    });

    it('breaks current streak when the most recent solve is older than yesterday', () => {
      const stats = computeStatsFromRecords(
        [
          { date: '2026-11-28', turnCount: 2, hintCount: 0, score: 305, wordLength: 5 },
          { date: '2026-11-29', turnCount: 3, hintCount: 0, score: 204, wordLength: 5 },
        ],
        '2026-12-03'
      );

      expect(stats.currentStreak).toBe(0);
      expect(stats.bestStreak).toBe(2);
    });

    it('persists and loads player stats by identity', async () => {
      await recordDailySolveStats('Alice#XYZ789', {
        date: '2026-12-03',
        turnCount: 2,
        hintCount: 0,
        score: 305.5,
        wordLength: 5,
      });

      const loaded = await loadPlayerStats('Alice#XYZ789', '2026-12-03');
      expect(loaded.gamesPlayed).toBe(1);
      expect(loaded.currentStreak).toBe(1);
      expect(loaded.bestScore).toBe(305.5);
    });
  });

  describe('practice stats', () => {
    it('tracks solve streaks and resets current streak on skip', async () => {
      expect(await loadPracticeStats()).toEqual({
        currentStreak: 0,
        bestStreak: 0,
        totalSolved: 0,
      });

      await recordPracticeResult(true);
      const afterTwo = await recordPracticeResult(true);
      expect(afterTwo).toEqual({ currentStreak: 2, bestStreak: 2, totalSolved: 2 });

      const afterSkip = await recordPracticeResult(false);
      expect(afterSkip).toEqual({ currentStreak: 0, bestStreak: 2, totalSolved: 2 });
    });
  });
});
