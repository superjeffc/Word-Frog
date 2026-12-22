import worker from '../src/index';

function createMockWotdEnv(dailyWord = 'WATER') {
  const wordsByLen: Record<number, string[]> = {
    5: ['WATER', 'MARSH', 'CRISP', 'BLOOM', 'FLAME', 'SPARK', 'CLOUD', 'STONE', 'TRAIL', 'SWIFT'],
    6: ['GARDEN', 'PLANET', 'MEADOW', 'RIPPLE', 'STREAM', 'SPRING', 'BRIDGE', 'SUNSET', 'PUZZLE', 'HARBOR'],
    7: ['TADPOLE', 'ORCHARD', 'RAINBOW', 'WETLAND', 'CRICKET', 'BLOSSOM', 'COMPASS', 'LANTERN', 'LEAPING', 'LILYPAD'],
    8: ['BULLFROG', 'WOODLAND', 'WATERWAY', 'SUNLIGHT', 'HIGHLAND', 'BLUEBIRD', 'FIREFLYS', 'STARDUST', 'MOUNTAIN', 'FOUNTAIN'],
    9: ['AMPHIBIAN', 'MARSHLAND', 'DRAGONFLY', 'WATERFALL', 'MOONLIGHT', 'SUNFLOWER', 'BACKPACKS', 'CROCODILE', 'BUTTERFLY', 'WATERLILY'],
  };

  const mockDB = {
    prepare: jest.fn((sql: string) => ({
      bind: (...args: any[]) => ({
        sql,
        args,
        first: async () => {
          if (sql.includes('daily_word_overrides')) {
            return { word: dailyWord };
          }
          return null;
        },
        all: async () => ({ results: [] }),
      }),
      all: async () => {
        if (sql.includes('daily_target_word_lengths')) {
          return {
            results: Object.entries(wordsByLen).map(([len, list]) => ({
              len: Number(len),
              cnt: list.length,
            })),
          };
        }
        return { results: [] };
      },
    })),
    batch: jest.fn(async (statements: { args: [number, number] }[]) => {
      return statements.map((stmt) => {
        const [len, rank] = stmt.args;
        const word = wordsByLen[len]?.[rank];
        return { results: word ? [{ word }] : [] };
      });
    }),
  };

  const env = { DB: mockDB as unknown as D1Database };
  const ctx = {
    waitUntil: jest.fn(),
    passThroughOnException: jest.fn(),
  } as unknown as ExecutionContext;

  return { env, ctx, mockDB };
}

describe('word-of-the-day-worker GET /getrush', () => {
  it('returns a deterministic 40-word escalating deck excluding the classic daily word', async () => {
    const { env, ctx } = createMockWotdEnv('WATER');

    const resA = await worker.fetch(
      new Request('https://wordfrogwordoftheday.superjeffc.com/getrush?date=2026-12-22'),
      env as any,
      ctx
    );
    expect(resA.status).toBe(200);
    const jsonA = (await resA.json()) as { date: string; words: string[] };

    expect(jsonA.date).toBe('2026-12-22');
    expect(jsonA.words).toHaveLength(40);
    expect(new Set(jsonA.words).size).toBe(40);
    expect(jsonA.words).not.toContain('WATER');
    expect(jsonA.words[0].length).toBe(5);

    // Same date returns identical deck
    const resB = await worker.fetch(
      new Request('https://wordfrogwordoftheday.superjeffc.com/getrush?date=2026-12-22'),
      env as any,
      ctx
    );
    const jsonB = (await resB.json()) as { date: string; words: string[] };
    expect(jsonB.words).toEqual(jsonA.words);

    // Different date returns a different deck
    const resC = await worker.fetch(
      new Request('https://wordfrogwordoftheday.superjeffc.com/getrush?date=2026-12-23'),
      env as any,
      ctx
    );
    const jsonC = (await resC.json()) as { date: string; words: string[] };
    expect(jsonC.words).not.toEqual(jsonA.words);
  });

  it('falls back deterministically when D1 throws an error', async () => {
    const brokenEnv = {
      DB: {
        prepare: () => {
          throw new Error('D1 unavailable');
        },
      },
    };
    const ctx = {
      waitUntil: jest.fn(),
      passThroughOnException: jest.fn(),
    } as unknown as ExecutionContext;

    const res = await worker.fetch(
      new Request('https://wordfrogwordoftheday.superjeffc.com/getrush?date=2026-12-24'),
      brokenEnv as any,
      ctx
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { date: string; words: string[] };
    expect(json.date).toBe('2026-12-24');
    expect(json.words).toHaveLength(40);
    expect(new Set(json.words).size).toBe(40);
  });
});
