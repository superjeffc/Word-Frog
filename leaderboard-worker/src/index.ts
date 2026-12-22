import {
  containsProfanity,
  PROFANITY_ERROR_MESSAGE,
} from "../../constants/profanity-filter";

export interface Env {
  DB: D1Database;
  STATS_KV: KVNamespace;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type UsernameValidationOutcome =
  | { ok: true; cleanName: string }
  | { ok: false; status: number; body: Record<string, unknown> };

function validateAndCleanUsername(username: unknown): UsernameValidationOutcome {
  const rawUsername = typeof username === "string" ? username.trim() : "";
  if (UUID_REGEX.test(rawUsername)) {
    return { ok: true, cleanName: rawUsername };
  }

  const tagMatch = rawUsername.match(/^(.*?)#([A-Za-z0-9]{6})$/);
  const rawBaseName = tagMatch ? tagMatch[1].trim() : rawUsername;
  const rawTag = tagMatch ? tagMatch[2].toUpperCase() : "";

  if (!rawBaseName) {
    return { ok: false, status: 400, body: { error: "Invalid name" } };
  }

  // Check profanity before stripping symbols so obfuscations like "$h!t" or "a$$" are rejected
  if (containsProfanity(rawBaseName)) {
    return {
      ok: false,
      status: 400,
      body: { error: PROFANITY_ERROR_MESSAGE, code: "PROFANITY_NOT_ALLOWED" },
    };
  }

  const cleanBase = rawBaseName.replace(/[^a-zA-Z0-9 ]/g, "").trim();
  if (!cleanBase) {
    return { ok: false, status: 400, body: { error: "Invalid name" } };
  }

  if (cleanBase !== rawBaseName && containsProfanity(cleanBase)) {
    return {
      ok: false,
      status: 400,
      body: { error: PROFANITY_ERROR_MESSAGE, code: "PROFANITY_NOT_ALLOWED" },
    };
  }

  if (rawTag) {
    const boundedBase = cleanBase.substring(0, 13).trim();
    if (!boundedBase) {
      return { ok: false, status: 400, body: { error: "Invalid name" } };
    }
    if (boundedBase !== cleanBase && containsProfanity(boundedBase)) {
      return {
        ok: false,
        status: 400,
        body: { error: PROFANITY_ERROR_MESSAGE, code: "PROFANITY_NOT_ALLOWED" },
      };
    }
    return { ok: true, cleanName: `${boundedBase}#${rawTag}` };
  }

  const boundedBase = cleanBase.substring(0, 20).trim();
  if (!boundedBase) {
    return { ok: false, status: 400, body: { error: "Invalid name" } };
  }
  if (boundedBase !== cleanBase && containsProfanity(boundedBase)) {
    return {
      ok: false,
      status: 400,
      body: { error: PROFANITY_ERROR_MESSAGE, code: "PROFANITY_NOT_ALLOWED" },
    };
  }
  return { ok: true, cleanName: boundedBase };
}

function parseOptionalNonNegativeInt(val: unknown, max: number): number | null {
  if (val === undefined || val === null || val === "") return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0 || n > max) return null;
  return Math.round(n);
}

let rushTableEnsured = false;

export function resetRushTableEnsuredForTest(): void {
  rushTableEnsured = false;
}

async function ensureRushLeaderboardTable(db: D1Database): Promise<void> {
  if (rushTableEnsured) return;
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS rush_leaderboard (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      score INTEGER NOT NULL,
      words_solved INTEGER NOT NULL DEFAULT 0,
      best_streak INTEGER NOT NULL DEFAULT 0,
      guesses INTEGER NOT NULL DEFAULT 0,
      peeks INTEGER NOT NULL DEFAULT 0,
      skips INTEGER NOT NULL DEFAULT 0,
      duration_seconds INTEGER NOT NULL DEFAULT 60,
      game_date TEXT NOT NULL,
      uuid TEXT UNIQUE,
      UNIQUE(username, game_date)
    )
  `).run();
  await db.prepare(`
    CREATE INDEX IF NOT EXISTS idx_rush_leaderboard_date_score
      ON rush_leaderboard (game_date, score DESC, words_solved DESC)
  `).run();
  await db.prepare(`
    CREATE INDEX IF NOT EXISTS idx_rush_leaderboard_date
      ON rush_leaderboard (game_date)
  `).run();
  rushTableEnsured = true;
}

export default {
  // Scheduled trigger for 24-hour cleanup
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil((async () => {
      try {
        // Keep only records from today and yesterday (last 24-48 hours window to cover all timezones)
        await env.DB.prepare(`
          DELETE FROM leaderboard 
          WHERE game_date < date('now', '-1 day')
        `).run();
        try {
          await env.DB.prepare(`
            DELETE FROM rush_leaderboard
            WHERE game_date < date('now', '-1 day')
          `).run();
        } catch {
          // rush_leaderboard may not exist yet before first rush run
        }
      } catch (err) {
        console.error("Scheduled cleanup error:", err);
      }
    })());
  },

  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Shared headers for CORS and JSON
    const headers: Record<string, string> = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Content-Type": "application/json"
    };

    // 1. Handle Preflight (Required for React Native Web/Browsers)
    if (request.method === "OPTIONS") {
      return new Response(null, { headers });
    }

    // 2. Health Check
    if (url.pathname === "/" || url.pathname === "") {
      return new Response(JSON.stringify({
        status: "online",
        message: "Frog Leaderboard API is leaping!",
        date: new Date().toISOString()
      }), { headers });
    }

    // Helper to get all-time counter (KV -> D1 game_stats fallback)
    async function getAllTimeStat(statKey: string): Promise<number> {
      try {
        if (env.STATS_KV) {
          const kvVal = await env.STATS_KV.get(statKey);
          if (kvVal !== null) {
            return parseInt(kvVal, 10) || 0;
          }
        }
      } catch (e) {
        console.error("KV read error:", e);
      }

      // Fallback to D1 game_stats table
      try {
        const row = await env.DB.prepare(
          "SELECT stat_value FROM game_stats WHERE stat_key = ?"
        ).bind(statKey).first<{ stat_value: number }>();
        const count = row?.stat_value ?? 0;
        if (env.STATS_KV && count > 0) {
          ctx.waitUntil(env.STATS_KV.put(statKey, count.toString()));
        }
        return count;
      } catch (e) {
        console.error("D1 game_stats read error:", e);
        return 0;
      }
    }

    function incrementAllTimeStatAsync(statKey: string): void {
      ctx.waitUntil((async () => {
        try {
          const updated = await env.DB.prepare(`
            INSERT INTO game_stats (stat_key, stat_value)
            VALUES (?, 1)
            ON CONFLICT(stat_key) DO UPDATE SET stat_value = stat_value + 1
            RETURNING stat_value
          `).bind(statKey).first<{ stat_value: number }>();

          const newCount = updated?.stat_value;
          if (env.STATS_KV && newCount !== undefined) {
            await env.STATS_KV.put(statKey, newCount.toString());
          }
        } catch (err) {
          console.error("Failed to update counter:", err);
        }
      })());
    }

    // 3. GET: Fetch today's top 10 scores (and optional requesting player's rank)
    if (request.method === "GET" && url.pathname === "/leaderboard") {
      const clientDate = url.searchParams.get("date") || new Date().toISOString().split('T')[0];
      const isNewVersion = url.searchParams.get("v") === "2";
      const requestedUsername = (url.searchParams.get("username") || "").trim();

      try {
        // Run index-optimized queries in batch
        const [leaderboard, todayStats, totalAllTime, userEntry] = await Promise.all([
          // Query 1: Top 10 uses index idx_leaderboard_date_score (game_date, score DESC)
          env.DB.prepare(`
            SELECT username, score, turns, elapsed_seconds, hints
            FROM leaderboard 
            WHERE game_date = ?
            ORDER BY score DESC 
            LIMIT 10
          `).bind(clientDate).all(),

          // Query 2: Total today uses covering index idx_leaderboard_date
          env.DB.prepare(`
            SELECT COUNT(*) as total_today 
            FROM leaderboard 
            WHERE game_date = ?
          `).bind(clientDate).first<{ total_today: number }>(),

          // Query 3: Total all-time read from KV (0 D1 row reads)
          getAllTimeStat("total_all_time"),

          // Query 4: Optional user entry lookup for rank outside top 10
          requestedUsername
            ? env.DB.prepare(`
                SELECT username, score, turns, elapsed_seconds, hints
                FROM leaderboard
                WHERE game_date = ? AND LOWER(username) = LOWER(?)
                LIMIT 1
              `).bind(clientDate, requestedUsername).first<{
                username: string;
                score: number;
                turns: number | null;
                elapsed_seconds: number | null;
                hints: number | null;
              }>()
            : Promise.resolve(null),
        ]);

        let userRank: {
          rank: number;
          username: string;
          score: number;
          turns: number | null;
          elapsed_seconds: number | null;
          hints: number | null;
        } | null = null;
        if (userEntry) {
          const rankRow = await env.DB.prepare(`
            SELECT COUNT(*) + 1 as rank
            FROM leaderboard
            WHERE game_date = ? AND score > ?
          `).bind(clientDate, userEntry.score).first<{ rank: number }>();

          userRank = {
            rank: rankRow?.rank ?? 1,
            username: userEntry.username,
            score: userEntry.score,
            turns: userEntry.turns ?? null,
            elapsed_seconds: userEntry.elapsed_seconds ?? null,
            hints: userEntry.hints ?? null,
          };
        }

        // --- MASKING LOGIC START ---
        const maskedPlayers = (leaderboard.results || []).map((player: any) => ({
          ...player,
          username: UUID_REGEX.test(player.username) ? "Anonymous Frog" : player.username
        }));
        // --- MASKING LOGIC END ---

        if (isNewVersion) {
          return Response.json({
            players: maskedPlayers,
            stats: {
              total_today: todayStats?.total_today ?? 0,
              total_all_time: totalAllTime
            },
            ...(requestedUsername ? { user_rank: userRank } : {}),
          }, { headers });
        } else {
          return Response.json(maskedPlayers, { headers });
        }
      } catch (err) {
        console.error("Leaderboard read error:", err);
        return new Response(JSON.stringify({ error: "Database read error" }), { status: 500, headers });
      }
    }

    // 4. POST: Submit a new daily classic score
    if (request.method === "POST" && url.pathname === "/submit") {
      try {
        const { username, score, date, uuid, turns, elapsed_seconds, hints } = await request.json() as any;

        const cleanTurns = parseOptionalNonNegativeInt(turns, 500);
        const cleanElapsedSeconds = parseOptionalNonNegativeInt(elapsed_seconds, 86400 * 7);
        const cleanHints = parseOptionalNonNegativeInt(hints, 50);

        const validatedName = validateAndCleanUsername(username);
        if (!validatedName.ok) {
          return new Response(JSON.stringify(validatedName.body), {
            status: validatedName.status,
            headers,
          });
        }
        const cleanName = validatedName.cleanName;

        // 2. Handle missing date: Fallback to server UTC date if the app didn't send one
        const submissionDate = date || new Date().toISOString().split('T')[0];

        // 3. Check if we have a UUID (New Client) or not (Old Client)
        let result: any;
        let isNewInsert = false;

        if (uuid) {
          // Check if this UUID already exists for today before inserting/updating
          const existing = await env.DB.prepare(`
            SELECT id, username FROM leaderboard WHERE uuid = ?
          `).bind(uuid).first<{ id: number; username: string }>();

          result = await env.DB.prepare(`
            INSERT INTO leaderboard (username, score, game_date, uuid, turns, elapsed_seconds, hints) 
            VALUES (?, ?, ?, ?, ?, ?, ?) 
            ON CONFLICT(uuid) DO UPDATE SET 
              username = EXCLUDED.username,
              turns = COALESCE(EXCLUDED.turns, leaderboard.turns),
              elapsed_seconds = COALESCE(EXCLUDED.elapsed_seconds, leaderboard.elapsed_seconds),
              hints = COALESCE(EXCLUDED.hints, leaderboard.hints)
            WHERE uuid = EXCLUDED.uuid
          `).bind(cleanName, score, submissionDate, uuid, cleanTurns, cleanElapsedSeconds, cleanHints).run();

          // Only count as a new game completion if this UUID wasn't already recorded
          if (!existing && result.meta.changes > 0) {
            isNewInsert = true;
          }
        } else {
          // Fallback for older clients without UUID
          result = await env.DB.prepare(`
            INSERT INTO leaderboard (username, score, game_date, turns, elapsed_seconds, hints) 
            VALUES (?, ?, ?, ?, ?, ?) 
            ON CONFLICT(username, game_date) DO NOTHING
          `).bind(cleanName, score, submissionDate, cleanTurns, cleanElapsedSeconds, cleanHints).run();

          if (result.meta.changes > 0) {
            isNewInsert = true;
          }
        }

        // 4. Check if the row was actually inserted (Conflict check)
        if (result.meta.changes === 0) {
          return new Response(JSON.stringify({
            success: false,
            message: "This name is already taken for today's puzzle!"
          }), { status: 409, headers });
        }

        // 5. Update counters asynchronously if a new score was logged
        if (isNewInsert) {
          incrementAllTimeStatAsync("total_all_time");
        }

        return new Response(JSON.stringify({ success: true }), { status: 201, headers });

      } catch (err) {
        console.error("Worker Error:", err);
        return new Response(JSON.stringify({ error: "Submission failed" }), { status: 400, headers });
      }
    }

    // 5. GET: Fetch today's top 10 Daily Rush scores (and optional requesting player's rank)
    if (request.method === "GET" && url.pathname === "/rush-leaderboard") {
      const clientDate = url.searchParams.get("date") || new Date().toISOString().split('T')[0];
      const requestedUsername = (url.searchParams.get("username") || "").trim();

      try {
        await ensureRushLeaderboardTable(env.DB);

        const [leaderboard, todayStats, totalAllTime, userEntry] = await Promise.all([
          env.DB.prepare(`
            SELECT username, score, words_solved, best_streak, guesses, peeks, skips, duration_seconds
            FROM rush_leaderboard
            WHERE game_date = ?
            ORDER BY score DESC, words_solved DESC, best_streak DESC, id ASC
            LIMIT 10
          `).bind(clientDate).all(),

          env.DB.prepare(`
            SELECT COUNT(*) as total_today
            FROM rush_leaderboard
            WHERE game_date = ?
          `).bind(clientDate).first<{ total_today: number }>(),

          getAllTimeStat("rush_total_all_time"),

          requestedUsername
            ? env.DB.prepare(`
                SELECT username, score, words_solved, best_streak, guesses, peeks, skips, duration_seconds
                FROM rush_leaderboard
                WHERE game_date = ? AND LOWER(username) = LOWER(?)
                LIMIT 1
              `).bind(clientDate, requestedUsername).first<{
                username: string;
                score: number;
                words_solved: number;
                best_streak: number;
                guesses: number;
                peeks: number;
                skips: number;
                duration_seconds: number;
              }>()
            : Promise.resolve(null),
        ]);

        let userRank: {
          rank: number;
          username: string;
          score: number;
          words_solved: number;
          best_streak: number;
          guesses: number;
          peeks: number;
          skips: number;
          duration_seconds: number;
        } | null = null;

        if (userEntry) {
          const rankRow = await env.DB.prepare(`
            SELECT COUNT(*) + 1 as rank
            FROM rush_leaderboard
            WHERE game_date = ?
              AND (score > ? OR (score = ? AND words_solved > ?))
          `)
            .bind(clientDate, userEntry.score, userEntry.score, userEntry.words_solved)
            .first<{ rank: number }>();

          userRank = {
            rank: rankRow?.rank ?? 1,
            username: userEntry.username,
            score: userEntry.score,
            words_solved: userEntry.words_solved ?? 0,
            best_streak: userEntry.best_streak ?? 0,
            guesses: userEntry.guesses ?? 0,
            peeks: userEntry.peeks ?? 0,
            skips: userEntry.skips ?? 0,
            duration_seconds: userEntry.duration_seconds ?? 60,
          };
        }

        const maskedPlayers = (leaderboard.results || []).map((player: any) => ({
          ...player,
          username: UUID_REGEX.test(player.username) ? "Anonymous Frog" : player.username,
        }));

        return Response.json(
          {
            players: maskedPlayers,
            stats: {
              total_today: todayStats?.total_today ?? 0,
              total_all_time: totalAllTime,
            },
            ...(requestedUsername ? { user_rank: userRank } : {}),
          },
          { headers }
        );
      } catch (err) {
        console.error("Rush leaderboard read error:", err);
        return new Response(JSON.stringify({ error: "Database read error" }), { status: 500, headers });
      }
    }

    // 6. POST: Submit a Daily Rush score
    if (request.method === "POST" && url.pathname === "/rush-submit") {
      try {
        await ensureRushLeaderboardTable(env.DB);

        const {
          username,
          score,
          date,
          uuid,
          words_solved,
          best_streak,
          guesses,
          peeks,
          skips,
          duration_seconds,
        } = (await request.json()) as any;

        const validatedName = validateAndCleanUsername(username);
        if (!validatedName.ok) {
          return new Response(JSON.stringify(validatedName.body), {
            status: validatedName.status,
            headers,
          });
        }
        const cleanName = validatedName.cleanName;

        const cleanScore = parseOptionalNonNegativeInt(score, 100000);
        if (cleanScore === null) {
          return new Response(JSON.stringify({ error: "Invalid score" }), { status: 400, headers });
        }

        const cleanWordsSolved = parseOptionalNonNegativeInt(words_solved, 200) ?? 0;
        const cleanBestStreak = parseOptionalNonNegativeInt(best_streak, 200) ?? 0;
        const cleanGuesses = parseOptionalNonNegativeInt(guesses, 1000) ?? 0;
        const cleanPeeks = parseOptionalNonNegativeInt(peeks, 200) ?? 0;
        const cleanSkips = parseOptionalNonNegativeInt(skips, 200) ?? 0;
        const cleanDurationSeconds = parseOptionalNonNegativeInt(duration_seconds, 3600) ?? 60;

        const submissionDate = date || new Date().toISOString().split("T")[0];

        let result: any;
        let isNewInsert = false;

        if (uuid) {
          const existing = await env.DB.prepare(`
            SELECT id, username FROM rush_leaderboard WHERE uuid = ?
          `).bind(uuid).first<{ id: number; username: string }>();

          result = await env.DB.prepare(`
            INSERT INTO rush_leaderboard (
              username, score, words_solved, best_streak, guesses, peeks, skips, duration_seconds, game_date, uuid
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(uuid) DO UPDATE SET
              username = EXCLUDED.username
            WHERE uuid = EXCLUDED.uuid
          `)
            .bind(
              cleanName,
              cleanScore,
              cleanWordsSolved,
              cleanBestStreak,
              cleanGuesses,
              cleanPeeks,
              cleanSkips,
              cleanDurationSeconds,
              submissionDate,
              uuid
            )
            .run();

          if (!existing && result.meta.changes > 0) {
            isNewInsert = true;
          }
        } else {
          result = await env.DB.prepare(`
            INSERT INTO rush_leaderboard (
              username, score, words_solved, best_streak, guesses, peeks, skips, duration_seconds, game_date
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(username, game_date) DO NOTHING
          `)
            .bind(
              cleanName,
              cleanScore,
              cleanWordsSolved,
              cleanBestStreak,
              cleanGuesses,
              cleanPeeks,
              cleanSkips,
              cleanDurationSeconds,
              submissionDate
            )
            .run();

          if (result.meta.changes > 0) {
            isNewInsert = true;
          }
        }

        if (result.meta.changes === 0) {
          return new Response(
            JSON.stringify({
              success: false,
              message: "This name is already taken for today's rush!",
            }),
            { status: 409, headers }
          );
        }

        if (isNewInsert) {
          incrementAllTimeStatAsync("rush_total_all_time");
        }

        return new Response(JSON.stringify({ success: true }), { status: 201, headers });
      } catch (err: any) {
        const msg = String(err?.message || err || "");
        if (/UNIQUE constraint failed/i.test(msg)) {
          return new Response(
            JSON.stringify({
              success: false,
              message: "This name is already taken for today's rush!",
            }),
            { status: 409, headers }
          );
        }
        console.error("Rush submit worker error:", err);
        return new Response(JSON.stringify({ error: "Submission failed" }), { status: 400, headers });
      }
    }

    // 7. GET: Fetch top 10 total completed by username
    if (request.method === "GET" && url.pathname === "/total-completed") {
      const clientDate = url.searchParams.get("date") || new Date().toISOString().split('T')[0];
      const isNewVersion = url.searchParams.get("v") === "2";

      try {
        const [leaderboard, todayStats, totalAllTime] = await Promise.all([
          // Top 10 Completions
          env.DB.prepare(`
            SELECT 
              username, 
              COUNT(game_date) as total_days,
              MIN(id) as first_id
            FROM leaderboard 
            GROUP BY username 
            ORDER BY total_days DESC, first_id ASC 
            LIMIT 10
          `).all(),

          // Total today
          env.DB.prepare(`
            SELECT COUNT(*) as total_today 
            FROM leaderboard 
            WHERE game_date = ?
          `).bind(clientDate).first<{ total_today: number }>(),

          // Total all time from KV
          getAllTimeStat("total_all_time")
        ]);

        const maskedPlayers = (leaderboard.results || []).map((player: any) => ({
          username: UUID_REGEX.test(player.username) ? "Anonymous Frog" : player.username,
          total_days: player.total_days
        }));

        if (isNewVersion) {
          return Response.json({
            players: maskedPlayers,
            stats: {
              total_today: todayStats?.total_today ?? 0,
              total_all_time: totalAllTime
            }
          }, { headers });
        } else {
          return Response.json(maskedPlayers, { headers });
        }
      } catch (err) {
        return Response.json({ error: "Failed to fetch totals" }, { status: 500, headers });
      }
    }

    // 8. 404 for any other path
    return new Response(JSON.stringify({ error: "Path not found" }), { status: 404, headers });
  }
};
