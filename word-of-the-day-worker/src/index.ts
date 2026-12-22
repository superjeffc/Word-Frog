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

const FALLBACK_RUSH_POOLS = {
  len5: [
    'WATER', 'GREEN', 'CROAK', 'MARSH', 'RIVER', 'LOTUS', 'CRISP', 'BLOOM',
    'FLAME', 'SPARK', 'CLOUD', 'STONE', 'TRAIL', 'SWIFT', 'GLEAM', 'PLUCK',
  ],
  len6: [
    'GARDEN', 'PLANET', 'MEADOW', 'RIPPLE', 'STREAM', 'SPRING', 'BRIDGE', 'SUNSET',
    'PUZZLE', 'HARBOR', 'FROGGY', 'BREEZE', 'CANOPY', 'PEBBLE', 'SILVER', 'BRIGHT',
  ],
  len7: [
    'TADPOLE', 'ORCHARD', 'RAINBOW', 'WETLAND', 'CRICKET', 'BLOSSOM', 'COMPASS', 'LANTERN',
    'LEAPING', 'LILYPAD', 'FEATHER', 'JOURNEY', 'GLACIER', 'THUNDER', 'WHISPER', 'HARVEST',
  ],
  len8Plus: [
    'BULLFROG', 'WOODLAND', 'WATERWAY', 'SUNLIGHT', 'HIGHLAND', 'BLUEBIRD', 'FIREFLY', 'STARLIGHT',
    'AMPHIBIAN', 'MARSHLAND', 'DRAGONFLY', 'WATERFALL', 'MOONLIGHT', 'SUNFLOWER', 'WILDFLOWER', 'STREAMLINE',
  ],
} as const;

const RUSH_DECK_SIZE = 40;
const CACHE_TTL_SEC = 900; // 15 minutes (keeps D1 load near-zero while letting overrides take effect quickly)
const MAX_ISOLATE_CACHE_ENTRIES = 64;

interface IsolateEntry {
  word: string;
  expiresAt: number;
}

interface IsolateRushEntry {
  words: string[];
  expiresAt: number;
}

interface WordLengthBucket {
  len: number;
  cnt: number;
}

const isolateWordCache = new Map<string, IsolateEntry>();
const isolateRushCache = new Map<string, IsolateRushEntry>();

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

function readIsolateRushCache(dateKey: string): string[] | null {
  const hit = isolateRushCache.get(dateKey);
  if (!hit) return null;
  if (Date.now() >= hit.expiresAt) {
    isolateRushCache.delete(dateKey);
    return null;
  }
  return hit.words;
}

function writeIsolateRushCache(dateKey: string, words: string[]): void {
  if (isolateRushCache.size >= MAX_ISOLATE_CACHE_ENTRIES) {
    const now = Date.now();
    for (const [k, v] of isolateRushCache.entries()) {
      if (v.expiresAt <= now) isolateRushCache.delete(k);
    }
    while (isolateRushCache.size >= MAX_ISOLATE_CACHE_ENTRIES) {
      const oldest = isolateRushCache.keys().next().value;
      if (!oldest) break;
      isolateRushCache.delete(oldest);
    }
  }
  isolateRushCache.set(dateKey, {
    words,
    expiresAt: Date.now() + CACHE_TTL_SEC * 1000,
  });
}

function hashSeedString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildFallbackRushDeck(dateKey: string, excludeWord?: string | null): string[] {
  const rng = createMulberry32(hashSeedString(`${dateKey}:rush:fallback:v1`));
  const excluded = excludeWord ? excludeWord.trim().toUpperCase() : '';
  const ordered = [
    ...shuffleWithRng(FALLBACK_RUSH_POOLS.len5, rng).slice(0, 8),
    ...shuffleWithRng(FALLBACK_RUSH_POOLS.len6, rng).slice(0, 10),
    ...shuffleWithRng(FALLBACK_RUSH_POOLS.len7, rng).slice(0, 10),
    ...shuffleWithRng(FALLBACK_RUSH_POOLS.len8Plus, rng).slice(0, 14),
  ];
  const seen = new Set<string>();
  const deck: string[] = [];
  for (const w of ordered) {
    if (w !== excluded && !seen.has(w)) {
      seen.add(w);
      deck.push(w);
      if (deck.length >= RUSH_DECK_SIZE) break;
    }
  }
  return deck;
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

const RUSH_BANDS: readonly { minLen: number; maxLen: number; targetCount: number; fetchCount: number }[] = [
  { minLen: 5, maxLen: 5, targetCount: 4, fetchCount: 6 },
  { minLen: 5, maxLen: 6, targetCount: 6, fetchCount: 9 },
  { minLen: 6, maxLen: 7, targetCount: 8, fetchCount: 11 },
  { minLen: 7, maxLen: 8, targetCount: 10, fetchCount: 13 },
  { minLen: 8, maxLen: 20, targetCount: 12, fetchCount: 15 },
];

async function lookupRushDeckFromD1(
  db: D1Database,
  dateKey: string,
  scrambled: number
): Promise<string[] | null> {
  const [bucketsRes, dailyWord] = await Promise.all([
    db
      .prepare('SELECT len, cnt FROM daily_target_word_lengths WHERE cnt > 0 ORDER BY len ASC')
      .all<WordLengthBucket>(),
    lookupWordFromD1(db, dateKey, scrambled).catch(() => null),
  ]);

  const allBuckets = (bucketsRes.results ?? []).filter(
    (r) => Number.isInteger(r.len) && Number.isInteger(r.cnt) && r.cnt > 0
  );
  if (allBuckets.length === 0) return null;

  const rng = createMulberry32(hashSeedString(`${dateKey}:rush:v1`));
  const chosenCoordSet = new Set<string>();
  const bandCoords: { bandIndex: number; len: number; rank: number }[] = [];

  for (let bandIndex = 0; bandIndex < RUSH_BANDS.length; bandIndex++) {
    const band = RUSH_BANDS[bandIndex];
    let matching = allBuckets.filter((b) => b.len >= band.minLen && b.len <= band.maxLen);
    if (matching.length === 0) {
      matching = allBuckets;
    }
    const totalMatching = matching.reduce((sum, b) => sum + b.cnt, 0);
    if (totalMatching <= 0) continue;

    let pickedInBand = 0;
    let attempts = 0;
    const maxAttempts = band.fetchCount * 6;
    while (pickedInBand < band.fetchCount && attempts < maxAttempts) {
      attempts += 1;
      let pick = Math.floor(rng() * totalMatching);
      let targetLen = matching[0].len;
      let targetRank = 0;
      for (const bucket of matching) {
        if (pick < bucket.cnt) {
          targetLen = bucket.len;
          targetRank = pick;
          break;
        }
        pick -= bucket.cnt;
      }
      const coordKey = `${targetLen}:${targetRank}`;
      if (chosenCoordSet.has(coordKey)) continue;
      chosenCoordSet.add(coordKey);
      bandCoords.push({ bandIndex, len: targetLen, rank: targetRank });
      pickedInBand += 1;
    }
  }

  if (bandCoords.length === 0) return null;

  const stmt = db.prepare('SELECT word FROM daily_target_words WHERE len = ?1 AND len_rank = ?2');
  const batchResults = await db.batch<{ word: string }>(
    bandCoords.map((c) => stmt.bind(c.len, c.rank))
  );

  const seen = new Set<string>();
  if (dailyWord) seen.add(dailyWord);

  const perBandWords: string[][] = RUSH_BANDS.map(() => []);
  for (let i = 0; i < bandCoords.length; i++) {
    const row = batchResults[i]?.results?.[0];
    const word = row?.word?.trim().toUpperCase();
    if (!word || !/^[A-Z]+$/.test(word) || seen.has(word)) continue;
    seen.add(word);
    perBandWords[bandCoords[i].bandIndex].push(word);
  }

  const deck: string[] = [];
  for (let b = 0; b < RUSH_BANDS.length; b++) {
    const wordsForBand = perBandWords[b].slice(0, RUSH_BANDS[b].targetCount);
    deck.push(...wordsForBand);
  }

  // Fill any shortfall from remaining fetched band candidates first
  if (deck.length < RUSH_DECK_SIZE) {
    for (let b = 0; b < RUSH_BANDS.length && deck.length < RUSH_DECK_SIZE; b++) {
      for (const extra of perBandWords[b].slice(RUSH_BANDS[b].targetCount)) {
        deck.push(extra);
        if (deck.length >= RUSH_DECK_SIZE) break;
      }
    }
  }

  // Top up from deterministic fallback pool if DB has very few words
  if (deck.length < RUSH_DECK_SIZE) {
    for (const fallback of buildFallbackRushDeck(dateKey, dailyWord)) {
      if (!seen.has(fallback)) {
        seen.add(fallback);
        deck.push(fallback);
        if (deck.length >= RUSH_DECK_SIZE) break;
      }
    }
  }

  return deck.length > 0 ? deck : null;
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
      const edgeCache =
        typeof caches !== 'undefined'
          ? (caches as CacheStorage & { default?: Cache }).default
          : undefined;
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

    // 4. GET: Fetch today's (or specified date's) synchronized Daily Rush word deck
    if (request.method === 'GET' && url.pathname === '/getrush') {
      const { dateKey, scrambled, hasExplicitDate } = parseDateSeed(url.searchParams.get('date'));
      const clientTtl = computeClientCacheTtl(hasExplicitDate);

      // Layer 1: In-isolate memory cache
      const memDeck = readIsolateRushCache(dateKey);
      if (memDeck) {
        return new Response(JSON.stringify({ date: dateKey, words: memDeck }), {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Cache-Control': `public, max-age=${clientTtl}, s-maxage=${clientTtl}`,
          },
        });
      }

      // Layer 2: Cloudflare Edge Cache
      const edgeCache =
        typeof caches !== 'undefined'
          ? (caches as CacheStorage & { default?: Cache }).default
          : undefined;
      const cacheReq = new Request(`${url.origin}/__cache/rush/${dateKey}`, { method: 'GET' });
      if (edgeCache) {
        const edgeHit = await edgeCache.match(cacheReq);
        if (edgeHit) {
          const body = await edgeHit.text();
          try {
            const parsed = JSON.parse(body) as { words?: string[] };
            if (Array.isArray(parsed.words) && parsed.words.length > 0) {
              writeIsolateRushCache(dateKey, parsed.words);
            }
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

      // Layer 3: Indexed D1 batch lookup
      try {
        const dbDeck = await lookupRushDeckFromD1(env.DB, dateKey, scrambled);
        if (dbDeck && dbDeck.length > 0) {
          const body = JSON.stringify({ date: dateKey, words: dbDeck });
          writeIsolateRushCache(dateKey, dbDeck);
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
        // Fall through to deterministic fallback deck below so Daily Rush stays playable
      }

      const fallbackDeck = buildFallbackRushDeck(dateKey);
      return new Response(JSON.stringify({ date: dateKey, words: fallbackDeck }), {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Cache-Control': 'no-store',
        },
      });
    }

    // 5. 404 for any other path
    return new Response(JSON.stringify({ error: 'Path not found' }), {
      status: 404,
      headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' },
    });
  },
} satisfies ExportedHandler<Env>;
