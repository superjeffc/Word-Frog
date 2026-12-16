// Emergency fallback only if D1 is transiently unreachable on a cold cache miss
const FALLBACK_WORDS = [
  'FROGGY',
  'LEAPING',
  'LILYPAD',
  'GARDEN',
  'BRIDGE',
  'SUNSET',
  'PLANET',
  'PUZZLE',
  'MEADOW',
  'HARBOR',
  'COMPASS',
  'LANTERN',
] as const;

const CACHE_TTL_SEC = 900; // 15 minutes (keeps D1 load near-zero while letting overrides take effect quickly)
const MAX_ISOLATE_CACHE_ENTRIES = 64;

interface IsolateEntry {
  word: string;
  expiresAt: number;
}

const isolateWordCache = new Map<string, IsolateEntry>();

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
};

function readIsolateCache(dateKey: string): string | null {
  const hit = isolateWordCache.get(dateKey);
  if (!hit) return null;
  if (Date.now() >= hit.expiresAt) {
    isolateWordCache.delete(dateKey);
    return null;
  }
  return hit.word;
}

function writeIsolateCache(dateKey: string, word: string): void {
  if (isolateWordCache.size >= MAX_ISOLATE_CACHE_ENTRIES) {
    const now = Date.now();
    for (const [k, v] of isolateWordCache.entries()) {
      if (v.expiresAt <= now) isolateWordCache.delete(k);
    }
    while (isolateWordCache.size >= MAX_ISOLATE_CACHE_ENTRIES) {
      const oldest = isolateWordCache.keys().next().value;
      if (!oldest) break;
      isolateWordCache.delete(oldest);
    }
  }
  isolateWordCache.set(dateKey, {
    word,
    expiresAt: Date.now() + CACHE_TTL_SEC * 1000,
  });
}

function parseDateSeed(rawDate: string | null): {
  dateKey: string;
  scrambled: number;
  hasExplicitDate: boolean;
} {
  const hasExplicitDate = Boolean(rawDate && rawDate.trim());
  const now = new Date();
  let dateObj = hasExplicitDate ? new Date(rawDate!.trim()) : now;
  if (Number.isNaN(dateObj.getTime())) {
    dateObj = now;
  }

  const year = dateObj.getUTCFullYear();
  const month = dateObj.getUTCMonth() + 1;
  const day = dateObj.getUTCDate();
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  // Exact same deterministic LCG seed as the original array-based Worker
  const seed = year * 10000 + month * 100 + day;
  const scrambled = (seed * 1664525 + 1013904223) % 4294967296;
  return { dateKey, scrambled, hasExplicitDate };
}

function computeClientCacheTtl(hasExplicitDate: boolean): number {
  if (hasExplicitDate) return CACHE_TTL_SEC;
  // When no ?date= param is sent, never cache past the next UTC midnight
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const nextMidnightMs = (Math.floor(now / dayMs) + 1) * dayMs;
  const secsUntilMidnight = Math.max(1, Math.floor((nextMidnightMs - now) / 1000));
  return Math.min(CACHE_TTL_SEC, secsUntilMidnight);
}

async function lookupWordFromD1(db: D1Database, dateKey: string, scrambled: number): Promise<string | null> {
  // Single round-trip indexed lookup (uses INTEGER PRIMARY KEY MAX(id)+1 instead of a full COUNT(*) scan)
  const row = await db
    .prepare(
      `SELECT COALESCE(
         (SELECT word FROM daily_word_overrides WHERE date = ?1),
         (SELECT word FROM daily_target_words WHERE id = (?2 % (SELECT MAX(id) + 1 FROM daily_target_words)))
       ) AS word`
    )
    .bind(dateKey, scrambled)
    .first<{ word: string | null }>();

  if (row?.word) {
    return row.word.trim().toUpperCase();
  }
  return null;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // 1. Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    // 2. Health check
    if (url.pathname === '/' || url.pathname === '') {
      return new Response(
        JSON.stringify({
          status: 'online',
          message: 'Word Frog Word of the day API is leaping!',
          date: new Date().toISOString(),
        }),
        { headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } }
      );
    }

    // 3. GET: Fetch today's (or specified date's) word
    if (request.method === 'GET' && url.pathname === '/getword') {
      const { dateKey, scrambled, hasExplicitDate } = parseDateSeed(url.searchParams.get('date'));
      const clientTtl = computeClientCacheTtl(hasExplicitDate);

      // Layer 1: In-isolate memory cache (<0.1 ms)
      const memWord = readIsolateCache(dateKey);
      if (memWord) {
        return new Response(JSON.stringify({ word: memWord }), {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Cache-Control': `public, max-age=${clientTtl}, s-maxage=${clientTtl}`,
          },
        });
      }

      // Layer 2: Cloudflare Edge Cache
      const edgeCache = (caches as CacheStorage & { default?: Cache }).default;
      const cacheReq = new Request(`${url.origin}/__cache/word/${dateKey}`, { method: 'GET' });
      if (edgeCache) {
        const edgeHit = await edgeCache.match(cacheReq);
        if (edgeHit) {
          const body = await edgeHit.text();
          try {
            const parsed = JSON.parse(body) as { word?: string };
            if (parsed.word) writeIsolateCache(dateKey, parsed.word);
          } catch {
            // ignore parse failure on cached payload
          }
          return new Response(body, {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              'Cache-Control': `public, max-age=${clientTtl}, s-maxage=${clientTtl}`,
            },
          });
        }
      }

      // Layer 3: Indexed D1 lookup (with tiny static fallback if D1 is transiently unreachable)
      try {
        const dbWord = await lookupWordFromD1(env.DB, dateKey, scrambled);
        if (dbWord) {
          const body = JSON.stringify({ word: dbWord });
          writeIsolateCache(dateKey, dbWord);
          if (edgeCache) {
            const edgeRes = new Response(body, {
              status: 200,
              headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': `public, max-age=${CACHE_TTL_SEC}, s-maxage=${CACHE_TTL_SEC}`,
              },
            });
            ctx.waitUntil(edgeCache.put(cacheReq, edgeRes).catch(() => {}));
          }
          return new Response(body, {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              'Cache-Control': `public, max-age=${clientTtl}, s-maxage=${clientTtl}`,
            },
          });
        }
      } catch {
        // Fall through to emergency fallback below so the game stays playable
      }

      const fallbackWord = FALLBACK_WORDS[scrambled % FALLBACK_WORDS.length];
      return new Response(JSON.stringify({ word: fallbackWord }), {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Cache-Control': 'no-store',
        },
      });
    }

    // 4. 404 for any other path
    return new Response(JSON.stringify({ error: 'Path not found' }), {
      status: 404,
      headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' },
    });
  },
} satisfies ExportedHandler<Env>;
