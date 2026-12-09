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
