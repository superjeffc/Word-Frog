import { handleWordRequest, type WordRequestEnv } from "./word-request";

export interface Env extends WordRequestEnv {
  DICTIONARY_KV: KVNamespace;
  DB?: D1Database;
}

interface WordLengthBucket {
  len: number;
  cnt: number;
}

const LENGTH_COUNTS_TTL_MS = 60 * 60 * 1000; // 1 hour
let lengthCountsCache: { rows: WordLengthBucket[]; loadedAt: number } | null = null;

export function resetLengthCountsCache(): void {
  lengthCountsCache = null;
}

function randomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  let val = 0;
  do {
    crypto.getRandomValues(buf);
    val = buf[0];
  } while (val >= limit);
  return val % maxExclusive;
}

async function getWordLengthBuckets(db: D1Database): Promise<WordLengthBucket[]> {
  const now = Date.now();
  if (lengthCountsCache && now - lengthCountsCache.loadedAt < LENGTH_COUNTS_TTL_MS) {
    return lengthCountsCache.rows;
  }
  const res = await db
    .prepare("SELECT len, cnt FROM daily_target_word_lengths WHERE cnt > 0 ORDER BY len ASC")
    .all<WordLengthBucket>();
  const rows = (res.results ?? []).filter(
    (r) => Number.isInteger(r.len) && Number.isInteger(r.cnt) && r.cnt > 0
  );
  if (rows.length > 0) {
    lengthCountsCache = { rows, loadedAt: now };
  }
  return rows;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    
    const origin = request.headers.get("Origin");

    const isOriginAllowed = (originToCheck: string | null): boolean => {
      if (!originToCheck) return false;
      if (originToCheck === "https://wordfrog.superjeffc.com") return true;
      // Allow localhost and local IP addresses for development/testing
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(originToCheck)) return true;
      return false;
    };

    const corsHeaders: Record<string, string> = {
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (origin && isOriginAllowed(origin)) {
      corsHeaders["Access-Control-Allow-Origin"] = origin;
      corsHeaders["Vary"] = "Origin";
    }

    if (request.method === "OPTIONS") {
      if (origin && !isOriginAllowed(origin)) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, { headers: corsHeaders });
    }

    if (url.pathname === "/validate" && request.method === "POST") {
      try {
        const body = await request.json() as { word?: string };
        const word = body.word;
        
        if (!word || typeof word !== "string") {
          return new Response(JSON.stringify({ error: "Missing word parameter" }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }

        const normalized = word.trim().toUpperCase();

        if (!/^[A-Z]+$/.test(normalized)) {
          return new Response(JSON.stringify({ valid: false }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }

        if (normalized.length === 1 && normalized !== "A" && normalized !== "I") {
          return new Response(JSON.stringify({ valid: false }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }

        const value = await env.DICTIONARY_KV.get(normalized);
        const isValid = value !== null;

        return new Response(JSON.stringify({ valid: isValid }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
    }

    if (url.pathname === "/request-word" && request.method === "POST") {
      return handleWordRequest(request, env, corsHeaders, isOriginAllowed);
    }

    if (url.pathname === "/random" && request.method === "GET") {
      const minLenParam = url.searchParams.get("minLength");
      const maxLenParam = url.searchParams.get("maxLength");
      const minLength = minLenParam ? parseInt(minLenParam, 10) : NaN;
      const maxLength = maxLenParam ? parseInt(maxLenParam, 10) : NaN;
      const hasLengthFilter = Number.isFinite(minLength) || Number.isFinite(maxLength);

      const matchesBounds = (word: string): boolean => {
        if (Number.isFinite(minLength) && word.length < minLength) return false;
        if (Number.isFinite(maxLength) && word.length > maxLength) return false;
        return true;
      };

      const fallbacks = [
        "WATER", "GREEN", "CROAK", "MARSH", "RIVER", "LOTUS",
        "GARDEN", "PLANET", "MEADOW", "RIPPLE", "STREAM", "SPRING",
        "TADPOLE", "ORCHARD", "RAINBOW", "WETLAND", "CRICKET", "BLOSSOM",
        "BULLFROG", "WOODLAND", "WATERWAY", "SUNLIGHT", "HIGHLAND", "BLUEBIRD",
        "AMPHIBIAN", "MARSHLAND", "DRAGONFLY", "WATERFALL", "MOONLIGHT", "SUNFLOWER",
      ];

      const randomHeaders = {
        ...corsHeaders,
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      };

      try {
        if (!env.DB) {
          throw new Error("D1 binding not configured");
        }

        const allBuckets = await getWordLengthBuckets(env.DB);
        const matchingBuckets = allBuckets.filter((b) => {
          if (Number.isFinite(minLength) && b.len < minLength) return false;
          if (Number.isFinite(maxLength) && b.len > maxLength) return false;
          return b.cnt > 0;
        });

        const totalMatching = matchingBuckets.reduce((sum, b) => sum + b.cnt, 0);
        if (totalMatching > 0) {
          let pick = randomInt(totalMatching);
          let targetLen = matchingBuckets[0].len;
          let targetRank = 0;
          for (const bucket of matchingBuckets) {
            if (pick < bucket.cnt) {
              targetLen = bucket.len;
              targetRank = pick;
              break;
            }
            pick -= bucket.cnt;
          }

          const row = await env.DB
            .prepare("SELECT word FROM daily_target_words WHERE len = ?1 AND len_rank = ?2")
            .bind(targetLen, targetRank)
            .first<{ word: string }>();

          if (row?.word) {
            return new Response(JSON.stringify({ word: row.word.trim().toUpperCase() }), {
              headers: randomHeaders,
            });
          }
        }

        // If requested length range has no matching words in D1 (e.g. out-of-range filter), try matching fallbacks
        const filteredFallbacks = fallbacks.filter(matchesBounds);
        if (filteredFallbacks.length > 0) {
          const fallbackWord = filteredFallbacks[randomInt(filteredFallbacks.length)];
          return new Response(JSON.stringify({ word: fallbackWord }), {
            headers: randomHeaders,
          });
        }

        throw new Error("No matching words found in D1");
      } catch (err) {
        const filteredFallbacks = hasLengthFilter ? fallbacks.filter(matchesBounds) : fallbacks.slice(0, 8);
        const pool = filteredFallbacks.length > 0 ? filteredFallbacks : fallbacks.slice(0, 8);
        const fallbackWord = pool[randomInt(pool.length)];
        return new Response(
          JSON.stringify({ word: fallbackWord, error: "Failed to fetch random word, using fallback" }),
          { headers: randomHeaders }
        );
      }
    }

    return new Response(JSON.stringify({ error: "Not Found" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
};
