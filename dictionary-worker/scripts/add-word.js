const fs = require("fs");
const path = require("path");

const WRANGLER_CONFIG_PATH = path.resolve(__dirname, "../wrangler.jsonc");

function parseWord(rawWord) {
  if (typeof rawWord !== "string") {
    throw new Error("Missing word input.");
  }
  const word = rawWord.trim().toUpperCase();
  if (!/^[A-Z]{2,20}$/.test(word)) {
    throw new Error(`Invalid word "${rawWord}": must be 2-20 ASCII letters A-Z.`);
  }
  if (/(.)\1{3,}/.test(word)) {
    throw new Error(`Invalid word "${word}": contains 4 or more consecutive identical letters.`);
  }
  return word;
}

function readKvNamespaceId(configPath = WRANGLER_CONFIG_PATH) {
  const raw = fs.readFileSync(configPath, "utf8");
  const stripped = raw.replace(/\/\*[\s\S]*?\*\/|([^\\:]|^)\/\/.*$/gm, "$1");
  const config = JSON.parse(stripped);
  const kvEntry = (config.kv_namespaces || []).find((ns) => ns.binding === "DICTIONARY_KV");
  if (!kvEntry || typeof kvEntry.id !== "string" || !/^[a-fA-F0-9]+$/.test(kvEntry.id)) {
    throw new Error("Could not find a valid DICTIONARY_KV namespace ID in wrangler.jsonc.");
  }
  return kvEntry.id;
}

async function addWordToKv({
  word: rawWord,
  accountId,
  apiToken,
  namespaceId = readKvNamespaceId(),
  fetchImpl = fetch,
}) {
  const word = parseWord(rawWord);

  if (!accountId || !/^[a-fA-F0-9]+$/.test(accountId.trim())) {
    throw new Error("Missing or invalid CLOUDFLARE_ACCOUNT_ID.");
  }
  if (!apiToken || !apiToken.trim()) {
    throw new Error("Missing CLOUDFLARE_API_TOKEN.");
  }
  if (!namespaceId || !/^[a-fA-F0-9]+$/.test(namespaceId.trim())) {
    throw new Error("Missing or invalid DICTIONARY_KV namespace ID.");
  }

  const cleanAccountId = accountId.trim();
  const cleanNamespaceId = namespaceId.trim();
  const cleanToken = apiToken.trim();
  const baseUrl = `https://api.cloudflare.com/client/v4/accounts/${cleanAccountId}/storage/kv/namespaces/${cleanNamespaceId}/values`;

  const putRes = await fetchImpl(`${baseUrl}/${encodeURIComponent(word)}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${cleanToken}`,
      "Content-Type": "text/plain",
    },
    body: "1",
  });

  const putJson = await putRes.json().catch(() => ({}));
  if (!putRes.ok || !putJson.success) {
    throw new Error(
      `Failed to add "${word}" to Cloudflare KV (status ${putRes.status}): ${JSON.stringify(putJson)}`
    );
  }

  // Best-effort cleanup of the SUGGESTED:<WORD> deduplication key
  const suggestionKey = `SUGGESTED:${word}`;
  const delRes = await fetchImpl(`${baseUrl}/${encodeURIComponent(suggestionKey)}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${cleanToken}`,
    },
  });

  if (!delRes.ok && delRes.status !== 404) {
    console.warn(`Warning: failed to delete ${suggestionKey} (status ${delRes.status})`);
  }

  return { word, namespaceId: cleanNamespaceId };
}

if (require.main === module) {
  const rawWord = process.env.WORD || process.argv[2];
  addWordToKv({
    word: rawWord,
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
    apiToken: process.env.CLOUDFLARE_API_TOKEN,
    namespaceId: process.env.KV_NAMESPACE_ID || readKvNamespaceId(),
  })
    .then(({ word }) => {
      console.log(`Successfully added "${word}" to DICTIONARY_KV.`);
    })
    .catch((err) => {
      console.error(err.message || err);
      process.exit(1);
    });
}

module.exports = {
  parseWord,
  readKvNamespaceId,
  addWordToKv,
};
