import {
  buildFallbackRushDeck,
  buildRushShareText,
  calculateRushWordPoints,
  fetchDailyRushDeck,
  formatRushScore,
  formatRushTimer,
  getRushTimeBonus,
} from '@/constants/rush-utils';

describe('rush-utils scoring and timing', () => {
  it('computes word points with early leap bonus and capped streak bonus', () => {
    // 6-letter word solved after only 1 letter revealed, streak 1 -> 100 + 5*25 + 0 = 225
    expect(
      calculateRushWordPoints({ wordLength: 6, revealedBeforeWin: 1, newStreak: 1 })
    ).toEqual({
      totalPoints: 225,
      basePoints: 100,
      leapBonus: 125,
      streakBonus: 0,
    });

    // 5-letter word solved on last letter (4 revealed -> 1 unrevealed), streak 3 -> 100 + 25 + 50 = 175
    expect(
      calculateRushWordPoints({ wordLength: 5, revealedBeforeWin: 4, newStreak: 3 })
    ).toEqual({
      totalPoints: 175,
      basePoints: 100,
      leapBonus: 25,
      streakBonus: 50,
    });

    // Streak bonus caps at 5 steps (+125) even on huge streaks
    expect(
      calculateRushWordPoints({ wordLength: 5, revealedBeforeWin: 5, newStreak: 12 })
    ).toEqual({
      totalPoints: 225,
      basePoints: 100,
      leapBonus: 0,
      streakBonus: 125,
    });
  });

  it('tapers time bonuses after 10 and 20 words', () => {
    expect(getRushTimeBonus(1)).toBe(8);
    expect(getRushTimeBonus(10)).toBe(8);
    expect(getRushTimeBonus(11)).toBe(6);
    expect(getRushTimeBonus(20)).toBe(6);
    expect(getRushTimeBonus(21)).toBe(4);
  });

  it('formats Rush scores and countdown timers cleanly', () => {
    expect(formatRushScore(0)).toBe('0');
    expect(formatRushScore(950)).toBe('950');
    expect(formatRushScore(1425)).toBe('1,425');
    expect(formatRushScore(12345)).toBe('12,345');

    expect(formatRushTimer(60000)).toBe('60s');
    expect(formatRushTimer(10000)).toBe('10s');
    expect(formatRushTimer(9400)).toBe('9.4s');
    expect(formatRushTimer(0)).toBe('0.0s');
    expect(formatRushTimer(-500)).toBe('0.0s');
  });

  it('generates deterministic deduplicated fallback decks per date', () => {
    const deckA = buildFallbackRushDeck('2026-12-22');
    const deckB = buildFallbackRushDeck('2026-12-22');
    const deckOther = buildFallbackRushDeck('2026-12-23');

    expect(deckA).toEqual(deckB);
    expect(deckA).not.toEqual(deckOther);
    expect(deckA.length).toBe(40);
    expect(new Set(deckA).size).toBe(40);
    // Escalating start: first words are 5 letters
    expect(deckA[0].length).toBe(5);
  });

  it('builds spoiler-free Daily and Random Rush share text', () => {
    const dailyShare = buildRushShareText({
      mode: 'daily',
      date: '2026-12-22',
      score: 1425,
      wordsSolved: 6,
      bestStreak: 4,
      peeks: 1,
      skips: 0,
      durationSeconds: 95,
    });

    expect(dailyShare).toContain('#WordFrog Daily Rush (2026-12-22)');
    expect(dailyShare).toContain('🐸🐸🐸🐸🐸🐸');
    expect(dailyShare).toContain('Score: 1,425 pts');
    expect(dailyShare).toContain('Peeks: 1');
    expect(dailyShare).toContain('wordfrog.superjeffc.com/rush');
  });

  it('fetches Daily Rush deck from API and falls back deterministically on failure', async () => {
    const originalFetch = global.fetch;
    jest.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const apiWords = [
        'WATER', 'MARSH', 'CRISP', 'BLOOM', 'FLAME',
        'GARDEN', 'PLANET', 'MEADOW', 'RIPPLE', 'STREAM',
      ];
      global.fetch = jest.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({ date: '2026-12-22', words: apiWords }),
      }) as any;

      const live = await fetchDailyRushDeck('2026-12-22');
      expect(live.fromFallback).toBe(false);
      expect(live.words).toEqual(apiWords);

      global.fetch = jest.fn().mockRejectedValueOnce(new Error('Offline')) as any;
      const fallback = await fetchDailyRushDeck('2026-12-22');
      expect(fallback.fromFallback).toBe(true);
      expect(fallback.words).toEqual(buildFallbackRushDeck('2026-12-22'));
    } finally {
      global.fetch = originalFetch;
      jest.restoreAllMocks();
    }
  });
});
