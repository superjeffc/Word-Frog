import worker, { type Env } from '../src/index';
import { PROFANITY_ERROR_MESSAGE } from '../../constants/profanity-filter';

function createMockEnv() {
  const insertedRows: { username: string; score: number; date: string; uuid?: string }[] = [];

  const mockDB = {
    prepare: jest.fn((sql: string) => ({
      bind: (...args: any[]) => ({
        first: async () => null,
        all: async () => ({ results: [] }),
        run: async () => {
          if (sql.includes('INSERT INTO leaderboard')) {
            insertedRows.push({
              username: args[0],
              score: args[1],
              date: args[2],
              uuid: sql.includes('uuid') ? args[3] : undefined,
            });
          }
          return { meta: { changes: 1 } };
        },
      }),
      first: async () => null,
      all: async () => ({ results: [] }),
      run: async () => ({ meta: { changes: 1 } }),
    })),
  };

  const mockKV = {
    get: jest.fn(async () => '0'),
    put: jest.fn(async () => {}),
  };

  const env = {
    DB: mockDB as unknown as D1Database,
    STATS_KV: mockKV as unknown as KVNamespace,
  } as Env;

  const ctx = {
    waitUntil: jest.fn(),
    passThroughOnException: jest.fn(),
  } as unknown as ExecutionContext;

  return { env, ctx, insertedRows, mockDB };
}

async function postSubmit(
  env: Env,
  ctx: ExecutionContext,
  body: Record<string, unknown>
): Promise<{ status: number; json: any }> {
  const req = new Request('https://wordfrogleaderboard.superjeffc.com/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const res = await worker.fetch(req, env, ctx);
  return { status: res.status, json: await res.json() };
}

describe('leaderboard-worker POST /submit profanity filter', () => {
  it.each([
    'fuck#ABC123',
    'Sh1t#ABC123',
    'a$$#ABC123',
    '$h!t#ABC123',
    'f.u.c.k#ABC123',
    'f u c k#ABC123',
    'f@cking#ABC123',
    'b*tch#ABC123',
    'BigAss#ABC123',
    'f#uck',
    'sh#t#ABC123',
    'N1663r#ABC123',
    'fück#ABC123',
  ])('rejects profane username "%s" with 400 and does not write to D1', async (username) => {
    const { env, ctx, insertedRows } = createMockEnv();
    const res = await postSubmit(env, ctx, {
      username,
      score: 305.5,
      date: '2026-12-09',
      uuid: '11111111-1111-1111-1111-111111111111',
    });

    expect(res.status).toBe(400);
    expect(res.json).toEqual({
      error: PROFANITY_ERROR_MESSAGE,
      code: 'PROFANITY_NOT_ALLOWED',
    });
    expect(insertedRows).toHaveLength(0);
  });

  it.each(['', '   ', '#ABC123', '!!!#ABC123'])(
    'rejects empty or symbol-only username "%s" with 400 Invalid name',
    async (username) => {
      const { env, ctx, insertedRows } = createMockEnv();
      const res = await postSubmit(env, ctx, {
        username,
        score: 305.5,
        date: '2026-12-09',
      });

      expect(res.status).toBe(400);
      expect(res.json).toEqual({ error: 'Invalid name' });
      expect(insertedRows).toHaveLength(0);
    }
  );

  it.each([
    ['Jeff#ABC123', 'Jeff#ABC123'],
    ['Cassie#ABC123', 'Cassie#ABC123'],
    ['Peacock#XYZ789', 'Peacock#XYZ789'],
    ['Josh17#ABC123', 'Josh17#ABC123'],
    ['Ishita#ABC123', 'Ishita#ABC123'],
    // Clean base name whose random 6-char tag happens to contain letters like ASS or FUCK
    ['Alice#ASS123', 'Alice#ASS123'],
    ['Alice#FUCK99', 'Alice#FUCK99'],
    // Anonymous UUID auto-submission
    ['11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111'],
  ])('accepts clean username "%s" and persists "%s"', async (username, expectedStored) => {
    const { env, ctx, insertedRows } = createMockEnv();
    const res = await postSubmit(env, ctx, {
      username,
      score: 305.5,
      date: '2026-12-09',
      uuid: '11111111-1111-1111-1111-111111111111',
    });

    expect(res.status).toBe(201);
    expect(res.json).toEqual({ success: true });
    expect(insertedRows).toHaveLength(1);
    expect(insertedRows[0].username).toBe(expectedStored);
  });
});

describe('leaderboard-worker Daily Rush endpoints', () => {
  function createRushMockEnv() {
    const rushRows: {
      username: string;
      score: number;
      words_solved: number;
      best_streak: number;
      guesses: number;
      peeks: number;
      skips: number;
      duration_seconds: number;
      game_date: string;
      uuid?: string;
    }[] = [];

    const mockDB = {
      prepare: jest.fn((sql: string) => ({
        bind: (...args: any[]) => ({
          first: async () => {
            if (sql.includes('COUNT(*) as total_today') && sql.includes('rush_leaderboard')) {
              return { total_today: rushRows.length };
            }
            if (sql.includes('LOWER(username) = LOWER(?)') && sql.includes('rush_leaderboard')) {
              return (
                rushRows.find((r) => r.username.toLowerCase() === String(args[1]).toLowerCase()) ||
                null
              );
            }
            if (sql.includes('COUNT(*) + 1 as rank') && sql.includes('rush_leaderboard')) {
              return { rank: 12 };
            }
            return null;
          },
          all: async () => {
            if (sql.includes('FROM rush_leaderboard')) {
              return { results: rushRows };
            }
            return { results: [] };
          },
          run: async () => {
            if (sql.includes('INSERT INTO rush_leaderboard')) {
              rushRows.push({
                username: args[0],
                score: args[1],
                words_solved: args[2],
                best_streak: args[3],
                guesses: args[4],
                peeks: args[5],
                skips: args[6],
                duration_seconds: args[7],
                game_date: args[8],
                uuid: args[9],
              });
            }
            return { meta: { changes: 1 } };
          },
        }),
        first: async () => null,
        all: async () => ({ results: [] }),
        run: async () => ({ meta: { changes: 1 } }),
      })),
    };

    const mockKV = {
      get: jest.fn(async () => '42'),
      put: jest.fn(async () => {}),
    };

    return {
      env: {
        DB: mockDB as unknown as D1Database,
        STATS_KV: mockKV as unknown as KVNamespace,
      } as Env,
      ctx: {
        waitUntil: jest.fn(),
        passThroughOnException: jest.fn(),
      } as unknown as ExecutionContext,
      rushRows,
    };
  }

  it('rejects profane usernames and invalid scores on POST /rush-submit', async () => {
    const { env, ctx, rushRows } = createRushMockEnv();

    const profaneRes = await worker.fetch(
      new Request('https://wordfrogleaderboard.superjeffc.com/rush-submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'sh1t#ABC123',
          score: 1200,
          date: '2026-12-22',
          uuid: '33333333-3333-3333-3333-333333333333',
        }),
      }),
      env,
      ctx
    );
    expect(profaneRes.status).toBe(400);
    expect(await profaneRes.json()).toEqual({
      error: PROFANITY_ERROR_MESSAGE,
      code: 'PROFANITY_NOT_ALLOWED',
    });

    const badScoreRes = await worker.fetch(
      new Request('https://wordfrogleaderboard.superjeffc.com/rush-submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'Jeff#ABC123',
          score: -50,
          date: '2026-12-22',
        }),
      }),
      env,
      ctx
    );
    expect(badScoreRes.status).toBe(400);
    expect(rushRows).toHaveLength(0);
  });

  it('persists Rush runs and returns masked top entries and user_rank on GET /rush-leaderboard', async () => {
    const { env, ctx, rushRows } = createRushMockEnv();

    const submitRes = await worker.fetch(
      new Request('https://wordfrogleaderboard.superjeffc.com/rush-submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'Jeff#ABC123',
          score: 1425,
          words_solved: 7,
          best_streak: 5,
          guesses: 21,
          peeks: 1,
          skips: 1,
          duration_seconds: 102,
          date: '2026-12-22',
          uuid: '44444444-4444-4444-4444-444444444444',
        }),
      }),
      env,
      ctx
    );
    expect(submitRes.status).toBe(201);
    expect(rushRows).toHaveLength(1);

    // Also add an anonymous UUID run to verify privacy masking
    rushRows.push({
      username: '55555555-5555-5555-5555-555555555555',
      score: 600,
      words_solved: 3,
      best_streak: 2,
      guesses: 10,
      peeks: 0,
      skips: 0,
      duration_seconds: 75,
      game_date: '2026-12-22',
      uuid: '55555555-5555-5555-5555-555555555555',
    });

    const getRes = await worker.fetch(
      new Request(
        'https://wordfrogleaderboard.superjeffc.com/rush-leaderboard?date=2026-12-22&v=2&username=Jeff%23ABC123'
      ),
      env,
      ctx
    );
    expect(getRes.status).toBe(200);
    const json = (await getRes.json()) as any;
    expect(json.players).toHaveLength(2);
    expect(json.players[0].username).toBe('Jeff#ABC123');
    expect(json.players[0].words_solved).toBe(7);
    expect(json.players[1].username).toBe('Anonymous Frog');
    expect(json.stats).toEqual({ total_today: 2, total_all_time: 42 });
    expect(json.user_rank).toMatchObject({ rank: 12, username: 'Jeff#ABC123', score: 1425 });
  });
});
