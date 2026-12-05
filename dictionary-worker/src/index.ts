import { handleWordRequest, type WordRequestEnv } from "./word-request";

export interface Env extends WordRequestEnv {
  DICTIONARY_KV: KVNamespace;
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

      const pickRandomDateString = () => {
        const start = new Date(2020, 0, 1).getTime();
        const end = new Date(2045, 11, 31).getTime();
        const randomTimestamp = start + Math.random() * (end - start);
        const randomDate = new Date(randomTimestamp);

        const yyyy = randomDate.getUTCFullYear();
        const mm = String(randomDate.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(randomDate.getUTCDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
      };

      const fetchCandidateWord = async (dateString: string): Promise<string> => {
        const res = await fetch(`https://wordfrogwordoftheday.superjeffc.com/getword?date=${dateString}`);
        if (!res.ok) {
          throw new Error("Failed to fetch word from daily API");
        }
        const json = await res.json() as { word: string };
        return json.word.toUpperCase();
      };

      const fallbacks = [
        "WATER", "GREEN", "CROAK", "MARSH", "RIVER", "LOTUS",
        "GARDEN", "PLANET", "MEADOW", "RIPPLE", "STREAM", "SPRING",
        "TADPOLE", "ORCHARD", "RAINBOW", "WETLAND", "CRICKET", "BLOSSOM",
        "BULLFROG", "WOODLAND", "WATERWAY", "SUNLIGHT", "HIGHLAND", "BLUEBIRD",
        "AMPHIBIAN", "MARSHLAND", "DRAGONFLY", "WATERFALL", "MOONLIGHT", "SUNFLOWER",
      ];

      try {
        if (!hasLengthFilter) {
          const word = await fetchCandidateWord(pickRandomDateString());
          return new Response(JSON.stringify({ word }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }

        const seenDates = new Set<string>();
        const allCandidates: string[] = [];
        const maxBatches = 3;
        const batchSize = 6;

        for (let batch = 0; batch < maxBatches; batch++) {
          const batchDates: string[] = [];
          while (batchDates.length < batchSize) {
            const candidateDate = pickRandomDateString();
            if (!seenDates.has(candidateDate)) {
              seenDates.add(candidateDate);
              batchDates.push(candidateDate);
            }
          }

          const attempts = await Promise.allSettled(
            batchDates.map((dateStr) => fetchCandidateWord(dateStr))
          );
          const candidates = attempts
            .filter((r): r is PromiseFulfilledResult<string> => r.status === "fulfilled")
            .map((r) => r.value);

          allCandidates.push(...candidates);
          const matched = candidates.find(matchesBounds);
          if (matched) {
            return new Response(JSON.stringify({ word: matched }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" }
            });
          }

          // If the entire first batch failed to reach upstream, stop retrying and fall back immediately
          if (candidates.length === 0) {
            break;
          }
        }

        const filteredFallbacks = fallbacks.filter(matchesBounds);
        if (filteredFallbacks.length > 0) {
          const fallbackWord = filteredFallbacks[Math.floor(Math.random() * filteredFallbacks.length)];
          return new Response(JSON.stringify({ word: fallbackWord }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }

        if (allCandidates.length > 0) {
          return new Response(JSON.stringify({ word: allCandidates[0] }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }

        throw new Error("Failed to fetch filtered random word");
      } catch (err) {
        const filteredFallbacks = hasLengthFilter ? fallbacks.filter(matchesBounds) : fallbacks.slice(0, 8);
        const pool = filteredFallbacks.length > 0 ? filteredFallbacks : fallbacks.slice(0, 8);
        const fallbackWord = pool[Math.floor(Math.random() * pool.length)];
        return new Response(JSON.stringify({ word: fallbackWord, error: "Failed to fetch random date word, using fallback" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
    }

    return new Response(JSON.stringify({ error: "Not Found" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
};
