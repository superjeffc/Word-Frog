import { env, createExecutionContext, waitOnExecutionContext, SELF } from 'cloudflare:test';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import worker, { resetLengthCountsCache } from './index';

declare global {
  namespace Cloudflare {
    interface Env {
      DICTIONARY_KV: KVNamespace;
      DB: D1Database;
      GITHUB_TOKEN?: string;
      GITHUB_REPO?: string;
    }
  }
}

describe('Dictionary Worker', () => {
  const MOCK_ORIGIN = "https://wordfrog.superjeffc.com";
  const LOCAL_ORIGIN = "http://localhost:3000";
  const INVALID_ORIGIN = "https://evil.com";

  const setupFetchMock = () => {
    const fetchMock = vi.fn().mockImplementation((input: string | URL | Request) => {
      const targetUrl = typeof input === 'string' || input instanceof URL ? new URL(input.toString()) : new URL(input.url);
      if (targetUrl.hostname === 'wordfrogwordoftheday.superjeffc.com') {
        return Promise.resolve(new Response(JSON.stringify({ word: 'frog' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        }));
      }
      return Promise.reject(new Error("Network Error"));
    });
    vi.stubGlobal('fetch', fetchMock);
  };

  const seedTargetWordsD1 = async () => {
    await env.DB.batch([
      env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS daily_target_words (
          id INTEGER PRIMARY KEY,
          word TEXT NOT NULL,
          len INTEGER,
          len_rank INTEGER
        )`
      ),
      env.DB.prepare(
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_target_words_len_rank
          ON daily_target_words (len, len_rank)`
      ),
      env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS daily_target_word_lengths (
          len INTEGER PRIMARY KEY,
          cnt INTEGER NOT NULL
        )`
      ),
      env.DB.prepare('DELETE FROM daily_target_words'),
      env.DB.prepare('DELETE FROM daily_target_word_lengths'),
      env.DB.prepare(
        `INSERT INTO daily_target_words (id, word, len, len_rank) VALUES
          (0, 'MARSH', 5, 0),
          (1, 'LOTUS', 5, 1),
          (2, 'GARDEN', 6, 0),
          (3, 'AMPHIBIAN', 9, 0)`
      ),
      env.DB.prepare(
        `INSERT INTO daily_target_word_lengths (len, cnt) VALUES
          (5, 2),
          (6, 1),
          (9, 1)`
      ),
    ]);
    resetLengthCountsCache();
  };

  beforeAll(async () => {
    // Populate KV and D1 mocks for tests
    await env.DICTIONARY_KV.put('APPLE', 'true');
    await env.DICTIONARY_KV.put('BANANA', 'true');
    await seedTargetWordsD1();
    setupFetchMock();
  });

  afterEach(() => {
    vi.clearAllMocks();
    resetLengthCountsCache();
    setupFetchMock();
  });

  it('responds with 404 for unknown paths', async () => {
    const request = new Request('http://localhost/', {
        headers: { Origin: MOCK_ORIGIN }
    });
    const ctx = createExecutionContext();
    // @ts-ignore
    const response = await worker.fetch(request, env, ctx);
    await waitOnExecutionContext(ctx);

    expect(response.status).toBe(404);
    const text = await response.text();
    expect(text).toContain('Not Found');
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(MOCK_ORIGIN);
  });

  describe('CORS', () => {
    it('handles OPTIONS request for valid origin', async () => {
      const request = new Request('http://localhost/validate', {
          method: 'OPTIONS',
          headers: { Origin: MOCK_ORIGIN }
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(200);
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe(MOCK_ORIGIN);
    });

    it('handles OPTIONS request for localhost origin', async () => {
      const request = new Request('http://localhost/validate', {
          method: 'OPTIONS',
          headers: { Origin: LOCAL_ORIGIN }
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(200);
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe(LOCAL_ORIGIN);
    });

    it('rejects OPTIONS request for invalid origin', async () => {
      const request = new Request('http://localhost/validate', {
          method: 'OPTIONS',
          headers: { Origin: INVALID_ORIGIN }
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(403);
    });
  });

  describe('/validate endpoint', () => {
    it('validates a known word', async () => {
      const request = new Request('http://localhost/validate', {
          method: 'POST',
          headers: {
            Origin: MOCK_ORIGIN,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ word: 'apple' })
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(200);
      const data = await response.json() as any;
      expect(data.valid).toBe(true);
    });

    it('rejects an unknown word', async () => {
      const request = new Request('http://localhost/validate', {
          method: 'POST',
          headers: {
            Origin: MOCK_ORIGIN,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ word: 'xyzzy' })
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(200);
      const data = await response.json() as any;
      expect(data.valid).toBe(false);
    });

    it('rejects malformed words', async () => {
      const request = new Request('http://localhost/validate', {
          method: 'POST',
          headers: {
            Origin: MOCK_ORIGIN,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ word: 'a123' })
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(200);
      const data = await response.json() as any;
      expect(data.valid).toBe(false);
    });

    it('handles missing body', async () => {
      const request = new Request('http://localhost/validate', {
          method: 'POST',
          headers: { Origin: MOCK_ORIGIN }
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(400);
    });

    it('handles missing word parameter', async () => {
      const request = new Request('http://localhost/validate', {
          method: 'POST',
          headers: {
            Origin: MOCK_ORIGIN,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ somethingElse: 'apple' })
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(400);
      const data = await response.json() as any;
      expect(data.error).toBe('Missing word parameter');
    });
  });

  describe('/random endpoint', () => {
    it('returns a random word directly from D1 with zero external fetch calls', async () => {
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);

      const request = new Request('http://localhost/random', {
          method: 'GET',
          headers: { Origin: MOCK_ORIGIN }
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(200);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      const data = await response.json() as any;
      expect(['MARSH', 'LOTUS', 'GARDEN', 'AMPHIBIAN']).toContain(data.word);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('returns a 5+ letter fallback word if D1 lookup fails', async () => {
      const brokenEnv = {
        ...env,
        DB: undefined,
      };

      const request = new Request('http://localhost/random', {
          method: 'GET',
          headers: { Origin: MOCK_ORIGIN }
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, brokenEnv, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(200);
      const data = await response.json() as any;
      expect(data.error).toBe('Failed to fetch random word, using fallback');
      const fallbacks = ["WATER", "GREEN", "CROAK", "MARSH", "RIVER", "LOTUS", "GARDEN", "PLANET"];
      expect(fallbacks).toContain(data.word);
      expect(data.word.length).toBeGreaterThanOrEqual(5);
    });

    it('filters random words by minLength and maxLength directly via D1 index', async () => {
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);

      const request = new Request('http://localhost/random?minLength=5&maxLength=6', {
        method: 'GET',
        headers: { Origin: MOCK_ORIGIN },
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, env, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(200);
      const data = (await response.json()) as any;
      expect(['MARSH', 'LOTUS', 'GARDEN']).toContain(data.word);
      expect(data.word.length).toBeGreaterThanOrEqual(5);
      expect(data.word.length).toBeLessThanOrEqual(6);
      expect(fetchSpy).not.toHaveBeenCalled();

      // Exact length filter (9 letters -> only AMPHIBIAN in seeded test table)
      const exactReq = new Request('http://localhost/random?minLength=9&maxLength=9', {
        method: 'GET',
        headers: { Origin: MOCK_ORIGIN },
      });
      const ctx2 = createExecutionContext();
      // @ts-ignore
      const exactRes = await worker.fetch(exactReq, env, ctx2);
      await waitOnExecutionContext(ctx2);

      expect(exactRes.status).toBe(200);
      const exactData = (await exactRes.json()) as any;
      expect(exactData.word).toBe('AMPHIBIAN');
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe('/request-word endpoint', () => {
    const createTestEnv = (overrides: Partial<Cloudflare.Env> = {}) => ({
      ...env,
      GITHUB_TOKEN: 'ghp_test_token',
      GITHUB_REPO: 'superjeffc/Word-Frog',
      ...overrides,
    });

    const mockGitHubFetch = (options?: {
      openIssues?: Array<{ number: number; title: string; html_url: string }>;
      createStatus?: number;
      createdIssueNumber?: number;
    }) => {
      const openIssues = options?.openIssues ?? [];
      const createStatus = options?.createStatus ?? 201;
      const createdIssueNumber = options?.createdIssueNumber ?? 42;

      const fetchMock = vi.fn().mockImplementation((input: string | URL | Request, init?: RequestInit) => {
        const targetUrl =
          typeof input === 'string' || input instanceof URL
            ? new URL(input.toString())
            : new URL(input.url);

        if (targetUrl.hostname === 'api.github.com' && targetUrl.pathname === '/repos/superjeffc/Word-Frog/issues') {
          const method = (init?.method || 'GET').toUpperCase();
          if (method === 'GET') {
            return Promise.resolve(
              new Response(JSON.stringify(openIssues), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              })
            );
          }
          if (method === 'POST') {
            if (createStatus >= 400) {
              return Promise.resolve(
                new Response(JSON.stringify({ message: 'GitHub error' }), {
                  status: createStatus,
                  headers: { 'Content-Type': 'application/json' },
                })
              );
            }
            return Promise.resolve(
              new Response(
                JSON.stringify({
                  number: createdIssueNumber,
                  html_url: `https://github.com/superjeffc/Word-Frog/issues/${createdIssueNumber}`,
                }),
                {
                  status: createStatus,
                  headers: { 'Content-Type': 'application/json' },
                }
              )
            );
          }
        }

        return Promise.reject(new Error(`Unexpected fetch URL: ${targetUrl.toString()}`));
      });

      vi.stubGlobal('fetch', fetchMock);
      return fetchMock;
    };

    it('rejects requests from disallowed origins with 403', async () => {
      const request = new Request('http://localhost/request-word', {
        method: 'POST',
        headers: {
          Origin: INVALID_ORIGIN,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ word: 'rizz' }),
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, createTestEnv(), ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(403);
    });

    it('rejects invalid JSON body with 400', async () => {
      const request = new Request('http://localhost/request-word', {
        method: 'POST',
        headers: { Origin: MOCK_ORIGIN, 'Content-Type': 'application/json' },
        body: 'not-json',
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, createTestEnv(), ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(400);
    });

    it('validates word format, length, repeated letters, and note length', async () => {
      const invalidPayloads = [
        {},
        { word: '   ' },
        { word: 'a' },
        { word: 'abc123' },
        { word: 'abcdefghijklmnopqrstuvwxyz' },
        { word: 'aaaa' },
        { word: 'boooo' },
        { word: 'rizz', note: 123 },
        { word: 'rizz', note: 'x'.repeat(281) },
      ];

      for (const payload of invalidPayloads) {
        const request = new Request('http://localhost/request-word', {
          method: 'POST',
          headers: { Origin: MOCK_ORIGIN, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const ctx = createExecutionContext();
        // @ts-ignore
        const response = await worker.fetch(request, createTestEnv(), ctx);
        await waitOnExecutionContext(ctx);
        expect(response.status).toBe(400);
      }
    });

    it('rejects a word that is already in DICTIONARY_KV with 409', async () => {
      const fetchMock = mockGitHubFetch();
      const request = new Request('http://localhost/request-word', {
        method: 'POST',
        headers: {
          Origin: MOCK_ORIGIN,
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.1',
        },
        body: JSON.stringify({ word: 'apple' }),
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, createTestEnv(), ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(409);
      const data = (await response.json()) as any;
      expect(data.status).toBe('already_in_dictionary');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('returns 503 when GITHUB_TOKEN is not configured', async () => {
      const request = new Request('http://localhost/request-word', {
        method: 'POST',
        headers: {
          Origin: MOCK_ORIGIN,
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.2',
        },
        body: JSON.stringify({ word: 'unconfiguredword' }),
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, createTestEnv({ GITHUB_TOKEN: undefined }), ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(503);
    });

    it('opens a GitHub issue with sanitized note and deduplicates subsequent requests', async () => {
      const fetchMock = mockGitHubFetch({ createdIssueNumber: 77 });
      const testEnv = createTestEnv();

      const request = new Request('http://localhost/request-word', {
        method: 'POST',
        headers: {
          Origin: MOCK_ORIGIN,
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.10',
        },
        body: JSON.stringify({
          word: '  rizz ',
          note: 'Popular slang ```breakout``` @everyone #1',
          mode: 'daily',
        }),
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, testEnv, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(201);
      const data = (await response.json()) as any;
      expect(data.success).toBe(true);
      expect(data.status).toBe('submitted');
      expect(data.word).toBe('RIZZ');
      expect(data.issueNumber).toBe(77);

      // Verify GitHub POST payload
      const postCall = fetchMock.mock.calls.find(([, init]) => (init?.method || 'GET') === 'POST');
      expect(postCall).toBeDefined();
      const postBody = JSON.parse(postCall![1].body as string);
      expect(postBody.title).toBe('[Dictionary Request] RIZZ');
      expect(postBody.labels).toEqual(['dictionary-request']);
      expect(postBody.body).toContain('````text');
      expect(postBody.body).toContain("Popular slang '''breakout''' @everyone #1");
      expect(postBody.body).not.toContain('```breakout```');
      expect(postBody.body).toContain('**Game Mode:** Daily');

      // Second request for the same word hits KV dedupe without calling GitHub again
      fetchMock.mockClear();
      const duplicateRequest = new Request('http://localhost/request-word', {
        method: 'POST',
        headers: {
          Origin: MOCK_ORIGIN,
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.11',
        },
        body: JSON.stringify({ word: 'RIZZ' }),
      });
      const ctx2 = createExecutionContext();
      // @ts-ignore
      const dupResponse = await worker.fetch(duplicateRequest, testEnv, ctx2);
      await waitOnExecutionContext(ctx2);

      expect(dupResponse.status).toBe(409);
      const dupData = (await dupResponse.json()) as any;
      expect(dupData.status).toBe('already_requested');
      expect(dupData.issueNumber).toBe(77);
      expect(fetchMock).not.toHaveBeenCalled();

      // Ensure SUGGESTED:RIZZ does not make RIZZ valid in /validate
      const validateReq = new Request('http://localhost/validate', {
        method: 'POST',
        headers: { Origin: MOCK_ORIGIN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ word: 'RIZZ' }),
      });
      const ctx3 = createExecutionContext();
      // @ts-ignore
      const validateRes = await worker.fetch(validateReq, testEnv, ctx3);
      await waitOnExecutionContext(ctx3);
      expect(((await validateRes.json()) as any).valid).toBe(false);
    });

    it('allows mobile native requests without an Origin header', async () => {
      mockGitHubFetch({ createdIssueNumber: 88 });
      const request = new Request('http://localhost/request-word', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.15',
        },
        body: JSON.stringify({ word: 'yeet', mode: 'practice' }),
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, createTestEnv(), ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(201);
      const data = (await response.json()) as any;
      expect(data.word).toBe('YEET');
    });

    it('deduplicates against open GitHub issues when KV cache is empty and backfills KV', async () => {
      const fetchMock = mockGitHubFetch({
        openIssues: [
          {
            number: 99,
            title: '[Dictionary Request] BESTIE',
            html_url: 'https://github.com/superjeffc/Word-Frog/issues/99',
          },
        ],
      });
      const testEnv = createTestEnv();

      const request = new Request('http://localhost/request-word', {
        method: 'POST',
        headers: {
          Origin: MOCK_ORIGIN,
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.20',
        },
        body: JSON.stringify({ word: 'bestie' }),
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, testEnv, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(409);
      const data = (await response.json()) as any;
      expect(data.status).toBe('already_requested');
      expect(data.issueNumber).toBe(99);
      // Should only have done GET, not POST
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Verify KV was backfilled
      const backfilled = await testEnv.DICTIONARY_KV.get('SUGGESTED:BESTIE');
      expect(backfilled).not.toBeNull();
    });

    it('returns 502 and does not cache suggestion when GitHub issue creation fails', async () => {
      mockGitHubFetch({ createStatus: 500 });
      const testEnv = createTestEnv();

      const request = new Request('http://localhost/request-word', {
        method: 'POST',
        headers: {
          Origin: MOCK_ORIGIN,
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.30',
        },
        body: JSON.stringify({ word: 'glamping' }),
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const response = await worker.fetch(request, testEnv, ctx);
      await waitOnExecutionContext(ctx);

      expect(response.status).toBe(502);
      const cached = await testEnv.DICTIONARY_KV.get('SUGGESTED:GLAMPING');
      expect(cached).toBeNull();
    });

    it('enforces per-IP hourly rate limit (5 requests/hour)', async () => {
      mockGitHubFetch({ createdIssueNumber: 101 });
      const testEnv = createTestEnv();
      const words = ['ALPHAWORD', 'BETAWORD', 'GAMMAWORD', 'DELTAWORD', 'EPSILONWORD'];

      for (const word of words) {
        const req = new Request('http://localhost/request-word', {
          method: 'POST',
          headers: {
            Origin: MOCK_ORIGIN,
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '198.51.100.55',
          },
          body: JSON.stringify({ word }),
        });
        const ctx = createExecutionContext();
        // @ts-ignore
        const res = await worker.fetch(req, testEnv, ctx);
        await waitOnExecutionContext(ctx);
        expect(res.status).toBe(201);
      }

      // 6th request from same IP within the same hour should be rate limited
      const blockedReq = new Request('http://localhost/request-word', {
        method: 'POST',
        headers: {
          Origin: MOCK_ORIGIN,
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.55',
        },
        body: JSON.stringify({ word: 'ZETAWORD' }),
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const blockedRes = await worker.fetch(blockedReq, testEnv, ctx);
      await waitOnExecutionContext(ctx);

      expect(blockedRes.status).toBe(429);
      expect(blockedRes.headers.get('Retry-After')).toBeTruthy();
      const data = (await blockedRes.json()) as any;
      expect(data.status).toBe('rate_limited');
    });

    it('enforces global daily rate limit', async () => {
      mockGitHubFetch();
      const testEnv = createTestEnv();
      const todayKey = `RATELIMIT:GLOBAL:${new Date().toISOString().slice(0, 10)}`;
      await testEnv.DICTIONARY_KV.put(todayKey, '50');

      const req = new Request('http://localhost/request-word', {
        method: 'POST',
        headers: {
          Origin: MOCK_ORIGIN,
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.99',
        },
        body: JSON.stringify({ word: 'OVERLIMIT' }),
      });
      const ctx = createExecutionContext();
      // @ts-ignore
      const res = await worker.fetch(req, testEnv, ctx);
      await waitOnExecutionContext(ctx);

      expect(res.status).toBe(429);
      expect(res.headers.get('Retry-After')).toBeTruthy();
      const data = (await res.json()) as any;
      expect(data.status).toBe('rate_limited');
    });
  });
});
