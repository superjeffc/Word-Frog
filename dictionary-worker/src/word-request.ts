export interface WordRequestEnv {
  DICTIONARY_KV: KVNamespace;
  GITHUB_TOKEN?: string;
  GITHUB_REPO?: string;
}

export type GameMode = "daily" | "practice" | "unknown";

export const MIN_WORD_LENGTH = 2;
export const MAX_WORD_LENGTH = 20;
export const MAX_NOTE_LENGTH = 280;
export const IP_HOURLY_LIMIT = 5;
export const GLOBAL_DAILY_LIMIT = 50;
export const SUGGESTED_TTL_SECONDS = 60 * 60 * 24 * 90; // 90 days
export const HOURLY_TTL_SECONDS = 60 * 60; // 1 hour
export const DAILY_TTL_SECONDS = 60 * 60 * 24; // 24 hours
export const DEFAULT_GITHUB_REPO = "superjeffc/Word-Frog";
export const REQUEST_LABEL = "dictionary-request";

interface WordRequestBody {
  word?: unknown;
  note?: unknown;
  mode?: unknown;
}

interface StoredSuggestion {
  word: string;
  issueNumber?: number;
  issueUrl?: string;
  requestedAt: string;
}

interface GitHubIssue {
  number: number;
  title: string;
  html_url: string;
  pull_request?: unknown;
}

export function validateWordInput(rawWord: unknown): { ok: true; word: string } | { ok: false; error: string } {
  if (typeof rawWord !== "string" || !rawWord.trim()) {
    return { ok: false, error: "Missing word parameter" };
  }

  const word = rawWord.trim().toUpperCase();

  if (!/^[A-Z]+$/.test(word)) {
    return { ok: false, error: "Word must contain only letters A-Z." };
  }

  if (word.length < MIN_WORD_LENGTH) {
    return { ok: false, error: `Word must be at least ${MIN_WORD_LENGTH} letters long.` };
  }

  if (word.length > MAX_WORD_LENGTH) {
    return { ok: false, error: `Word must be ${MAX_WORD_LENGTH} letters or fewer.` };
  }

  if (/(.)\1{3,}/.test(word)) {
    return { ok: false, error: "Word does not look like a valid English word." };
  }

  return { ok: true, word };
}

export function validateNoteInput(rawNote: unknown): { ok: true; note: string } | { ok: false; error: string } {
  if (rawNote === undefined || rawNote === null) {
    return { ok: true, note: "" };
  }

  if (typeof rawNote !== "string") {
    return { ok: false, error: "Note must be a string." };
  }

  const cleaned = rawNote
    .replace(/\r\n/g, "\n")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim();

  if (cleaned.length > MAX_NOTE_LENGTH) {
    return { ok: false, error: `Note must be ${MAX_NOTE_LENGTH} characters or fewer.` };
  }

  return { ok: true, note: cleaned };
}

export function normalizeMode(rawMode: unknown): GameMode {
  if (rawMode === "daily" || rawMode === "practice") {
    return rawMode;
  }
  return "unknown";
}

export function formatIssueTitle(word: string): string {
  return `[Dictionary Request] ${word}`;
}

export function formatSafeCodeBlock(text: string): string {
  // Replace any sequence of 3+ backticks so untrusted text can never break out of a 4-backtick fence
  const neutralized = text.replace(/`{3,}/g, (match) => "'".repeat(match.length));
  return `\`\`\`\`text\n${neutralized}\n\`\`\`\``;
}

export function formatIssueBody(params: {
  word: string;
  note: string;
  mode: GameMode;
  submittedAt: string;
}): string {
  const { word, note, mode, submittedAt } = params;
  const lower = word.toLowerCase();
  const modeDisplay = mode === "daily" ? "Daily" : mode === "practice" ? "Practice" : "Unknown";
  const noteSection = note ? formatSafeCodeBlock(note) : "_No note provided._";

  return [
    "## Dictionary Addition Request",
    "",
    `- **Word:** \`${word}\``,
    `- **Length:** ${word.length} letters`,
    `- **Game Mode:** ${modeDisplay}`,
    `- **Submitted At:** ${submittedAt}`,
    "",
    "### Quick Dictionary Checks",
    `- [Merriam-Webster](https://www.merriam-webster.com/dictionary/${lower})`,
    `- [Wiktionary](https://en.wiktionary.org/wiki/${lower})`,
    `- [Google Define](https://www.google.com/search?q=define+${lower})`,
    "",
    "### Player Note",
    noteSection,
    "",
    "---",
    "",
    "### Maintainer Actions",
    `- **Approve:** Add the \`approved\` label to automatically add **\`${word}\`** to Cloudflare \`DICTIONARY_KV\` and close this issue.`,
    "- **Reject:** Close this issue without the `approved` label (optionally add `invalid` or `wontfix`).",
  ].join("\n");
}

async function hashIdentifier(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < 16; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function getClientIp(request: Request): string {
  const cfIp = request.headers.get("CF-Connecting-IP");
  if (cfIp && cfIp.trim()) {
    return cfIp.trim();
  }
  const forwarded = request.headers.get("X-Forwarded-For");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

function jsonResponse(
  payload: unknown,
  status: number,
  corsHeaders: Record<string, string>,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      ...extraHeaders,
    },
  });
}

function parseStoredSuggestion(raw: string): StoredSuggestion | null {
  try {
    const parsed = JSON.parse(raw) as StoredSuggestion;
    if (parsed && typeof parsed === "object" && typeof parsed.word === "string") {
      return parsed;
    }
  } catch {
    // Fallback if stored value is not JSON
  }
  return null;
}

function githubHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "word-frog-dictionary-worker",
    "Content-Type": "application/json",
  };
}

async function findOpenGitHubIssue(
  repo: string,
  token: string,
  word: string
): Promise<{ issueNumber: number; issueUrl: string } | null> {
  try {
    const targetTitle = formatIssueTitle(word).toUpperCase();
    const res = await fetch(
      `https://api.github.com/repos/${repo}/issues?labels=${encodeURIComponent(REQUEST_LABEL)}&state=open&per_page=100`,
      {
        method: "GET",
        headers: githubHeaders(token),
      }
    );

    if (!res.ok) {
      return null;
    }

    const issues = (await res.json()) as GitHubIssue[];
    if (!Array.isArray(issues)) {
      return null;
    }

    const match = issues.find(
      (issue) =>
        issue &&
        !issue.pull_request &&
        typeof issue.title === "string" &&
        issue.title.trim().toUpperCase() === targetTitle
    );

    if (match) {
      return { issueNumber: match.number, issueUrl: match.html_url };
    }
  } catch (err) {
    console.error("Failed checking existing GitHub issues:", err);
  }
  return null;
}

export async function handleWordRequest(
  request: Request,
  env: WordRequestEnv,
  corsHeaders: Record<string, string>,
  isOriginAllowed: (origin: string | null) => boolean
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (origin && !isOriginAllowed(origin)) {
    return jsonResponse({ error: "Forbidden origin" }, 403, corsHeaders);
  }

  let body: WordRequestBody;
  try {
    body = (await request.json()) as WordRequestBody;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400, corsHeaders);
  }

  if (!body || typeof body !== "object") {
    return jsonResponse({ error: "Invalid JSON body" }, 400, corsHeaders);
  }

  const wordResult = validateWordInput(body.word);
  if (!wordResult.ok) {
    return jsonResponse({ error: wordResult.error }, 400, corsHeaders);
  }

  const noteResult = validateNoteInput(body.note);
  if (!noteResult.ok) {
    return jsonResponse({ error: noteResult.error }, 400, corsHeaders);
  }

  const word = wordResult.word;
  const note = noteResult.note;
  const mode = normalizeMode(body.mode);

  // 1. Reject words already present in DICTIONARY_KV
  const existingWord = await env.DICTIONARY_KV.get(word);
  if (existingWord !== null) {
    return jsonResponse(
      {
        status: "already_in_dictionary",
        word,
        error: `"${word}" is already in the dictionary!`,
      },
      409,
      corsHeaders
    );
  }

  // 2. Deduplicate against prior requests stored in KV
  const suggestionKey = `SUGGESTED:${word}`;
  const existingSuggestionRaw = await env.DICTIONARY_KV.get(suggestionKey);
  if (existingSuggestionRaw !== null) {
    const parsed = parseStoredSuggestion(existingSuggestionRaw);
    return jsonResponse(
      {
        status: "already_requested",
        word,
        issueNumber: parsed?.issueNumber,
        message: `"${word}" has already been requested and is pending review.`,
      },
      409,
      corsHeaders
    );
  }

  // 3. Ensure GitHub credentials & repository config are valid
  const githubToken = env.GITHUB_TOKEN?.trim();
  if (!githubToken) {
    return jsonResponse(
      { error: "Word request service is not configured yet." },
      503,
      corsHeaders
    );
  }

  const githubRepo = (env.GITHUB_REPO || DEFAULT_GITHUB_REPO).trim();
  if (!/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(githubRepo)) {
    return jsonResponse(
      { error: "Word request service is misconfigured." },
      503,
      corsHeaders
    );
  }

  // 4. Enforce per-IP hourly and global daily rate limits
  const now = new Date();
  const nowMs = now.getTime();
  const hourBucket = Math.floor(nowMs / (HOURLY_TTL_SECONDS * 1000));
  const dayBucket = now.toISOString().slice(0, 10);
  const ipHash = await hashIdentifier(getClientIp(request));

  const ipRateKey = `RATELIMIT:IP:${ipHash}:${hourBucket}`;
  const globalRateKey = `RATELIMIT:GLOBAL:${dayBucket}`;

  const [ipCountRaw, globalCountRaw] = await Promise.all([
    env.DICTIONARY_KV.get(ipRateKey),
    env.DICTIONARY_KV.get(globalRateKey),
  ]);

  const ipCount = ipCountRaw ? parseInt(ipCountRaw, 10) || 0 : 0;
  if (ipCount >= IP_HOURLY_LIMIT) {
    const retryAfter = HOURLY_TTL_SECONDS - Math.floor((nowMs % (HOURLY_TTL_SECONDS * 1000)) / 1000);
    return jsonResponse(
      {
        status: "rate_limited",
        error: "You have submitted too many word requests recently. Please try again later.",
      },
      429,
      corsHeaders,
      { "Retry-After": String(Math.max(60, retryAfter)) }
    );
  }

  const globalCount = globalCountRaw ? parseInt(globalCountRaw, 10) || 0 : 0;
  if (globalCount >= GLOBAL_DAILY_LIMIT) {
    const secondsIntoDay =
      now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds();
    const retryAfter = DAILY_TTL_SECONDS - secondsIntoDay;
    return jsonResponse(
      {
        status: "rate_limited",
        error: "Daily word request limit reached. Please try again tomorrow.",
      },
      429,
      corsHeaders,
      { "Retry-After": String(Math.max(60, retryAfter)) }
    );
  }

  // 5. Fallback dedupe against open GitHub issues (catches cache misses or manual issues)
  const existingIssue = await findOpenGitHubIssue(githubRepo, githubToken, word);
  if (existingIssue) {
    const backfilled: StoredSuggestion = {
      word,
      issueNumber: existingIssue.issueNumber,
      issueUrl: existingIssue.issueUrl,
      requestedAt: now.toISOString(),
    };
    await env.DICTIONARY_KV.put(suggestionKey, JSON.stringify(backfilled), {
      expirationTtl: SUGGESTED_TTL_SECONDS,
    }).catch((err) => console.error("Failed to backfill suggestion KV:", err));

    return jsonResponse(
      {
        status: "already_requested",
        word,
        issueNumber: existingIssue.issueNumber,
        message: `"${word}" has already been requested and is pending review.`,
      },
      409,
      corsHeaders
    );
  }

  // Increment per-IP counter before opening issue to discourage burst abuse
  await env.DICTIONARY_KV.put(ipRateKey, String(ipCount + 1), {
    expirationTtl: HOURLY_TTL_SECONDS,
  }).catch((err) => console.error("Failed to update IP rate limit:", err));

  // 6. Create GitHub issue
  const submittedAt = now.toISOString();
  let createRes: Response;
  try {
    createRes = await fetch(`https://api.github.com/repos/${githubRepo}/issues`, {
      method: "POST",
      headers: githubHeaders(githubToken),
      body: JSON.stringify({
        title: formatIssueTitle(word),
        body: formatIssueBody({ word, note, mode, submittedAt }),
        labels: [REQUEST_LABEL],
      }),
    });
  } catch (err) {
    console.error("Network error creating GitHub issue:", err);
    return jsonResponse(
      { error: "Could not submit word request right now. Please try again later." },
      502,
      corsHeaders
    );
  }

  if (!createRes.ok) {
    const errorText = await createRes.text().catch(() => "");
    console.error("GitHub issue creation failed:", createRes.status, errorText);
    return jsonResponse(
      { error: "Could not submit word request right now. Please try again later." },
      502,
      corsHeaders
    );
  }

  let createdIssue: Partial<GitHubIssue> = {};
  try {
    createdIssue = (await createRes.json()) as Partial<GitHubIssue>;
  } catch {
    // Proceed even if GitHub returned an unexpected body on 201
  }

  // 7. Record dedupe marker and global daily count in KV
  const stored: StoredSuggestion = {
    word,
    issueNumber: createdIssue.number,
    issueUrl: createdIssue.html_url,
    requestedAt: submittedAt,
  };

  await Promise.allSettled([
    env.DICTIONARY_KV.put(suggestionKey, JSON.stringify(stored), {
      expirationTtl: SUGGESTED_TTL_SECONDS,
    }),
    env.DICTIONARY_KV.put(globalRateKey, String(globalCount + 1), {
      expirationTtl: DAILY_TTL_SECONDS,
    }),
  ]);

  return jsonResponse(
    {
      success: true,
      status: "submitted",
      word,
      issueNumber: createdIssue.number,
      message: `"${word}" has been submitted for dictionary review!`,
    },
    201,
    corsHeaders
  );
}
